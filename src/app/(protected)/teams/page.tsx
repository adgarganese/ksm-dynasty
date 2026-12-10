export const instant = false;

import Link from "next/link";

import { CapBar } from "@/components/league/cap-bar";
import { CapStatusBadge } from "@/components/league/cap-status-badge";
import { Money } from "@/components/league/money";
import { TeamAvatar } from "@/components/league/team-avatar";
import { AppHeader } from "@/components/layout/app-header";
import { buildTeamCapRows, loadLeagueContext } from "@/lib/league/load";

export const metadata = {
  title: "Teams",
};

export default async function TeamsPage() {
  const ctx = await loadLeagueContext();
  const rows = buildTeamCapRows(ctx).sort(
    (a, b) => b.snapshot.capSpaceCents - a.snapshot.capSpaceCents,
  );

  return (
    <>
      <AppHeader
        title="Teams"
        description="Rosters, contracts, and 3-year outlook"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:p-6">
        {!rows.length ? (
          <p className="text-muted-foreground text-sm">
            No teams found. Seed local data or sync from Sleeper.
          </p>
        ) : (
          <ul className="divide-border border-border divide-y rounded-xl border">
            {rows.map(({ team, snapshot }) => (
              <li key={team.id}>
                <Link
                  href={`/teams/${team.id}`}
                  className="hover:bg-muted/40 flex flex-col gap-3 p-4 transition-colors md:flex-row md:items-center md:gap-6"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <TeamAvatar name={team.name} avatar={team.avatar} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{team.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {snapshot.activeCount} active · {snapshot.irCount} IR ·
                        Dead <Money cents={snapshot.deadCapCents} className="text-xs" />
                      </p>
                    </div>
                  </div>
                  <div className="w-full md:max-w-xs md:flex-1">
                    <CapBar
                      usedCents={snapshot.capUsedCents}
                      capCents={ctx.capSettings.salaryCapCents}
                    />
                  </div>
                  <CapStatusBadge
                    overCap={snapshot.overCap}
                    capSpaceCents={snapshot.capSpaceCents}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
