-- Phase 2: teams, profiles, team_claims + RLS
-- Money stays integer cents in later phases; auth tables only here.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- teams (Sleeper roster placeholders; full sync lands in Phase 4)
-- ---------------------------------------------------------------------------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  sleeper_roster_id integer,
  sleeper_owner_id text unique,
  sleeper_username text,
  name text not null,
  avatar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index teams_sleeper_username_lower_idx
  on public.teams (lower(sleeper_username))
  where sleeper_username is not null;

create unique index teams_sleeper_roster_id_idx
  on public.teams (sleeper_roster_id)
  where sleeper_roster_id is not null;

-- ---------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('owner', 'commissioner');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  role public.user_role not null default 'owner',
  team_id uuid references public.teams (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One account per team (null team_id allowed for unapproved users)
create unique index profiles_one_account_per_team_idx
  on public.profiles (team_id)
  where team_id is not null;

create index profiles_role_idx on public.profiles (role);

-- ---------------------------------------------------------------------------
-- team_claims
-- ---------------------------------------------------------------------------
create type public.claim_status as enum ('pending', 'approved', 'rejected');

create table public.team_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  sleeper_username text not null,
  status public.claim_status not null default 'pending',
  note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one open (pending) claim per user
create unique index team_claims_one_pending_per_user_idx
  on public.team_claims (user_id)
  where status = 'pending';

-- At most one open (pending) claim per team
create unique index team_claims_one_pending_per_team_idx
  on public.team_claims (team_id)
  where status = 'pending';

-- At most one approved claim per team
create unique index team_claims_one_approved_per_team_idx
  on public.team_claims (team_id)
  where status = 'approved';

create index team_claims_status_idx on public.team_claims (status);

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger teams_set_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger team_claims_set_updated_at
  before update on public.team_claims
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Auth helpers (security definer so RLS can call them safely)
-- ---------------------------------------------------------------------------
create or replace function public.current_profile_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_commissioner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'commissioner'
  );
$$;

create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (team_id is not null or role = 'commissioner')
  );
$$;

revoke all on function public.current_profile_role() from public;
revoke all on function public.is_commissioner() from public;
revoke all on function public.is_approved_member() from public;
grant execute on function public.current_profile_role() to authenticated;
grant execute on function public.is_commissioner() to authenticated;
grant execute on function public.is_approved_member() to authenticated;

-- ---------------------------------------------------------------------------
-- Auto-create profile on signup
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    'owner'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.team_claims enable row level security;

-- teams: approved members + commissioner can read; commissioner can write
create policy "Approved members can read teams"
  on public.teams for select
  to authenticated
  using (public.is_approved_member() or public.is_commissioner());

-- Logged-in users need to see teams while claiming (match by username)
create policy "Authenticated users can read teams for claims"
  on public.teams for select
  to authenticated
  using (true);

create policy "Commissioner can insert teams"
  on public.teams for insert
  to authenticated
  with check (public.is_commissioner());

create policy "Commissioner can update teams"
  on public.teams for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Commissioner can delete teams"
  on public.teams for delete
  to authenticated
  using (public.is_commissioner());

-- profiles
create policy "Users can read own profile"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "Approved members can read league profiles"
  on public.profiles for select
  to authenticated
  using (public.is_approved_member());

create policy "Users can update own limited profile fields"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and team_id is not distinct from (select p.team_id from public.profiles p where p.id = auth.uid())
  );

create policy "Commissioner can update any profile"
  on public.profiles for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

-- team_claims
create policy "Users can read own claims"
  on public.team_claims for select
  to authenticated
  using (user_id = auth.uid());

create policy "Commissioner can read all claims"
  on public.team_claims for select
  to authenticated
  using (public.is_commissioner());

create policy "Users can create own pending claims"
  on public.team_claims for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
  );

create policy "Commissioner can update claims"
  on public.team_claims for update
  to authenticated
  using (public.is_commissioner())
  with check (public.is_commissioner());

create policy "Users can cancel own pending claims"
  on public.team_claims for delete
  to authenticated
  using (user_id = auth.uid() and status = 'pending');
