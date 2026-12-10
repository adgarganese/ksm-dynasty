-- Phase 3: full salary-cap data model (brief §10.1)
-- Money is integer cents. No taxi squad (28 active + 6 IR).
-- teams / profiles / team_claims already exist from Phase 2.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.league_phase as enum ('IN_SEASON', 'OFFSEASON');

create type public.acquisition_type as enum (
  'rookie_draft',
  'free_agent',
  'aav_resign',
  'initial_import',
  'commissioner_adjustment'
);

create type public.contract_status as enum (
  'active',
  'released',
  'expired',
  'pending_expiring'
);

create type public.expiring_choice as enum ('resign', 'release', 'pending');

create type public.trade_review_status as enum ('pending', 'approved', 'flagged');

create type public.violation_type as enum ('over_cap', 'over_roster', 'over_ir');

create type public.violation_status as enum ('open', 'resolved');

create type public.discrepancy_status as enum ('open', 'resolved', 'ignored');

create type public.sync_run_status as enum ('running', 'success', 'partial', 'failed');

create type public.player_position as enum ('QB', 'RB', 'WR', 'TE');

-- ---------------------------------------------------------------------------
-- league_settings (single-row league config; never hardcode in business logic)
-- ---------------------------------------------------------------------------
create table public.league_settings (
  id uuid primary key default gen_random_uuid(),
  league_name text not null default 'Kon Su Ming Dynasty',
  sleeper_league_id text,
  team_count integer not null default 12,
  scoring text not null default 'PPR',
  roster_size integer not null default 28,
  ir_spots integer not null default 6,
  salary_cap_cents integer not null default 35000, -- $350.00
  contract_length_seasons integer not null default 3,
  minimum_salary_cents integer not null default 100, -- $1.00
  dead_cap_threshold_cents integer not null default 1000, -- $10.00
  dead_cap_percentage integer not null default 50,
  dead_cap_acquisition_types public.acquisition_type[] not null
    default array['free_agent']::public.acquisition_type[],
  expiring_decision_month integer not null default 8, -- August
  expiring_decision_day integer not null default 15,
  draft_pick_window_seasons integer not null default 3,
  rookie_draft_rounds integer not null default 5,
  league_timezone text not null default 'America/New_York',
  baseline_timestamp timestamptz, -- sync ignores transactions before this
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint league_settings_single_row check (id is not null)
);

-- Enforce at most one settings row via unique constant
create unique index league_settings_singleton_idx on public.league_settings ((true));

create trigger league_settings_set_updated_at
  before update on public.league_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- seasons
-- ---------------------------------------------------------------------------
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  season integer not null unique, -- NFL season year, e.g. 2026
  sleeper_league_id text,
  phase public.league_phase not null default 'OFFSEASON',
  starts_at timestamptz,
  ends_at timestamptz,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index seasons_one_current_idx
  on public.seasons (is_current)
  where is_current = true;

create trigger seasons_set_updated_at
  before update on public.seasons
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- players (cached from Sleeper; refresh at most once per day)
-- ---------------------------------------------------------------------------
create table public.players (
  id text primary key, -- Sleeper player_id
  full_name text not null,
  position public.player_position,
  nfl_team text,
  status text,
  age integer,
  years_exp integer,
  search_name text, -- normalized for matching
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index players_position_idx on public.players (position);
create index players_search_name_idx on public.players (search_name);
create index players_full_name_idx on public.players (full_name);

create trigger players_set_updated_at
  before update on public.players
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- contracts
-- ---------------------------------------------------------------------------
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  player_id text not null references public.players (id),
  team_id uuid not null references public.teams (id),
  salary_cents integer not null check (salary_cents >= 0),
  first_season integer not null,
  last_season integer not null,
  acquisition_type public.acquisition_type not null,
  status public.contract_status not null default 'active',
  source_transaction_id text, -- Sleeper transaction id when applicable
  on_ir boolean not null default false, -- mirrors Sleeper reserve; still counts vs cap
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint contracts_season_range check (last_season >= first_season)
);

