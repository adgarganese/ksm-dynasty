export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle } from "lucide-react";

import { CapBar } from "@/components/league/cap-bar";
import { CapStatusBadge } from "@/components/league/cap-status-badge";
import { Money } from "@/components/league/money";
import { OutlookChart } from "@/components/league/outlook-chart";
import { PositionChip } from "@/components/league/position-chip";
import {
  StickyTable,
  StickyTd,
  StickyTh,
} from "@/components/league/sticky-table";
import { TeamAvatar } from "@/components/league/team-avatar";
import { AppHeader } from "@/components/layout/app-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLeagueDateTime } from "@/lib/format";
import { acquisitionLabel } from "@/lib/league/labels";
import {
  loadLeagueContext,
  loadOpenViolations,
  loadTeamContracts,
  loadTeamDeadCap,
  loadTeamDraftPicks,
} from "@/lib/league/load";
import {
  draftPickSalaryDisplay,
  projectedRookieSalaryCents,
} from "@/lib/league/rookie-pick";
import { violationTypeLabel } from "@/lib/notifications";
import { contractYearOf, threeYearOutlook } from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";
import type { PlayerPosition } from "@/lib/supabase/types";

export const metadata = {
  title: "Team",
};

const POSITION_ORDER: Record<string, number> = {
  QB: 0,
  RB: 1,
  WR: 2,
  TE: 3,
};

