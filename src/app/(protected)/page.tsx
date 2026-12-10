export const instant = false;

import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, Clock3 } from "lucide-react";

import { LeagueCapTable } from "@/components/league/league-cap-table";
import { Money } from "@/components/league/money";
import { AppHeader } from "@/components/layout/app-header";
import { LastSyncedLabel } from "@/components/layout/last-synced";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { nextExpiringDeadline } from "@/lib/league/deadline";
import { isCommissionerRole } from "@/lib/auth/permissions";
import {
  buildTeamCapRows,
  loadLeagueContext,
  loadOpenViolations,
} from "@/lib/league/load";
import { transactionTypeLabel } from "@/lib/league/labels";
import { formatDollarsFromCents, formatLeagueDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { countPendingTradeReviews } from "@/lib/trades/load";

export const metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const ctx = await loadLeagueContext();
  const rows = buildTeamCapRows(ctx).map(({ team, snapshot }) => ({
    teamId: team.id,
    name: team.name,
    avatar: team.avatar,
    capUsedCents: snapshot.capUsedCents,
    capSpaceCents: snapshot.capSpaceCents,
    deadCapCents: snapshot.deadCapCents,
    activeCount: snapshot.activeCount,
    irCount: snapshot.irCount,
    overCap: snapshot.overCap,
  }));

  const violations = await loadOpenViolations(ctx.currentSeason);
  const teamName = new Map(ctx.teams.map((t) => [t.id, t.name]));

  const supabase = await createClient();
  const { data: recentTxns } = await supabase
    .from("transactions_processed")
    .select("*")
    .is("ignored_reason", null)
    .order("occurred_at", { ascending: false })
    .limit(10);

  const pendingExpiring =
    profile?.team_id != null
      ? ctx.contracts.filter(
          (c) =>
            c.team_id === profile.team_id && c.status === "pending_expiring",
        ).length
      : 0;

  const pendingTradeReviews = isCommissionerRole(profile?.role)
    ? await countPendingTradeReviews()
    : 0;

  const showDeadline = ctx.phase === "OFFSEASON";
  const deadline = showDeadline
    ? nextExpiringDeadline({
        month: ctx.settings?.expiring_decision_month ?? 8,
        day: ctx.settings?.expiring_decision_day ?? 15,
        timeZone: ctx.settings?.league_timezone ?? "America/New_York",
      })
    : null;

  const contractsReadyToExpire = ctx.contracts.filter(
    (c) => c.status === "active" && c.last_season === ctx.currentSeason,
  ).length;
  const suggestNewLeagueYear =
    isCommissionerRole(profile?.role) &&
    ctx.phase === "OFFSEASON" &&
    contractsReadyToExpire > 0 &&
    pendingExpiring === 0;

  return (
    <>
      <AppHeader
        title="Dashboard"
        description={`${ctx.settings?.league_name ?? "League"} · ${ctx.currentSeason} ${ctx.phase === "IN_SEASON" ? "in season" : "offseason"}`}
        trailing={
          <Suspense fallback={null}>
            <LastSyncedLabel />
          </Suspense>
        }
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        {(violations.length > 0 ||
          pendingExpiring > 0 ||
          pendingTradeReviews > 0 ||
          suggestNewLeagueYear) && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold tracking-tight">Alerts</h2>
            {suggestNewLeagueYear ? (
              <Alert>
                <Clock3 />
                <AlertTitle>Start the new league year?</AlertTitle>
                <AlertDescription>
                  {contractsReadyToExpire} contract
                  {contractsReadyToExpire === 1 ? "" : "s"} finish after{" "}
                  {ctx.currentSeason}.{" "}
                  <Link
                    href="/commissioner/league-year"
                    className="underline-offset-2 hover:underline"
                  >
                    Open Start New League Year
                  </Link>{" "}
                  to clear dead cap and open expiring decisions.
                </AlertDescription>
              </Alert>
            ) : null}
            {violations.length > 0 ? (
              <Alert variant="destructive">
                <AlertTriangle />
                <AlertTitle>
                  {violations.length} open violation
                  {violations.length === 1 ? "" : "s"}
                </AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-inside list-disc">
                    {violations.slice(0, 5).map((v) => (
                      <li key={v.id}>
                        <Link
                          href={`/teams/${v.team_id}`}
                          className="underline-offset-2 hover:underline"
                        >
                          {teamName.get(v.team_id) ?? "Team"}
                        </Link>
                        : {v.type.replaceAll("_", " ")}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            ) : null}
            {pendingExpiring > 0 ? (
              <Alert>
                <Clock3 />
                <AlertTitle>
                  {pendingExpiring} expiring contract
                  {pendingExpiring === 1 ? "" : "s"} need a decision
                </AlertTitle>
                <AlertDescription>
                  <Link
                    href="/expiring"
                    className="underline-offset-2 hover:underline"
                  >
                    Open expiring contracts
                  </Link>{" "}
                  to re-sign, release, or set priority before August 15.
                </AlertDescription>
              </Alert>
            ) : null}
            {pendingTradeReviews > 0 ? (
              <Alert>
                <AlertTriangle />
                <AlertTitle>
                  {pendingTradeReviews} trade
                  {pendingTradeReviews === 1 ? "" : "s"} awaiting review
                </AlertTitle>
                <AlertDescription>
                  <Link
                    href="/commissioner/trades"
                    className="underline-offset-2 hover:underline"
                  >
                    Open the Trade Review Queue
                  </Link>{" "}
                  to approve or flag for cap compliance.
                </AlertDescription>
              </Alert>
            ) : null}
          </section>
        )}

        {deadline ? (
          <section className="border-border from-primary/10 via-background to-background rounded-xl border bg-gradient-to-br p-4 md:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">August 15 deadline</Badge>
              <span className="text-sm font-medium tabular-nums">
                {deadline.daysRemaining} day
                {deadline.daysRemaining === 1 ? "" : "s"} remaining
              </span>
              <Button asChild variant="outline" size="sm" className="ml-auto">
                <Link href="/expiring">Expiring contracts</Link>
              </Button>
            </div>
            <p className="text-muted-foreground mt-2 text-sm">
              Expiring-contract decisions are due August 15 (
              {ctx.settings?.league_timezone ?? "America/New_York"}).
            </p>
          </section>
        ) : null}

        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                League cap table
              </h2>
              <p className="text-muted-foreground text-xs md:text-sm">
                Hard cap{" "}
                <Money cents={ctx.capSettings.salaryCapCents} className="text-xs" />{" "}
                · click a team for roster and 3-year outlook
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/teams">All teams</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/transactions">Transactions</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/draft-picks">Draft picks</Link>
              </Button>
            </div>
          </div>
          <LeagueCapTable rows={rows} />
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight">
              Recent transactions
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/transactions">View all</Link>
            </Button>
          </div>
          {!recentTxns?.length ? (
            <p className="text-muted-foreground text-sm">
              No processed transactions yet. After baseline + sync, adds, drops,
              and trades show here with salaries.
            </p>
          ) : (
            <ul className="border-border divide-border divide-y rounded-xl border">
              {recentTxns.map((txn) => {
                const payload = txn.payload as {
                  adds?: Record<string, number> | null;
                  drops?: Record<string, number> | null;
                  settings?: { waiver_bid?: number } | null;
                } | null;
                const bid =
                  payload?.settings?.waiver_bid != null
                    ? formatDollarsFromCents(payload.settings.waiver_bid * 100)
                    : null;
                return (
                  <li
                    key={txn.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">
                          {transactionTypeLabel(txn.transaction_type)}
                        </Badge>
                        <span className="text-muted-foreground tabular-nums">
                          {formatLeagueDateTime(
                            txn.occurred_at,
                            ctx.settings?.league_timezone,
                          )}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {payload?.adds
                          ? `${Object.keys(payload.adds).length} add(s)`
                          : null}
                        {payload?.adds && payload?.drops ? " · " : null}
                        {payload?.drops
                          ? `${Object.keys(payload.drops).length} drop(s)`
                          : null}
                        {!payload?.adds && !payload?.drops
                          ? txn.sleeper_transaction_id
                          : null}
                      </p>
                    </div>
                    {bid ? (
                      <span className="font-medium tabular-nums" data-money>
                        Bid {bid}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