create index contracts_team_id_idx on public.contracts (team_id);
create index contracts_player_id_idx on public.contracts (player_id);
create index contracts_status_idx on public.contracts (status);
create index contracts_seasons_idx on public.contracts (first_season, last_season);
create unique index contracts_source_transaction_unique_idx
  on public.contracts (source_transaction_id, player_id)
  where source_transaction_id is not null and status = 'active';

create trigger contracts_set_updated_at
  before update on public.contracts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- dead_cap (current-season only; cleared at Start New League Year)
-- ---------------------------------------------------------------------------
create table public.dead_cap (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id),
  season integer not null,
  amount_cents integer not null check (amount_cents >= 0),
  player_id text references public.players (id),
  contract_id uuid references public.contracts (id) on delete set null,
  reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index dead_cap_team_season_idx on public.dead_cap (team_id, season);

create trigger dead_cap_set_updated_at
  before update on public.dead_cap
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- rookie_scale (rounds 1–2: per pick; rounds 3–5: flat per round)
-- ---------------------------------------------------------------------------
create table public.rookie_scale (
  id uuid primary key default gen_random_uuid(),
  round integer not null check (round between 1 and 5),
  pick_in_round integer check (pick_in_round is null or pick_in_round between 1 and 12),
  salary_cents integer, -- null = not set yet (show "Rookie scale not set")
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rookie_scale_pick_shape check (
    (round in (1, 2) and pick_in_round is not null)
    or (round in (3, 4, 5) and pick_in_round is null)
  )
);

create unique index rookie_scale_slot_idx
  on public.rookie_scale (round, pick_in_round)
  nulls not distinct;

create trigger rookie_scale_set_updated_at
  before update on public.rookie_scale
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- draft_picks (rolling 3-season window)
-- ---------------------------------------------------------------------------
create table public.draft_picks (
  id uuid primary key default gen_random_uuid(),
  season integer not null,
  round integer not null check (round between 1 and 5),
  original_team_id uuid not null references public.teams (id),
  current_team_id uuid not null references public.teams (id),
  pick_in_round integer check (pick_in_round is null or pick_in_round between 1 and 12),
  sleeper_pick_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index draft_picks_current_team_idx on public.draft_picks (current_team_id);
create index draft_picks_season_round_idx on public.draft_picks (season, round);
create unique index draft_picks_original_slot_idx
  on public.draft_picks (season, round, original_team_id);

create trigger draft_picks_set_updated_at
  before update on public.draft_picks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- AAV uploads + values
-- ---------------------------------------------------------------------------
create table public.aav_uploads (
  id uuid primary key default gen_random_uuid(),
  season integer not null,
  uploaded_by uuid references public.profiles (id) on delete set null,
  file_name text,
  row_count integer,
  notes text,
  created_at timestamptz not null default now()
);

create table public.aav_values (
  id uuid primary key default gen_random_uuid(),
  season integer not null,
  player_id text not null references public.players (id),
  value_cents integer not null check (value_cents >= 0),
  upload_id uuid not null references public.aav_uploads (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (season, player_id, upload_id)
);

create index aav_values_season_player_idx on public.aav_values (season, player_id);

-- ---------------------------------------------------------------------------
-- expiring_decisions
-- ---------------------------------------------------------------------------
create table public.expiring_decisions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  season integer not null, -- upcoming season the decision applies to
  choice public.expiring_choice not null default 'pending',
  priority integer, -- lower = earlier; null = use AAV default order
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contract_id, season)
);

create index expiring_decisions_season_idx on public.expiring_decisions (season);

create trigger expiring_decisions_set_updated_at
  before update on public.expiring_decisions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- trade scenarios (save/share) + assets + commissioner reviews