export default async function TeamDetailPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const ctx = await loadLeagueContext();
  const team = ctx.teams.find((t) => t.id === teamId);
  if (!team) notFound();

  const [contracts, deadCap, picks, openViolations] = await Promise.all([
    loadTeamContracts(teamId),
    loadTeamDeadCap(teamId, ctx.currentSeason),
    loadTeamDraftPicks(teamId, [
      ctx.currentSeason,
      ctx.currentSeason + 1,
      ctx.currentSeason + 2,
    ]),
    loadOpenViolations(ctx.currentSeason),
  ]);
  const teamViolations = openViolations.filter((v) => v.team_id === teamId);

  const outlook = threeYearOutlook({
    teamId,
    currentSeason: ctx.currentSeason,
    contracts: ctx.contractInputs,
    deadCap: ctx.deadCapEntries,
    settings: ctx.capSettings,
  });
  const current = outlook[0]!;

  const projectedBySeason: Record<number, number> = {};
  for (const pick of picks) {
    // Only count future undrafted projected salaries for seasons in the window
    // that are not the current in-season year if already drafted — picks for
    // upcoming seasons always project.
    if (pick.season < ctx.currentSeason) continue;
    const cents = projectedRookieSalaryCents({
      round: pick.round,
      pickInRound: pick.pick_in_round,
      scale: ctx.rookieScaleSlots,
    });
    projectedBySeason[pick.season] =
      (projectedBySeason[pick.season] ?? 0) + cents;
  }

  const sortedRoster = [...contracts].sort((a, b) => {
    const pa = POSITION_ORDER[a.player?.position ?? ""] ?? 99;
    const pb = POSITION_ORDER[b.player?.position ?? ""] ?? 99;
    if (pa !== pb) return pa - pb;
    return b.salary_cents - a.salary_cents;
  });

  const supabase = await createClient();
  const { data: teamTxns } = await supabase
    .from("transactions_processed")
    .select("*")
    .is("ignored_reason", null)
    .order("occurred_at", { ascending: false })
    .limit(40);

  const rosterId = team.sleeper_roster_id;
  const filteredTxns = (teamTxns ?? []).filter((txn) => {
    if (rosterId == null) return false;
    const payload = txn.payload as {
      roster_ids?: number[] | null;
      adds?: Record<string, number> | null;
      drops?: Record<string, number> | null;
      conscription?: unknown;
    } | null;
    if (payload?.roster_ids?.includes(rosterId)) return true;
    const inAdds = Object.values(payload?.adds ?? {}).includes(rosterId);
    const inDrops = Object.values(payload?.drops ?? {}).includes(rosterId);
    return inAdds || inDrops;
  });

  const ownerProfile = await supabase
    .from("profiles")
    .select("display_name, email")
    .eq("team_id", teamId)
    .maybeSingle();

  return (
    <>
      <AppHeader
        title={team.name}
        description={`Season ${ctx.currentSeason} · ${ctx.phase === "IN_SEASON" ? "In season" : "Offseason"}`}
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/teams">All teams</Link>
          </Button>
        </div>

        {teamViolations.length > 0 ? (
          <Alert variant="destructive">
            <AlertTriangle />
            <AlertTitle>
              {teamViolations.length} open violation
              {teamViolations.length === 1 ? "" : "s"}
            </AlertTitle>
            <AlertDescription>
              This team is currently{" "}
              {teamViolations
                .map((v) => violationTypeLabel(v.type))
                .join(", ")}
              . The commissioner and owner handle enforcement; the site only
              reports.
            </AlertDescription>
          </Alert>
        ) : null}

        <section className="border-border from-primary/10 via-background to-background space-y-4 rounded-xl border bg-gradient-to-br p-5">
          <div className="flex flex-wrap items-start gap-4">
            <TeamAvatar name={team.name} avatar={team.avatar} size="lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight md:text-2xl">
                  {team.name}
                </h2>
                <CapStatusBadge
                  overCap={current.overCap}
                  capSpaceCents={current.capSpaceCents}
                />
              </div>
              <p className="text-muted-foreground text-sm">
                Owner:{" "}
                {ownerProfile.data?.display_name ??
                  ownerProfile.data?.email ??
                  team.sleeper_username ??
                  "Unclaimed"}
              </p>
              <CapBar
                usedCents={current.capUsedCents}
                capCents={ctx.capSettings.salaryCapCents}
                className="max-w-lg"
              />
              <p className="text-muted-foreground text-sm">
                Dead cap{" "}
                <Money cents={current.deadCapCents} /> · Roster{" "}
                <span className="tabular-nums">{current.activeCount}</span>/
                {ctx.capSettings.maxActiveRoster} active ·{" "}
                <span className="tabular-nums">{current.irCount}</span>/
                {ctx.capSettings.maxIr} IR
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            3-year cap outlook
          </h3>
          <OutlookChart
            outlook={outlook}
            projectedBySeason={projectedBySeason}
            salaryCapCents={ctx.capSettings.salaryCapCents}
          />
          <StickyTable label="Three-year outlook numbers">
            <thead>
              <tr>
                <StickyTh sticky>Season</StickyTh>
                <StickyTh>Salary</StickyTh>
                <StickyTh>Dead cap</StickyTh>
                <StickyTh>Projected rookies</StickyTh>
                <StickyTh>Space</StickyTh>
              </tr>
            </thead>
            <tbody>
              {outlook.map((snap) => {
                const projected = projectedBySeason[snap.season] ?? 0;
                const space =
                  ctx.capSettings.salaryCapCents -
                  snap.capUsedCents -
                  projected;
                return (
                  <tr key={snap.season}>
                    <StickyTd sticky className="font-medium tabular-nums">
                      {snap.season}
                    </StickyTd>
                    <StickyTd>
                      <Money cents={snap.salaryCents} />
                    </StickyTd>
                    <StickyTd>
                      <Money cents={snap.deadCapCents} tone="muted" />
                    </StickyTd>
                    <StickyTd>
                      <Money cents={projected} tone="muted" />
                    </StickyTd>
                    <StickyTd>
                      <Money
                        cents={space}
                        signed
                        tone={space < 0 ? "over" : "space"}
                      />
                    </StickyTd>
                  </tr>
                );
              })}
            </tbody>
          </StickyTable>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">Roster</h3>
          {!sortedRoster.length ? (
            <p className="text-muted-foreground text-sm">
              No active contracts for this team.
            </p>
          ) : (
            <StickyTable label="Team roster">
              <thead>
                <tr>
                  <StickyTh sticky>Player</StickyTh>
                  <StickyTh>Pos</StickyTh>
                  <StickyTh>NFL</StickyTh>
                  <StickyTh>Salary</StickyTh>
                  <StickyTh>Contract</StickyTh>
                  <StickyTh>Expires</StickyTh>
                  <StickyTh>Acquired</StickyTh>
                </tr>
              </thead>
              <tbody>
                {sortedRoster.map((row) => {
                  const year = contractYearOf(
                    {
                      firstSeason: row.first_season,
                      lastSeason: row.last_season,
                    },
                    ctx.currentSeason,
                  );
                  return (
                    <tr key={row.id} className="hover:bg-muted/40">
                      <StickyTd sticky>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {row.player?.full_name ?? row.player_id}
                          </span>
                          {row.on_ir ? (
                            <Badge variant="secondary">IR</Badge>
                          ) : null}
                          {row.status === "pending_expiring" ? (
                            <Badge variant="outline">Expiring</Badge>
                          ) : null}
                        </div>
                      </StickyTd>
                      <StickyTd>
                        <PositionChip
                          position={
                            (row.player?.position as PlayerPosition) ?? null
                          }
                        />
                      </StickyTd>
                      <StickyTd className="tabular-nums">
                        {row.player?.nfl_team ?? "—"}
                      </StickyTd>
                      <StickyTd>
                        <Money cents={row.salary_cents} />
                      </StickyTd>
                      <StickyTd className="tabular-nums">
                        {year != null ? `Year ${year} of 3` : "—"}
                      </StickyTd>
                      <StickyTd className="tabular-nums">
                        After {row.last_season}
                      </StickyTd>
                      <StickyTd className="text-muted-foreground">
                        {acquisitionLabel(row.acquisition_type)}
                      </StickyTd>
                    </tr>
                  );
                })}
              </tbody>
            </StickyTable>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Draft picks owned
          </h3>
          {!picks.length ? (
            <p className="text-muted-foreground text-sm">
              No picks in the current 3-season window.
            </p>
          ) : (
            <StickyTable label="Team draft picks">
              <thead>
                <tr>
                  <StickyTh sticky>Pick</StickyTh>
                  <StickyTh>Original owner</StickyTh>
                  <StickyTh>Rookie salary</StickyTh>
                </tr>
              </thead>
              <tbody>
                {picks.map((pick) => {
                  const salary = draftPickSalaryDisplay({
                    round: pick.round,
                    pickInRound: pick.pick_in_round,
                    scale: ctx.rookieScaleSlots,
                  });
                  const label =
                    pick.pick_in_round != null
                      ? `${pick.season} ${pick.round}.${String(pick.pick_in_round).padStart(2, "0")}`
                      : `${pick.season} R${pick.round}`;
                  return (
                    <tr key={pick.id}>
                      <StickyTd sticky className="font-medium tabular-nums">
                        {label}
                        {pick.original_team_id !== pick.current_team_id ? (
                          <Badge variant="outline" className="ml-2">
                            Traded
                          </Badge>
                        ) : null}
                      </StickyTd>
                      <StickyTd>
                        {pick.original_team?.name ?? "—"}
                      </StickyTd>
                      <StickyTd className="tabular-nums">{salary.label}</StickyTd>
                    </tr>
                  );
                })}
              </tbody>
            </StickyTable>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Dead cap ({ctx.currentSeason})
          </h3>
          {!deadCap.length ? (
            <p className="text-muted-foreground text-sm">
              No dead cap charged this season.
            </p>
          ) : (
            <ul className="border-border divide-border divide-y rounded-xl border">
              {deadCap.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">
                      {entry.player?.full_name ?? "Dead cap"}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {entry.reason ?? "No reason recorded"} ·{" "}
                      {formatLeagueDateTime(
                        entry.created_at,
                        ctx.settings?.league_timezone,
                      )}
                    </p>
                  </div>
                  <Money cents={entry.amount_cents} tone="over" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">
            Team transactions
          </h3>
          {!filteredTxns.length ? (
            <p className="text-muted-foreground text-sm">
              No processed Sleeper transactions for this roster yet.
            </p>
          ) : (
            <ul className="border-border divide-border divide-y rounded-xl border">
              {filteredTxns.slice(0, 15).map((txn) => (
                <li
                  key={txn.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{txn.transaction_type ?? "txn"}</Badge>
                    <span className="text-muted-foreground tabular-nums">
                      {formatLeagueDateTime(
                        txn.occurred_at,
                        ctx.settings?.league_timezone,
                      )}
                    </span>
                  </div>
                  <Link
                    href="/transactions"
                    className="text-primary text-xs underline-offset-2 hover:underline"
                  >
                    Log
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
