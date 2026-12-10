/** Verified against https://docs.sleeper.com (read-only public API). */

export type SleeperNflState = {
  week: number;
  leg: number;
  season: string;
  previous_season: string;
  season_type: string;
  season_start_date?: string;
  league_season: string;
  league_create_season?: string;
  display_week?: number;
  season_has_scores?: boolean;
};

export type SleeperLeague = {
  league_id: string;
  name: string;
  status: string;
  sport: string;
  season: string;
  season_type?: string;
  total_rosters: number;
  previous_league_id: string | null;
  draft_id?: string | null;
  avatar?: string | null;
  settings?: Record<string, unknown> | null;
  roster_positions?: string[] | null;
};

export type SleeperUser = {
  user_id: string;
  username?: string | null;
  display_name?: string | null;
  avatar?: string | null;
  is_owner?: boolean;
  metadata?: {
    team_name?: string | null;
  } | null;
};

export type SleeperRoster = {
  roster_id: number;
  owner_id: string | null;
  league_id?: string;
  players: string[] | null;
  reserve: string[] | null;
  /** Ignored for roster limits (league has no taxi); still used for presence reconcile. */
  taxi?: string[] | null;
  starters?: string[] | null;
  settings?: Record<string, unknown> | null;
};

export type SleeperWaiverBudgetMove = {
  sender: number;
  receiver: number;
  amount: number;
};

export type SleeperTradedPick = {
  season: string;
  round: number;
  roster_id: number;
  previous_owner_id: number;
  owner_id: number;
};

export type SleeperTransaction = {
  transaction_id: string;
  type: string;
  status: string;
  status_updated?: number;
  created?: number;
  leg?: number;
  roster_ids?: number[];
  consenter_ids?: number[];
  creator?: string;
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
  draft_picks?: SleeperTradedPick[] | null;
  waiver_budget?: SleeperWaiverBudgetMove[] | null;
  settings?: { waiver_bid?: number } | null;
  metadata?: Record<string, unknown> | null;
};

export type SleeperDraft = {
  draft_id: string;
  league_id?: string | null;
  status: string;
  type?: string;
  season: string;
  sport?: string;
  start_time?: number | null;
  settings?: Record<string, unknown> | null;
  draft_order?: Record<string, number> | null;
  slot_to_roster_id?: Record<string, number> | null;
};

export type SleeperDraftPick = {
  player_id: string;
  picked_by?: string;
  roster_id?: number | string | null;
  round: number;
  draft_slot?: number;
  pick_no: number;
  is_keeper?: boolean | null;
  draft_id: string;
  metadata?: {
    first_name?: string;
    last_name?: string;
    position?: string;
    team?: string;
    player_id?: string;
  } | null;
};

export type SleeperPlayer = {
  player_id: string;
  first_name?: string | null;
  last_name?: string | null;
  full_name?: string | null;
  position?: string | null;
  fantasy_positions?: string[] | null;
  team?: string | null;
  status?: string | null;
  age?: number | null;
  years_exp?: number | null;
  active?: boolean | null;
  search_full_name?: string | null;
};
