import type { CapSettings, LeaguePhase } from "@/lib/rules/types";
import type { LeagueSettings, SyncRunStatus } from "@/lib/supabase/types";

export type SyncTriggerSource = "cron" | "manual" | "players_cron" | "vercel_cron";

export type SyncCounts = {
  playersUpserted?: number;
  teamsUpserted?: number;
  transactionsSeen?: number;
  transactionsApplied?: number;
  transactionsIgnored?: number;
  draftsProcessed?: number;
  rookieContractsCreated?: number;
  picksUpserted?: number;
  discrepanciesOpen?: number;
  discrepanciesCreated?: number;
  violationsOpened?: number;
  violationsResolved?: number;
  notificationsCreated?: number;
  remindersSent?: number;
  contractsReleased?: number;
  contractsCreated?: number;
  contractsMoved?: number;
  irUpdated?: number;
};

export type SyncContext = {
  leagueId: string;
  settings: LeagueSettings;
  capSettings: CapSettings;
  seasonYear: number;
  upcomingSeason: number;
  phase: LeaguePhase;
  currentWeek: number;
  baselineTimestamp: string | null;
  triggerSource: SyncTriggerSource;
  actorLabel: string;
};

export type SyncResult = {
  syncRunId: string;
  status: SyncRunStatus;
  counts: SyncCounts;
  errorMessage?: string | null;
  finishedAt: string;
};
