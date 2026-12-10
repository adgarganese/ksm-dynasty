export type UserRole = "owner" | "commissioner";
export type ClaimStatus = "pending" | "approved" | "rejected";
export type LeaguePhase = "IN_SEASON" | "OFFSEASON";
export type AcquisitionType =
  | "rookie_draft"
  | "free_agent"
  | "aav_resign"
  | "initial_import"
  | "commissioner_adjustment";
export type ContractStatus =
  | "active"
  | "released"
  | "expired"
  | "pending_expiring";
export type ExpiringChoice = "resign" | "release" | "pending";
export type TradeReviewStatus = "pending" | "approved" | "flagged";
export type ViolationType = "over_cap" | "over_roster" | "over_ir";
export type ViolationStatus = "open" | "resolved";
export type DiscrepancyStatus = "open" | "resolved" | "ignored";
export type SyncRunStatus = "running" | "success" | "partial" | "failed";
export type PlayerPosition = "QB" | "RB" | "WR" | "TE";

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Team = {
  id: string;
  sleeper_roster_id: number | null;
  sleeper_owner_id: string | null;
  sleeper_username: string | null;
  name: string;
  avatar: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = {
  id: string;
  email: string;
  display_name: string | null;
  role: UserRole;
  team_id: string | null;
  /** Opt-in for trade review emails (Phase 9). */
  email_trades: boolean;
  /** Opt-in for expiring / August 15 / reminder emails (Phase 9). */
  email_expiring: boolean;
  /** Opt-in for discrepancy batch emails (Phase 9). */
  email_discrepancies: boolean;
  created_at: string;
  updated_at: string;
};

export type TeamClaim = {
  id: string;
  user_id: string;
  team_id: string;
  sleeper_username: string;
  status: ClaimStatus;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LeagueSettings = {
  id: string;
  league_name: string;
  sleeper_league_id: string | null;
  team_count: number;
  scoring: string;
  roster_size: number;
  ir_spots: number;
  salary_cap_cents: number;
  contract_length_seasons: number;
  minimum_salary_cents: number;
  dead_cap_threshold_cents: number;
  dead_cap_percentage: number;
  dead_cap_acquisition_types: AcquisitionType[];
  expiring_decision_month: number;
  expiring_decision_day: number;
  draft_pick_window_seasons: number;
  rookie_draft_rounds: number;
  league_timezone: string;
  baseline_timestamp: string | null;
  created_at: string;
  updated_at: string;
};

export type Season = {
  id: string;
  season: number;
  sleeper_league_id: string | null;
  phase: LeaguePhase;
  starts_at: string | null;
  ends_at: string | null;
  is_current: boolean;
  created_at: string;
  updated_at: string;
};

export type Player = {
  id: string;
  full_name: string;
  position: PlayerPosition | null;
  nfl_team: string | null;
  status: string | null;
  age: number | null;
  years_exp: number | null;
  search_name: string | null;
  created_at: string;
  updated_at: string;
};

export type Contract = {
  id: string;
  player_id: string;
  team_id: string;
  salary_cents: number;
  first_season: number;
  last_season: number;
  acquisition_type: AcquisitionType;
  status: ContractStatus;
  source_transaction_id: string | null;
  on_ir: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  ended_at: string | null;
};

export type DeadCap = {
  id: string;
  team_id: string;
  season: number;
  amount_cents: number;
  player_id: string | null;
  contract_id: string | null;
  reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type RookieScale = {
  id: string;
  round: number;
  pick_in_round: number | null;
  salary_cents: number | null;
  created_at: string;
  updated_at: string;
};

export type DraftPick = {
  id: string;
  season: number;
  round: number;
  original_team_id: string;
  current_team_id: string;
  pick_in_round: number | null;
  sleeper_pick_id: string | null;
  created_at: string;
  updated_at: string;
};

export type TransactionProcessed = {
  id: string;
  sleeper_transaction_id: string;
  sleeper_league_id: string | null;
  transaction_type: string | null;
  transaction_status: string | null;
  occurred_at: string | null;
  processed_at: string;
  payload: Json | null;
  ignored_reason: string | null;
};

export type SyncRun = {
  id: string;
  status: SyncRunStatus;
  started_at: string;
  finished_at: string | null;
  trigger_source: string | null;
  counts: Json;
  error_message: string | null;
  created_at: string;
};

export type Discrepancy = {
  id: string;
  team_id: string | null;
  player_id: string | null;
  status: DiscrepancyStatus;
  kind: string;
  suggested_fix: string | null;
  details: Json | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Violation = {
  id: string;
  team_id: string;
  season: number;
  type: ViolationType;
  status: ViolationStatus;
  details: Json | null;
  opened_at: string;
  resolved_at: string | null;
  last_notified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AuditLog = {
  id: string;
  actor_id: string | null;
  actor_label: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_value: Json | null;
  after_value: Json | null;
  reason: string | null;
  created_at: string;
};

export type AavUpload = {
  id: string;
  season: number;
  uploaded_by: string | null;
  file_name: string | null;
  row_count: number | null;
  notes: string | null;
  created_at: string;
};

export type AavValue = {
  id: string;
  season: number;
  player_id: string;
  value_cents: number;
  upload_id: string;
  created_at: string;
};

export type ExpiringDecision = {
  id: string;
  contract_id: string;
  season: number;
  choice: ExpiringChoice;
  priority: number | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
};

export type TradeScenario = {
  id: string;
  created_by: string;
  title: string | null;
  share_token: string;
  team_ids: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type TradeScenarioAsset = {
  id: string;
  scenario_id: string;
  from_team_id: string;
  to_team_id: string;
  contract_id: string | null;
  draft_pick_id: string | null;
  created_at: string;
};

export type TradeReview = {
  id: string;
  scenario_id: string;
  submitted_by: string;
  status: TradeReviewStatus;
  commissioner_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Notification = {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  email_sent_at: string | null;
  payload: Json | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      teams: {
        Row: Team;
        Insert: Partial<Team> & Pick<Team, "name">;
        Update: Partial<Team>;
        Relationships: [];
      };
      profiles: {
        Row: Profile;
        Insert: Pick<Profile, "id" | "email"> & Partial<Profile>;
        Update: Partial<Omit<Profile, "id">>;
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      team_claims: {
        Row: TeamClaim;
        Insert: Pick<TeamClaim, "user_id" | "team_id" | "sleeper_username"> &
          Partial<TeamClaim>;
        Update: Partial<TeamClaim>;
        Relationships: [
          {
            foreignKeyName: "team_claims_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_claims_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      league_settings: {
        Row: LeagueSettings;
        Insert: Partial<LeagueSettings>;
        Update: Partial<LeagueSettings>;
        Relationships: [];
      };
      seasons: {
        Row: Season;
        Insert: Pick<Season, "season"> & Partial<Season>;
        Update: Partial<Season>;
        Relationships: [];
      };
      players: {
        Row: Player;
        Insert: Pick<Player, "id" | "full_name"> & Partial<Player>;
        Update: Partial<Player>;
        Relationships: [];
      };
      contracts: {
        Row: Contract;
        Insert: Pick<
          Contract,
          | "player_id"
          | "team_id"
          | "salary_cents"
          | "first_season"
          | "last_season"
          | "acquisition_type"
        > &
          Partial<Contract>;
        Update: Partial<Contract>;
        Relationships: [
          {
            foreignKeyName: "contracts_player_id_fkey";
            columns: ["player_id"];
            isOneToOne: false;
            referencedRelation: "players";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contracts_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      dead_cap: {
        Row: DeadCap;
        Insert: Pick<DeadCap, "team_id" | "season" | "amount_cents"> &
          Partial<DeadCap>;
        Update: Partial<DeadCap>;
        Relationships: [];
      };
      rookie_scale: {
        Row: RookieScale;
        Insert: Pick<RookieScale, "round"> & Partial<RookieScale>;
        Update: Partial<RookieScale>;
        Relationships: [];
      };
      draft_picks: {
        Row: DraftPick;
        Insert: Pick<
          DraftPick,
          "season" | "round" | "original_team_id" | "current_team_id"
        > &
          Partial<DraftPick>;
        Update: Partial<DraftPick>;
        Relationships: [];
      };
      transactions_processed: {
        Row: TransactionProcessed;
        Insert: Pick<TransactionProcessed, "sleeper_transaction_id"> &
          Partial<TransactionProcessed>;
        Update: Partial<TransactionProcessed>;
        Relationships: [];
      };
      sync_runs: {
        Row: SyncRun;
        Insert: Partial<SyncRun>;
        Update: Partial<SyncRun>;
        Relationships: [];
      };
      discrepancies: {
        Row: Discrepancy;
        Insert: Pick<Discrepancy, "kind"> & Partial<Discrepancy>;
        Update: Partial<Discrepancy>;
        Relationships: [];
      };
      violations: {
        Row: Violation;
        Insert: Pick<Violation, "team_id" | "season" | "type"> &
          Partial<Violation>;
        Update: Partial<Violation>;
        Relationships: [];
      };
      audit_log: {
        Row: AuditLog;
        Insert: Pick<AuditLog, "action" | "entity_type"> & Partial<AuditLog>;
        Update: Partial<AuditLog>;
        Relationships: [];
      };
      aav_uploads: {
        Row: AavUpload;
        Insert: Pick<AavUpload, "season"> & Partial<AavUpload>;
        Update: Partial<AavUpload>;
        Relationships: [];
      };
      aav_values: {
        Row: AavValue;
        Insert: Pick<
          AavValue,
          "season" | "player_id" | "value_cents" | "upload_id"
        > &
          Partial<AavValue>;
        Update: Partial<AavValue>;
        Relationships: [];
      };
      expiring_decisions: {
        Row: ExpiringDecision;
        Insert: Pick<ExpiringDecision, "contract_id" | "season"> &
          Partial<ExpiringDecision>;
        Update: Partial<ExpiringDecision>;
        Relationships: [
          {
            foreignKeyName: "expiring_decisions_contract_id_fkey";
            columns: ["contract_id"];
            isOneToOne: false;
            referencedRelation: "contracts";
            referencedColumns: ["id"];
          },
        ];
      };
      trade_scenarios: {
        Row: TradeScenario;
        Insert: Pick<TradeScenario, "created_by" | "team_ids"> &
          Partial<TradeScenario>;
        Update: Partial<Omit<TradeScenario, "id">>;
        Relationships: [];
      };
      trade_scenario_assets: {
        Row: TradeScenarioAsset;
        Insert: Pick<
          TradeScenarioAsset,
          "scenario_id" | "from_team_id" | "to_team_id"
        > &
          Partial<TradeScenarioAsset>;
        Update: Partial<TradeScenarioAsset>;
        Relationships: [
          {
            foreignKeyName: "trade_scenario_assets_scenario_id_fkey";
            columns: ["scenario_id"];
            isOneToOne: false;
            referencedRelation: "trade_scenarios";
            referencedColumns: ["id"];
          },
        ];
      };
      trade_reviews: {
        Row: TradeReview;
        Insert: Pick<TradeReview, "scenario_id" | "submitted_by"> &
          Partial<TradeReview>;
        Update: Partial<TradeReview>;
        Relationships: [
          {
            foreignKeyName: "trade_reviews_scenario_id_fkey";
            columns: ["scenario_id"];
            isOneToOne: false;
            referencedRelation: "trade_scenarios";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: Notification;
        Insert: Pick<Notification, "user_id" | "kind" | "title"> &
          Partial<Notification>;
        Update: Partial<Notification>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_commissioner: { Args: Record<string, never>; Returns: boolean };
      is_approved_member: { Args: Record<string, never>; Returns: boolean };
      current_profile_role: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
    };
    Enums: {
      user_role: UserRole;
      claim_status: ClaimStatus;
      league_phase: LeaguePhase;
      acquisition_type: AcquisitionType;
      contract_status: ContractStatus;
      expiring_choice: ExpiringChoice;
      trade_review_status: TradeReviewStatus;
      violation_type: ViolationType;
      violation_status: ViolationStatus;
      discrepancy_status: DiscrepancyStatus;
      sync_run_status: SyncRunStatus;
      player_position: PlayerPosition;
    };
    CompositeTypes: Record<string, never>;
  };
};
