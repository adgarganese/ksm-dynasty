-- Phase 3 local seed: 12 fake teams + realistic contracts.
-- NEVER run against a production / real-league Supabase project.
-- Safe to re-run. Requires Phase 2 + Phase 3 migrations.

begin;

-- ---------------------------------------------------------------------------
-- League settings + current season
-- ---------------------------------------------------------------------------
insert into public.league_settings (
  league_name,
  sleeper_league_id,
  team_count,
  salary_cap_cents,
  contract_length_seasons,
  minimum_salary_cents,
  dead_cap_threshold_cents,
  dead_cap_percentage,
  league_timezone
)
values (
  'Kon Su Ming Dynasty (LOCAL SEED)',
  null,
  12,
  35000,
  3,
  100,
  1000,
  50,
  'America/New_York'
)
on conflict ((true)) do update
set
  league_name = excluded.league_name,
  salary_cap_cents = excluded.salary_cap_cents,
  updated_at = now();

update public.seasons set is_current = false where is_current = true;

insert into public.seasons (season, sleeper_league_id, phase, is_current)
values (2026, null, 'IN_SEASON', true)
on conflict (season) do update
set
  phase = excluded.phase,
  is_current = true,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 12 teams
-- ---------------------------------------------------------------------------
insert into public.teams (sleeper_roster_id, sleeper_owner_id, sleeper_username, name, avatar)
values
  (1, 'seed_owner_01', 'ownerone', 'Midnight Express', null),
  (2, 'seed_owner_02', 'ownertwo', 'Gridiron Guild', null),
  (3, 'seed_owner_03', 'ownerthree', 'Cap Crushers', null),
  (4, 'seed_owner_04', 'ownerfour', 'Salary Snipers', null),
  (5, 'seed_owner_05', 'ownerfive', 'Dynasty Dogs', null),
  (6, 'seed_owner_06', 'ownersix', 'Waiver Warriors', null),
  (7, 'seed_owner_07', 'ownerseven', 'Trade Titans', null),
  (8, 'seed_owner_08', 'ownereight', 'Rookie Royals', null),
  (9, 'seed_owner_09', 'ownernine', 'Flex Factory', null),
  (10, 'seed_owner_10', 'ownerten', 'IR Island', null),
  (11, 'seed_owner_11', 'ownereleven', 'PPR Pacers', null),
  (12, 'seed_owner_12', 'ownertwelve', 'Commissioner Club', null)
on conflict (sleeper_owner_id) do update
set
  sleeper_username = excluded.sleeper_username,
  name = excluded.name,
  sleeper_roster_id = excluded.sleeper_roster_id;

-- ---------------------------------------------------------------------------
-- Rookie scale placeholders (null salary → "not set")
-- ---------------------------------------------------------------------------
insert into public.rookie_scale (round, pick_in_round, salary_cents)
select r.round, r.pick_in_round, null
from (
  select 1 as round, g as pick_in_round from generate_series(1, 12) g
  union all
  select 2, g from generate_series(1, 12) g
  union all
  select 3, null::integer
  union all
  select 4, null::integer
  union all
  select 5, null::integer
) r
on conflict (round, pick_in_round) do nothing;

