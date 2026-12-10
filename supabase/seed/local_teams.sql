-- Deprecated for Phase 3+: use phase3_local.sql instead (includes these 12 teams
-- plus players, contracts, settings, rookie scale placeholders, and draft picks).
-- Kept so older Phase 2 README steps still work if someone only needs claim demo teams.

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
