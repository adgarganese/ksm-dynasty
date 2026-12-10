import type { CapSettings, ContractInput, DeadCapEntry } from "@/lib/rules";
import type { PlayerPosition } from "@/lib/supabase/types";

export type PlannerTeam = {
  id: string;
  name: string;
  avatar: string | null;
};

export type PlannerContract = {
  id: string;
  teamId: string;
  playerId: string;
  playerName: string;
  position: PlayerPosition | null;
  nflTeam: string | null;
  salaryCents: number;
  onIr: boolean;
  firstSeason: number;
  lastSeason: number;
  acquisitionType: string;
};

export type PlannerPick = {
  id: string;
  season: number;
  round: number;
  pickInRound: number | null;
  originalTeamId: string;
  currentTeamId: string;
  originalTeamName: string;
  salaryLabel: string;
};

export type PlannerAsset = {
  key: string;
  fromTeamId: string;
  toTeamId: string;
  contractId?: string;
  draftPickId?: string;
};

export type PlannerScenarioSeed = {
  id: string;
  title: string;
  notes: string;
  shareToken: string;
  teamIds: string[];
  assets: PlannerAsset[];
  reviewStatus: "pending" | "approved" | "flagged" | null;
  reviewNote: string | null;
  canEdit: boolean;
};

export type TradePlannerProps = {
  teams: PlannerTeam[];
  contracts: PlannerContract[];
  picks: PlannerPick[];
  contractInputs: ContractInput[];
  deadCapEntries: DeadCapEntry[];
  capSettings: CapSettings;
  currentSeason: number;
  viewerTeamId: string | null;
  isCommissioner: boolean;
  scenario: PlannerScenarioSeed | null;
};