-- ---------------------------------------------------------------------------
-- Players (all seed_* ids used by contracts below)
-- ---------------------------------------------------------------------------
insert into public.players (id, full_name, position, nfl_team, status, search_name)
values
  ('seed_t01_qb', 'Jordan Hale', 'QB', 'BUF', 'Active', 'jordan hale'),
  ('seed_t01_rb1', 'Amari Cole', 'RB', 'SF', 'Active', 'amari cole'),
  ('seed_t01_rb2', 'Devin Marsh', 'RB', 'TEN', 'Active', 'devin marsh'),
  ('seed_t01_wr1', 'Liam Torres', 'WR', 'MIA', 'Active', 'liam torres'),
  ('seed_t01_wr2', 'Noah Blake', 'WR', 'DAL', 'Active', 'noah blake'),
  ('seed_t01_wr3', 'Ezra Vance', 'WR', 'CIN', 'Active', 'ezra vance'),
  ('seed_t01_te', 'Aaron Vale', 'TE', 'KC', 'Active', 'aaron vale'),
  ('seed_t01_wr4', 'Milo Hart', 'WR', 'DET', 'Active', 'milo hart'),
  ('seed_t01_rb3', 'Kai Benton', 'RB', 'ATL', 'Active', 'kai benton'),
  ('seed_t02_qb', 'Marcus Quinn', 'QB', 'KC', 'Active', 'marcus quinn'),
  ('seed_t02_rb1', 'Luis Ortega', 'RB', 'CHI', 'Active', 'luis ortega'),
  ('seed_t02_rb2', 'Malik Rivers', 'RB', 'NYJ', 'Active', 'malik rivers'),
  ('seed_t02_wr1', 'Owen Drake', 'WR', 'PHI', 'Active', 'owen drake'),
  ('seed_t02_wr2', 'Quinn Avery', 'WR', 'GB', 'Active', 'quinn avery'),
  ('seed_t02_wr3', 'Rhett Colton', 'WR', 'LAR', 'Active', 'rhett colton'),
  ('seed_t02_te', 'Blake Orr', 'TE', 'BAL', 'Active', 'blake orr'),
  ('seed_t02_wr4', 'Silas Young', 'WR', 'MIN', 'Active', 'silas young'),
  ('seed_t02_rb3', 'Jalen Frost', 'RB', 'CLE', 'Active', 'jalen frost'),
  ('seed_t03_qb', 'Evan Brooks', 'QB', 'PHI', 'Active', 'evan brooks'),
  ('seed_t03_rb1', 'Troy Maddox', 'RB', 'IND', 'Active', 'troy maddox'),
  ('seed_t03_rb2', 'Chris Boone', 'RB', 'LV', 'Active', 'chris boone'),
  ('seed_t03_wr1', 'Theo Banks', 'WR', 'SF', 'Active', 'theo banks'),
  ('seed_t03_wr2', 'Uriah Cross', 'WR', 'BAL', 'Active', 'uriah cross'),
  ('seed_t03_wr3', 'Victor Lane', 'WR', 'KC', 'Active', 'victor lane'),
  ('seed_t03_te', 'Cade Nixon', 'TE', 'DET', 'Active', 'cade nixon'),
  ('seed_t03_wr4', 'Wes Palmer', 'WR', 'BUF', 'Active', 'wes palmer'),
  ('seed_t03_rb3', 'Nate Crowley', 'RB', 'WAS', 'Active', 'nate crowley'),
  ('seed_t03_wr5', 'Xander Rowe', 'WR', 'TB', 'Active', 'xander rowe'),
  ('seed_t04_qb', 'Tyler Knox', 'QB', 'CIN', 'Active', 'tyler knox'),
  ('seed_t04_rb1', 'Isaiah Pratt', 'RB', 'NE', 'Active', 'isaiah pratt'),
  ('seed_t04_rb2', 'Greg Holloway', 'RB', 'DEN', 'Active', 'greg holloway'),
  ('seed_t04_wr1', 'Yves Marin', 'WR', 'SEA', 'Active', 'yves marin'),
  ('seed_t04_wr2', 'Zeke Nolan', 'WR', 'ATL', 'Active', 'zeke nolan'),
  ('seed_t04_wr3', 'Aiden Cross', 'WR', 'HOU', 'Active', 'aiden cross'),
  ('seed_t04_te', 'Dane Price', 'TE', 'SF', 'Active', 'dane price'),
  ('seed_t04_wr4', 'Bryce Holt', 'WR', 'CHI', 'Active', 'bryce holt'),
  ('seed_t04_rb3', 'Ben Carver', 'RB', 'TB', 'Active', 'ben carver'),
  ('seed_t05_qb', 'Noah Pierce', 'QB', 'DET', 'Active', 'noah pierce'),
  ('seed_t05_rb1', 'Owen Blake', 'RB', 'HOU', 'Active', 'owen blake'),
  ('seed_t05_rb2', 'Darius Moon', 'RB', 'SEA', 'Active', 'darius moon'),
  ('seed_t05_wr1', 'Caleb Dunn', 'WR', 'NYJ', 'Active', 'caleb dunn'),
  ('seed_t05_wr2', 'Diego Frost', 'WR', 'CLE', 'Active', 'diego frost'),
  ('seed_t05_wr3', 'Elliot Kane', 'WR', 'IND', 'Active', 'elliot kane'),
  ('seed_t05_te', 'Ellis Ward', 'TE', 'PHI', 'Active', 'ellis ward'),
  ('seed_t05_wr4', 'Finn Ortega', 'WR', 'LV', 'Active', 'finn ortega'),
  ('seed_t05_rb3', 'Eli Navarro', 'RB', 'NO', 'Active', 'eli navarro'),
  ('seed_t06_qb', 'Cole Mercer', 'QB', 'BAL', 'Active', 'cole mercer'),
  ('seed_t06_rb1', 'Hank Porter', 'RB', 'ARI', 'Active', 'hank porter'),
  ('seed_t06_rb2', 'CJ Wilkins', 'RB', 'PIT', 'Active', 'cj wilkins'),
  ('seed_t06_wr1', 'Gage Pratt', 'WR', 'WAS', 'Active', 'gage pratt'),
  ('seed_t06_wr2', 'Hugo Rivers', 'WR', 'NE', 'Active', 'hugo rivers'),
  ('seed_t06_wr3', 'Ivan Boone', 'WR', 'DEN', 'Active', 'ivan boone'),
  ('seed_t06_te', 'Ford Hayes', 'TE', 'GB', 'Active', 'ford hayes'),
  ('seed_t06_wr4', 'Jude Carver', 'WR', 'NO', 'Active', 'jude carver'),
  ('seed_t06_rb3', 'Rashad Kane', 'RB', 'LAC', 'Active', 'rashad kane'),
  ('seed_t07_qb', 'Ryan Delgado', 'QB', 'SF', 'Active', 'ryan delgado'),
  ('seed_t07_rb1', 'Miles Dunn', 'RB', 'JAC', 'Active', 'miles dunn'),
  ('seed_t07_rb2', 'Andre Soto', 'RB', 'CAR', 'Active', 'andre soto'),
  ('seed_t07_wr1', 'Kian Maddox', 'WR', 'ARI', 'Active', 'kian maddox'),
  ('seed_t07_wr2', 'Leo Wilkins', 'WR', 'PIT', 'Active', 'leo wilkins'),
  ('seed_t07_wr3', 'Max Soto', 'WR', 'LAC', 'Active', 'max soto'),
  ('seed_t07_te', 'Gavin Moss', 'TE', 'DAL', 'Active', 'gavin moss'),
  ('seed_t07_wr4', 'Nico Dunn', 'WR', 'JAC', 'Active', 'nico dunn'),
  ('seed_t07_rb3', 'Paul Kim', 'RB', 'NYG', 'Active', 'paul kim'),
  ('seed_t08_qb', 'Jake Horton', 'QB', 'MIA', 'Active', 'jake horton'),
  ('seed_t08_rb1', 'Vince Torres', 'RB', 'DAL', 'Active', 'vince torres'),
  ('seed_t08_rb2', 'Wyatt Nash', 'RB', 'KC', 'Active', 'wyatt nash'),
  ('seed_t08_wr1', 'Otto Kim', 'WR', 'CAR', 'Active', 'otto kim'),
  ('seed_t08_wr2', 'Pete Nash', 'WR', 'NYG', 'Active', 'pete nash'),
  ('seed_t08_wr3', 'Rex Torres', 'WR', 'DAL', 'Active', 'rex torres'),
  ('seed_t08_te', 'Hugo Steele', 'TE', 'BUF', 'Active', 'hugo steele'),
  ('seed_t08_wr4', 'Sam Hale', 'WR', 'KC', 'Active', 'sam hale'),
  ('seed_t08_rb3', 'Zane Brooks', 'RB', 'BUF', 'Active', 'zane brooks'),
  ('seed_t09_qb', 'Seth Lang', 'QB', 'DAL', 'Active', 'seth lang'),
  ('seed_t09_rb1', 'Ian Crowe', 'RB', 'MIA', 'Active', 'ian crowe'),
  ('seed_t09_rb2', 'Joel Finch', 'RB', 'LAR', 'Active', 'joel finch'),
  ('seed_t09_wr1', 'Tate Quinn', 'WR', 'BUF', 'Active', 'tate quinn'),
  ('seed_t09_wr2', 'Ulysses Brooks', 'WR', 'PHI', 'Active', 'ulysses brooks'),
  ('seed_t09_wr3', 'Vince Knox', 'WR', 'CIN', 'Active', 'vince knox'),
  ('seed_t09_te', 'Ian Crowe TE', 'TE', 'MIA', 'Active', 'ian crowe te'),
  ('seed_t09_wr4', 'Lane Pierce', 'WR', 'CIN', 'Active', 'lane pierce'),
  ('seed_t09_rb3', 'Kyle Boone', 'RB', 'MIN', 'Active', 'kyle boone'),
  ('seed_t09_wr5', 'Lane WR', 'WR', 'MIN', 'Active', 'lane wr'),
  ('seed_t10_qb', 'Omar Reid', 'QB', 'GB', 'Active', 'omar reid'),
  ('seed_t10_rb1', 'Felix Grant', 'RB', 'LAR', 'Active', 'felix grant'),
  ('seed_t10_rb2', 'Drew Salas', 'RB', 'MIN', 'Active', 'drew salas'),
  ('seed_t10_wr1', 'WR Island One', 'WR', 'FA', 'Active', 'wr island one'),
  ('seed_t10_wr2', 'WR Island Two', 'WR', 'FA', 'Active', 'wr island two'),
  ('seed_t10_wr3', 'WR Island Three', 'WR', 'FA', 'Active', 'wr island three'),
  ('seed_t10_te', 'TE Island', 'TE', 'FA', 'Active', 'te island'),
  ('seed_t10_rb3', 'RB Island', 'RB', 'FA', 'Active', 'rb island'),
  ('seed_t10_wr4', 'WR Island Four', 'WR', 'FA', 'Active', 'wr island four'),
  ('seed_t11_qb', 'PPR Qb', 'QB', 'FA', 'Active', 'ppr qb'),
  ('seed_t11_rb1', 'PPR Rb One', 'RB', 'FA', 'Active', 'ppr rb one'),
  ('seed_t11_rb2', 'PPR Rb Two', 'RB', 'FA', 'Active', 'ppr rb two'),
  ('seed_t11_wr1', 'PPR Wr One', 'WR', 'FA', 'Active', 'ppr wr one'),
  ('seed_t11_wr2', 'PPR Wr Two', 'WR', 'FA', 'Active', 'ppr wr two'),
  ('seed_t11_wr3', 'PPR Wr Three', 'WR', 'FA', 'Active', 'ppr wr three'),
  ('seed_t11_te', 'PPR Te', 'TE', 'FA', 'Active', 'ppr te'),
  ('seed_t11_wr4', 'PPR Wr Four', 'WR', 'FA', 'Active', 'ppr wr four'),
  ('seed_t11_rb3', 'PPR Rb Three', 'RB', 'FA', 'Active', 'ppr rb three'),
  ('seed_t12_qb', 'Commish Qb', 'QB', 'FA', 'Active', 'commish qb'),
  ('seed_t12_rb1', 'Commish Rb One', 'RB', 'FA', 'Active', 'commish rb one'),
  ('seed_t12_rb2', 'Commish Rb Two', 'RB', 'FA', 'Active', 'commish rb two'),
  ('seed_t12_wr1', 'Commish Wr One', 'WR', 'FA', 'Active', 'commish wr one'),
  ('seed_t12_wr2', 'Commish Wr Two', 'WR', 'FA', 'Active', 'commish wr two'),
  ('seed_t12_wr3', 'Commish Wr Three', 'WR', 'FA', 'Active', 'commish wr three'),
  ('seed_t12_te', 'Commish Te', 'TE', 'FA', 'Active', 'commish te'),
  ('seed_t12_wr4', 'Commish Wr Four', 'WR', 'FA', 'Active', 'commish wr four'),
  ('seed_t12_rb3', 'Commish Rb Three', 'RB', 'FA', 'Active', 'commish rb three')