-- ---------------------------------------------------------------------------
create table public.trade_scenarios (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text,
  share_token text unique default encode(gen_random_bytes(16), 'hex'),
  team_ids uuid[] not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trade_scenarios_set_updated_at
  before update on public.trade_scenarios
  for each row execute function public.set_updated_at();

create table public.trade_scenario_assets (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references public.trade_scenarios (id) on delete cascade,
  from_team_id uuid not null references public.teams (id),
  to_team_id uuid not null references public.teams (id),
  contract_id uuid references public.contracts (id) on delete set null,
  draft_pick_id uuid references public.draft_picks (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint trade_asset_has_target check (
    contract_id is not null or draft_pick_id is not null
  )
);

create index trade_scenario_assets_scenario_idx
  on public.trade_scenario_assets (scenario_id);

create table public.trade_reviews (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references public.trade_scenarios (id) on delete cascade,
  submitted_by uuid not null references public.profiles (id),
  status public.trade_review_status not null default 'pending',
  commissioner_note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trade_reviews_set_updated_at
  before update on public.trade_reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- sync / transactions
-- ---------------------------------------------------------------------------
create table public.transactions_processed (
  id uuid primary key default gen_random_uuid(),
  sleeper_transaction_id text not null unique,
  sleeper_league_id text,
  transaction_type text,
  transaction_status text,
  occurred_at timestamptz,
  processed_at timestamptz not null default now(),
  payload jsonb,
  ignored_reason text -- e.g. before baseline
);

create index transactions_processed_occurred_at_idx
  on public.transactions_processed (occurred_at);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  status public.sync_run_status not null default 'running',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  trigger_source text, -- cron | manual
  counts jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create table public.discrepancies (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references public.teams (id) on delete set null,
  player_id text references public.players (id) on delete set null,
  status public.discrepancy_status not null default 'open',
  kind text not null, -- e.g. sleeper_without_contract, contract_without_roster
  suggested_fix text,
  details jsonb,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index discrepancies_status_idx on public.discrepancies (status);

create trigger discrepancies_set_updated_at
  before update on public.discrepancies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- violations + notifications + audit
-- ---------------------------------------------------------------------------
create table public.violations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  season integer not null,
  type public.violation_type not null,
  status public.violation_status not null default 'open',
  details jsonb,
  opened_at timestamptz not null default now(),
  resolved_at timestamptz,
  last_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index violations_team_status_idx on public.violations (team_id, status);
create unique index violations_open_unique_idx
  on public.violations (team_id, season, type)
  where status = 'open';

create trigger violations_set_updated_at
  before update on public.violations
  for each row execute function public.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  email_sent_at timestamptz,
  payload jsonb,
  created_at timestamptz not null default now()
);

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_label text, -- e.g. system / cron
  action text not null,
  entity_type text not null,
  entity_id text,
  before_value jsonb,
  after_value jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- RLS: approved members read; commissioner writes (owners write own rows where noted)
-- ---------------------------------------------------------------------------
alter table public.league_settings enable row level security;
alter table public.seasons enable row level security;
alter table public.players enable row level security;
alter table public.contracts enable row level security;
alter table public.dead_cap enable row level security;
alter table public.rookie_scale enable row level security;
alter table public.draft_picks enable row level security;
alter table public.aav_uploads enable row level security;
alter table public.aav_values enable row level security;
alter table public.expiring_decisions enable row level security;
alter table public.trade_scenarios enable row level security;
alter table public.trade_scenario_assets enable row level security;
alter table public.trade_reviews enable row level security;
alter table public.transactions_processed enable row level security;
alter table public.sync_runs enable row level security;
alter table public.discrepancies enable row level security;
alter table public.violations enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;

-- Helper policies: league-wide read for approved members
create policy "Approved members read league_settings"
  on public.league_settings for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes league_settings"
  on public.league_settings for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read seasons"
  on public.seasons for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes seasons"
  on public.seasons for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read players"
  on public.players for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes players"
  on public.players for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read contracts"
  on public.contracts for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes contracts"
  on public.contracts for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read dead_cap"
  on public.dead_cap for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes dead_cap"
  on public.dead_cap for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read rookie_scale"
  on public.rookie_scale for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes rookie_scale"
  on public.rookie_scale for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read draft_picks"
  on public.draft_picks for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes draft_picks"
  on public.draft_picks for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read aav_uploads"
  on public.aav_uploads for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes aav_uploads"
  on public.aav_uploads for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read aav_values"
  on public.aav_values for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes aav_values"
  on public.aav_values for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

-- Expiring: owners update own team's decisions; commissioner any
create policy "Approved members read expiring_decisions"
  on public.expiring_decisions for select to authenticated
  using (public.is_approved_member());

create policy "Owners update own team expiring_decisions"
  on public.expiring_decisions for update to authenticated
  using (
    public.is_commissioner()
    or exists (
      select 1
      from public.contracts c
      join public.profiles p on p.team_id = c.team_id
      where c.id = expiring_decisions.contract_id
        and p.id = auth.uid()
    )
  )
  with check (
    public.is_commissioner()
    or exists (
      select 1
      from public.contracts c
      join public.profiles p on p.team_id = c.team_id
      where c.id = expiring_decisions.contract_id
        and p.id = auth.uid()
    )
  );

create policy "Commissioner inserts expiring_decisions"
  on public.expiring_decisions for insert to authenticated
  with check (public.is_commissioner());

create policy "Commissioner deletes expiring_decisions"
  on public.expiring_decisions for delete to authenticated
  using (public.is_commissioner());

-- Trade scenarios: creator + approved members can read (share links); creator writes
create policy "Approved members read trade_scenarios"
  on public.trade_scenarios for select to authenticated
  using (public.is_approved_member());

create policy "Owners insert own trade_scenarios"
  on public.trade_scenarios for insert to authenticated
  with check (
    public.is_approved_member()
    and created_by = auth.uid()
  );

create policy "Owners update own trade_scenarios"
  on public.trade_scenarios for update to authenticated
  using (created_by = auth.uid() or public.is_commissioner())
  with check (created_by = auth.uid() or public.is_commissioner());

create policy "Owners delete own trade_scenarios"
  on public.trade_scenarios for delete to authenticated
  using (created_by = auth.uid() or public.is_commissioner());

create policy "Approved members read trade_scenario_assets"
  on public.trade_scenario_assets for select to authenticated
  using (public.is_approved_member());

create policy "Scenario owners write trade_scenario_assets"
  on public.trade_scenario_assets for all to authenticated
  using (
    public.is_commissioner()
    or exists (
      select 1 from public.trade_scenarios s
      where s.id = trade_scenario_assets.scenario_id
        and s.created_by = auth.uid()
    )
  )
  with check (
    public.is_commissioner()
    or exists (
      select 1 from public.trade_scenarios s
      where s.id = trade_scenario_assets.scenario_id
        and s.created_by = auth.uid()
    )
  );

create policy "Approved members read trade_reviews"
  on public.trade_reviews for select to authenticated
  using (public.is_approved_member());

create policy "Owners submit trade_reviews"
  on public.trade_reviews for insert to authenticated
  with check (
    public.is_approved_member()
    and submitted_by = auth.uid()
  );

create policy "Commissioner updates trade_reviews"
  on public.trade_reviews for update to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read transactions_processed"
  on public.transactions_processed for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes transactions_processed"
  on public.transactions_processed for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read sync_runs"
  on public.sync_runs for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes sync_runs"
  on public.sync_runs for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read discrepancies"
  on public.discrepancies for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes discrepancies"
  on public.discrepancies for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Approved members read violations"
  on public.violations for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner writes violations"
  on public.violations for all to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Users read own notifications"
  on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_commissioner());

create policy "Users update own notifications"
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Commissioner inserts notifications"
  on public.notifications for insert to authenticated
  with check (public.is_commissioner());

create policy "Approved members read audit_log"
  on public.audit_log for select to authenticated
  using (public.is_approved_member());

create policy "Commissioner inserts audit_log"
  on public.audit_log for insert to authenticated
  with check (public.is_commissioner());
