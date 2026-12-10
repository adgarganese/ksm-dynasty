export const instant = false;

import Link from "next/link";

import { TransactionsLog } from "@/components/league/transactions-log";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { loadLeagueContext } from "@/lib/league/load";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Transactions",
};

export default async function TransactionsPage() {
  const ctx = await loadLeagueContext();
  const supabase = await createClient();
  const { data: txns } = await supabase
    .from("transactions_processed")
    .select("*")
    .is("ignored_reason", null)
    .order("occurred_at", { ascending: false })
    .limit(300);

  const teamsByRosterId = new Map(
    ctx.teams
      .filter((t) => t.sleeper_roster_id != null)
      .map((t) => [t.sleeper_roster_id as number, t]),
  );
  const teamById = new Map(ctx.teams.map((t) => [t.id, t]));

  const rows = (txns ?? []).map((txn) => {
    const payload = (txn.payload ?? {}) as {
      adds?: Record<string, number> | null;
      drops?: Record<string, number> | null;
      roster_ids?: number[] | null;
      settings?: { waiver_bid?: number } | null;
      draft_picks?: unknown[] | null;
    };
    const rosterIds = new Set<number>();
    for (const id of payload.roster_ids ?? []) rosterIds.add(id);
    for (const id of Object.values(payload.adds ?? {})) rosterIds.add(id);
    for (const id of Object.values(payload.drops ?? {})) rosterIds.add(id);

    const teams = [...rosterIds]
      .map((id) => teamsByRosterId.get(id))
      .filter(Boolean) as { id: string; name: string }[];

    const addCount = Object.keys(payload.adds ?? {}).length;
    const dropCount = Object.keys(payload.drops ?? {}).length;
    const pickCount = payload.draft_picks?.length ?? 0;
    const parts: string[] = [];
    if (addCount) parts.push(`${addCount} add${addCount === 1 ? "" : "s"}`);
    if (dropCount) parts.push(`${dropCount} drop${dropCount === 1 ? "" : "s"}`);
    if (pickCount) parts.push(`${pickCount} pick${pickCount === 1 ? "" : "s"}`);
    if (!parts.length) parts.push(`Sleeper ${txn.sleeper_transaction_id}`);

    const occurred = txn.occurred_at ? new Date(txn.occurred_at) : null;
    const seasonGuess = occurred
      ? occurred.getUTCFullYear()
      : ctx.currentSeason;

    return {
      id: txn.id,
      sleeperTransactionId: txn.sleeper_transaction_id,
      type: txn.transaction_type,
      occurredAt: txn.occurred_at,
      seasonGuess,
      teamIds: teams.map((t) => t.id),
      teamNames: teams.map((t) => t.name),
      summary: parts.join(" · "),
      bidCents:
        payload.settings?.waiver_bid != null
          ? payload.settings.waiver_bid * 100
          : null,
      sleeperLeagueId: txn.sleeper_league_id,
    };
  });

  // Ensure team filter includes teams even if not in txn rows
  void teamById;

  return (
    <>
      <AppHeader
        title="Transactions"
        description="Adds, drops, trades, and commissioner moves"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/">Dashboard</Link>
          </Button>
        </div>
        <TransactionsLog
          rows={rows}
          teams={ctx.teams.map((t) => ({ id: t.id, name: t.name }))}
          timeZone={ctx.settings?.league_timezone ?? "America/New_York"}
        />
      </main>
    </>
  );
}