on conflict (id) do update
set
  full_name = excluded.full_name,
  position = excluded.position,
  nfl_team = excluded.nfl_team,
  search_name = excluded.search_name,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- Clear prior seed contracts / dead cap, then insert fresh
-- ---------------------------------------------------------------------------
delete from public.dead_cap where reason like 'LOCAL SEED:%';
delete from public.contracts where player_id like 'seed_%';

insert into public.contracts (
  player_id, team_id, salary_cents, first_season, last_season,
  acquisition_type, status, on_ir
)
select
  v.player_id,
  t.id,
  v.salary_dollars * 100,
  v.first_season,
  v.last_season,
  v.acquisition::public.acquisition_type,
  'active',
  v.on_ir
from (
  values
  -- Team 1 Midnight Express ~$218
  (1, 'seed_t01_qb', 45, 2025, 2027, 'initial_import', false),
  (1, 'seed_t01_rb1', 38, 2025, 2027, 'initial_import', false),
  (1, 'seed_t01_rb2', 12, 2026, 2028, 'free_agent', false),
  (1, 'seed_t01_wr1', 42, 2024, 2026, 'initial_import', false),
  (1, 'seed_t01_wr2', 28, 2025, 2027, 'initial_import', false),
  (1, 'seed_t01_wr3', 18, 2026, 2028, 'free_agent', false),
  (1, 'seed_t01_te', 22, 2025, 2027, 'initial_import', false),
  (1, 'seed_t01_wr4', 8, 2026, 2028, 'rookie_draft', false),
  (1, 'seed_t01_rb3', 5, 2026, 2028, 'free_agent', false),
  -- Team 2 ~$198
  (2, 'seed_t02_qb', 40, 2025, 2027, 'initial_import', false),
  (2, 'seed_t02_rb1', 35, 2024, 2026, 'initial_import', false),
  (2, 'seed_t02_rb2', 15, 2026, 2028, 'free_agent', false),
  (2, 'seed_t02_wr1', 36, 2025, 2027, 'initial_import', false),
  (2, 'seed_t02_wr2', 24, 2025, 2027, 'aav_resign', false),
  (2, 'seed_t02_wr3', 14, 2026, 2028, 'free_agent', false),
  (2, 'seed_t02_te', 18, 2025, 2027, 'initial_import', false),
  (2, 'seed_t02_wr4', 10, 2026, 2028, 'rookie_draft', false),
  (2, 'seed_t02_rb3', 6, 2026, 2028, 'free_agent', true),
  -- Team 3 Cap Crushers ~$270 (nearer the top)
  (3, 'seed_t03_qb', 48, 2025, 2027, 'initial_import', false),
  (3, 'seed_t03_rb1', 40, 2025, 2027, 'initial_import', false),
  (3, 'seed_t03_rb2', 22, 2026, 2028, 'free_agent', false),
  (3, 'seed_t03_wr1', 44, 2024, 2026, 'initial_import', false),
  (3, 'seed_t03_wr2', 32, 2025, 2027, 'initial_import', false),
  (3, 'seed_t03_wr3', 26, 2026, 2028, 'free_agent', false),
  (3, 'seed_t03_te', 20, 2025, 2027, 'initial_import', false),
  (3, 'seed_t03_wr4', 16, 2026, 2028, 'aav_resign', false),
  (3, 'seed_t03_rb3', 12, 2026, 2028, 'free_agent', false),
  (3, 'seed_t03_wr5', 10, 2026, 2028, 'rookie_draft', false),
  -- Team 4 ~$175
  (4, 'seed_t04_qb', 35, 2025, 2027, 'initial_import', false),
  (4, 'seed_t04_rb1', 30, 2025, 2027, 'initial_import', false),
  (4, 'seed_t04_rb2', 11, 2026, 2028, 'free_agent', false),
  (4, 'seed_t04_wr1', 33, 2025, 2027, 'initial_import', false),
  (4, 'seed_t04_wr2', 21, 2025, 2027, 'initial_import', false),
  (4, 'seed_t04_wr3', 15, 2026, 2028, 'free_agent', false),
  (4, 'seed_t04_te', 17, 2024, 2026, 'initial_import', false),
  (4, 'seed_t04_wr4', 9, 2026, 2028, 'rookie_draft', false),
  (4, 'seed_t04_rb3', 4, 2026, 2028, 'free_agent', false),
  -- Team 5 ~$202
  (5, 'seed_t05_qb', 38, 2025, 2027, 'initial_import', false),
  (5, 'seed_t05_rb1', 34, 2025, 2027, 'initial_import', false),
  (5, 'seed_t05_rb2', 13, 2026, 2028, 'free_agent', false),
  (5, 'seed_t05_wr1', 39, 2024, 2026, 'initial_import', false),
  (5, 'seed_t05_wr2', 25, 2025, 2027, 'aav_resign', false),
  (5, 'seed_t05_wr3', 19, 2026, 2028, 'free_agent', false),
  (5, 'seed_t05_te', 16, 2025, 2027, 'initial_import', false),
  (5, 'seed_t05_wr4', 11, 2026, 2028, 'rookie_draft', false),
  (5, 'seed_t05_rb3', 7, 2026, 2028, 'free_agent', false),
  -- Team 6 ~$161
  (6, 'seed_t06_qb', 32, 2025, 2027, 'initial_import', false),
  (6, 'seed_t06_rb1', 28, 2025, 2027, 'initial_import', false),
  (6, 'seed_t06_rb2', 14, 2026, 2028, 'free_agent', false),
  (6, 'seed_t06_wr1', 30, 2025, 2027, 'initial_import', false),
  (6, 'seed_t06_wr2', 20, 2025, 2027, 'initial_import', false),
  (6, 'seed_t06_wr3', 12, 2026, 2028, 'free_agent', false),
  (6, 'seed_t06_te', 14, 2025, 2027, 'initial_import', false),
  (6, 'seed_t06_wr4', 8, 2026, 2028, 'rookie_draft', false),
  (6, 'seed_t06_rb3', 3, 2026, 2028, 'commissioner_adjustment', false),
  -- Team 7 ~$218
  (7, 'seed_t07_qb', 42, 2024, 2026, 'initial_import', false),
  (7, 'seed_t07_rb1', 36, 2025, 2027, 'initial_import', false),
  (7, 'seed_t07_rb2', 16, 2026, 2028, 'free_agent', false),
  (7, 'seed_t07_wr1', 37, 2025, 2027, 'initial_import', false),
  (7, 'seed_t07_wr2', 27, 2025, 2027, 'aav_resign', false),
  (7, 'seed_t07_wr3', 21, 2026, 2028, 'free_agent', false),
  (7, 'seed_t07_te', 19, 2025, 2027, 'initial_import', false),
  (7, 'seed_t07_wr4', 12, 2026, 2028, 'rookie_draft', false),
  (7, 'seed_t07_rb3', 8, 2026, 2028, 'free_agent', true),
  -- Team 8 Rookie Royals ~$129 (younger / cheaper)
  (8, 'seed_t08_qb', 18, 2026, 2028, 'rookie_draft', false),
  (8, 'seed_t08_rb1', 22, 2025, 2027, 'initial_import', false),
  (8, 'seed_t08_rb2', 9, 2026, 2028, 'rookie_draft', false),
  (8, 'seed_t08_wr1', 26, 2025, 2027, 'initial_import', false),
  (8, 'seed_t08_wr2', 17, 2026, 2028, 'free_agent', false),
  (8, 'seed_t08_wr3', 14, 2026, 2028, 'rookie_draft', false),
  (8, 'seed_t08_te', 11, 2026, 2028, 'rookie_draft', false),
  (8, 'seed_t08_wr4', 7, 2026, 2028, 'free_agent', false),
  (8, 'seed_t08_rb3', 5, 2026, 2028, 'free_agent', false),
  -- Team 9 ~$188
  (9, 'seed_t09_qb', 36, 2025, 2027, 'initial_import', false),
  (9, 'seed_t09_rb1', 22, 2025, 2027, 'initial_import', false),
  (9, 'seed_t09_rb2', 14, 2026, 2028, 'free_agent', false),
  (9, 'seed_t09_wr1', 31, 2025, 2027, 'initial_import', false),
  (9, 'seed_t09_wr2', 29, 2024, 2026, 'initial_import', false),
  (9, 'seed_t09_wr3', 13, 2026, 2028, 'free_agent', false),
  (9, 'seed_t09_te', 15, 2025, 2027, 'initial_import', false),
  (9, 'seed_t09_wr4', 10, 2026, 2028, 'aav_resign', false),
  (9, 'seed_t09_rb3', 8, 2026, 2028, 'free_agent', false),
  (9, 'seed_t09_wr5', 6, 2026, 2028, 'rookie_draft', false),
  -- Team 10 IR Island ~$184 (two on IR)
  (10, 'seed_t10_qb', 20, 2026, 2028, 'rookie_draft', false),
  (10, 'seed_t10_rb1', 34, 2025, 2027, 'initial_import', true),
  (10, 'seed_t10_rb2', 12, 2026, 2028, 'free_agent', false),
  (10, 'seed_t10_wr1', 30, 2025, 2027, 'initial_import', false),
  (10, 'seed_t10_wr2', 22, 2025, 2027, 'initial_import', false),
  (10, 'seed_t10_wr3', 14, 2026, 2028, 'free_agent', true),
  (10, 'seed_t10_te', 16, 2025, 2027, 'aav_resign', false),
  (10, 'seed_t10_rb3', 11, 2026, 2028, 'free_agent', false),
  (10, 'seed_t10_wr4', 25, 2025, 2027, 'initial_import', false),
  -- Team 11 ~$198
  (11, 'seed_t11_qb', 41, 2025, 2027, 'initial_import', false),
  (11, 'seed_t11_rb1', 33, 2025, 2027, 'initial_import', false),
  (11, 'seed_t11_rb2', 15, 2026, 2028, 'free_agent', false),
  (11, 'seed_t11_wr1', 35, 2025, 2027, 'initial_import', false),
  (11, 'seed_t11_wr2', 24, 2025, 2027, 'initial_import', false),
  (11, 'seed_t11_wr3', 18, 2026, 2028, 'free_agent', false),
  (11, 'seed_t11_te', 17, 2025, 2027, 'initial_import', false),
  (11, 'seed_t11_wr4', 9, 2026, 2028, 'rookie_draft', false),
  (11, 'seed_t11_rb3', 6, 2026, 2028, 'free_agent', false),
  -- Team 12 ~$188
  (12, 'seed_t12_qb', 37, 2025, 2027, 'initial_import', false),
  (12, 'seed_t12_rb1', 31, 2025, 2027, 'initial_import', false),
  (12, 'seed_t12_rb2', 14, 2026, 2028, 'free_agent', false),
  (12, 'seed_t12_wr1', 34, 2024, 2026, 'initial_import', false),
  (12, 'seed_t12_wr2', 23, 2025, 2027, 'aav_resign', false),
  (12, 'seed_t12_wr3', 16, 2026, 2028, 'free_agent', false),
  (12, 'seed_t12_te', 18, 2025, 2027, 'initial_import', false),
  (12, 'seed_t12_wr4', 10, 2026, 2028, 'rookie_draft', false),
  (12, 'seed_t12_rb3', 5, 2026, 2028, 'free_agent', false)
) as v(roster, player_id, salary_dollars, first_season, last_season, acquisition, on_ir)
join public.teams t on t.sleeper_roster_id = v.roster
where t.sleeper_owner_id like 'seed_owner_%';

