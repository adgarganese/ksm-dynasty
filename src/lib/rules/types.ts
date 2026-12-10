/** Domain types for the pure rules engine (not DB row shapes). */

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

export type CapSettings = {
  salaryCapCents: number;
  contractLengthSeasons: number;
  minimumSalaryCents: number;
  deadCapThresholdCents: number;
  deadCapPercentage: number;
  deadCapAcquisitionTypes: readonly AcquisitionType[];
  maxActiveRoster: number;
  maxIr: number;
};

/** Defaults matching build-brief Section 4 (pass explicitly into rules functions). */
export const LEAGUE_DEFAULTS: CapSettings = {
  salaryCapCents: 35_000, // $350.00
  contractLengthSeasons: 3,
  minimumSalaryCents: 100, // $1.00
  deadCapThresholdCents: 1_000, // $10.00
  deadCapPercentage: 50,
  deadCapAcquisitionTypes: ["free_agent"],
  maxActiveRoster: 28,
  maxIr: 6,
};

export type ContractInput = {
  id: string;
  teamId: string;
  playerId: string;
  salaryCents: number;
  firstSeason: number;
  lastSeason: number;
  acquisitionType: AcquisitionType;
  status: ContractStatus;
  /** IR still counts against the cap (brief §5.5). */
  onIr?: boolean;
  sourceTransactionId?: string | null;
};

export type DeadCapEntry = {
  id?: string;
  teamId: string;
  season: number;
  amountCents: number;
  playerId?: string | null;
  contractId?: string | null;
  reason?: string | null;
};

export type RookieScaleSlot = {
  round: number;
  pickInRound: number | null;
  salaryCents: number | null;
};

export type PendingExpiringPlayer = {
  contractId: string;
  playerId: string;
  teamId: string;
  /** AAV in cents; missing or $0 → treat as minimum salary. */
  aavCents: number | null;
  choice: "resign" | "release" | "pending";
  /** Lower number = higher priority. Null → sort by AAV descending. */
  priority: number | null;
};

export type TradeAssetMove = {
  contractId: string;
  fromTeamId: string;
  toTeamId: string;
};

/** Draft pick ownership move in a planned trade (does not affect cap until drafted). */
export type DraftPickMove = {
  draftPickId: string;
  fromTeamId: string;
  toTeamId: string;
};

export type DraftPickInput = {
  id: string;
  season: number;
  round: number;
  originalTeamId: string;
  currentTeamId: string;
  pickInRound: number | null;
};

export type TeamCapSnapshot = {
  teamId: string;
  season: number;
  salaryCents: number;
  deadCapCents: number;
  capUsedCents: number;
  capSpaceCents: number;
  overCap: boolean;
  activeCount: number;
  irCount: number;
  overRoster: boolean;
  overIr: boolean;
};