-- Example dead-cap row for Cap Crushers
insert into public.dead_cap (team_id, season, amount_cents, player_id, reason)
select
  t.id,
  2026,
  700,
  'seed_t03_rb2',
  'LOCAL SEED: example in-season free-agent release dead cap ($7.00)'
from public.teams t
where t.sleeper_owner_id = 'seed_owner_03';

-- Draft picks: each team owns original rounds 1–5 for 2027–2029
insert into public.draft_picks (season, round, original_team_id, current_team_id)
select
  season,
  round,
  t.id,
  t.id
from public.teams t
cross join generate_series(2027, 2029) as season
cross join generate_series(1, 5) as round
where t.sleeper_owner_id like 'seed_owner_%'
on conflict (season, round, original_team_id) do nothing;

-- ---------------------------------------------------------------------------
-- Sample AAV values for 2027 (players whose contracts end after 2026)
-- Used to exercise Phase 8 expiring / August 15 without a CSV upload.
-- ---------------------------------------------------------------------------
insert into public.aav_uploads (season, file_name, row_count, notes)
select 2027, 'phase3_local_seed.csv', 0, 'LOCAL SEED AAV for Phase 8'
where not exists (
  select 1 from public.aav_uploads u
  where u.season = 2027 and u.file_name = 'phase3_local_seed.csv'
);

insert into public.aav_values (season, player_id, value_cents, upload_id)
select
  2027,
  c.player_id,
  -- Vary AAV: roughly 60–140% of old salary, min $1
  greatest(100, (c.salary_cents * (70 + (abs(hashtext(c.player_id)) % 71)) / 100)),
  u.id
from public.contracts c
join public.aav_uploads u
  on u.season = 2027 and u.file_name = 'phase3_local_seed.csv'
where c.status = 'active'
  and c.last_season = 2026
on conflict (season, player_id, upload_id) do update
set value_cents = excluded.value_cents;

update public.aav_uploads u
set row_count = (
  select count(*)::int from public.aav_values v where v.upload_id = u.id
)
where u.season = 2027 and u.file_name = 'phase3_local_seed.csv';

commit;
