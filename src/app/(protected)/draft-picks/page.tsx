export const instant = false;

import Link from "next/link";

import { Money } from "@/components/league/money";
import {
  StickyTable,
  StickyTd,
  StickyTh,
} from "@/components/league/sticky-table";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { loadDraftPicks, loadLeagueContext } from "@/lib/league/load";
import { draftPickSalaryDisplay } from "@/lib/league/rookie-pick";

export const metadata = {
  title: "Draft picks",
};

export default async function DraftPicksPage() {
  const profile = await getCurrentProfile();
  const ctx = await loadLeagueContext();
  const windowSeasons = [
    ctx.currentSeason,
    ctx.currentSeason + 1,
    ctx.currentSeason + 2,
  ];
  // Seed uses upcoming seasons; include current window + typical future drafts
  const seasons = [
    ...new Set([
      ...windowSeasons,
      ctx.currentSeason + 1,
      ctx.currentSeason + 2,
      ctx.currentSeason + 3,
    ]),
  ].sort();

  const picks = await loadDraftPicks(seasons);
  const scaleUnset = ctx.rookieScaleSlots.some((s) => s.salaryCents == null);

  const byTeamSeason = new Map<string, typeof picks>();
  for (const team of ctx.teams) {
    for (const season of seasons) {
      byTeamSeason.set(
        `${team.id}:${season}`,
        picks.filter(
          (p) => p.current_team_id === team.id && p.season === season,
        ),
      );
    }
  }

  return (
    <>
      <AppHeader
        title="Draft picks"
        description="3-season pick grid and rookie scale"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 md:p-6">
        <div className="flex flex-wrap justify-end gap-2">
          {isCommissionerRole(profile?.role) ? (
            <Button asChild size="sm">
              <Link href="/commissioner/rookie-scale">Edit rookie scale</Link>
            </Button>
          ) : null}
          <Button asChild variant="outline" size="sm">
            <Link href="/teams">Teams</Link>
          </Button>
        </div>

        {scaleUnset ? (
          <p className="text-cap-near text-sm font-medium">
            Rookie scale not fully set — pick salaries show as ranges or “Scale
            not set” until the commissioner fills values.
          </p>
        ) : null}

        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-tight">
            Picks by team
          </h2>
          <StickyTable label="Draft picks by team">
            <thead>
              <tr>
                <StickyTh sticky>Team</StickyTh>
                {seasons.map((season) => (
                  <StickyTh key={season}>{season}</StickyTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {ctx.teams.map((team) => (
                <tr key={team.id} className="hover:bg-muted/40 align-top">
                  <StickyTd sticky>
                    <Link
                      href={`/teams/${team.id}`}
                      className="hover:text-primary font-medium underline-offset-2 hover:underline"
                    >
                      {team.name}
                    </Link>
                  </StickyTd>
                  {seasons.map((season) => {
                    const owned =
                      byTeamSeason.get(`${team.id}:${season}`) ?? [];
                    return (
                      <StickyTd key={season}>
                        {!owned.length ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <ul className="space-y-1">
                            {owned
                              .sort((a, b) => a.round - b.round)
                              .map((pick) => {
                                const salary = draftPickSalaryDisplay({
                                  round: pick.round,
                                  pickInRound: pick.pick_in_round,
                                  scale: ctx.rookieScaleSlots,
                                });
                                const traded =
                                  pick.original_team_id !==
                                  pick.current_team_id;
                                const label =
                                  pick.pick_in_round != null
                                    ? `${pick.round}.${String(pick.pick_in_round).padStart(2, "0")}`
                                    : `R${pick.round}`;
                                return (
                                  <li
                                    key={pick.id}
                                    className="text-xs leading-snug"
                                  >
                                    <span className="font-medium tabular-nums">
                                      {label}
                                    </span>
                                    {traded ? (
                                      <Badge
                                        variant="outline"
                                        className="ml-1 h-4 px-1 text-[10px]"
                                      >
                                        from {pick.original_team?.name ?? "?"}
                                      </Badge>
                                    ) : null}
                                    <span className="text-muted-foreground block tabular-nums">
                                      {salary.label}
                                    </span>
                                  </li>
                                );
                              })}
                          </ul>
                        )}
                      </StickyTd>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </StickyTable>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-tight">
            Rookie scale
            {!isCommissionerRole(profile?.role) ? (
              <span className="text-muted-foreground font-normal">
                {" "}
                (read-only)
              </span>
            ) : null}
          </h2>
          <StickyTable label="Rookie scale">
            <thead>
              <tr>
                <StickyTh sticky>Slot</StickyTh>
                <StickyTh>Salary</StickyTh>
              </tr>
            </thead>
            <tbody>
              {ctx.rookieScaleSlots.map((slot) => {
                const label =
                  slot.pickInRound != null
                    ? `${slot.round}.${String(slot.pickInRound).padStart(2, "0")}`
                    : `Round ${slot.round} (all)`;
                return (
                  <tr key={`${slot.round}-${slot.pickInRound ?? "flat"}`}>
                    <StickyTd sticky className="font-medium tabular-nums">
                      {label}
                    </StickyTd>
                    <StickyTd>
                      {slot.salaryCents != null ? (
                        <Money cents={slot.salaryCents} />
                      ) : (
                        <span className="text-cap-near text-sm">Not set</span>
                      )}
                    </StickyTd>
                  </tr>
                );
              })}
            </tbody>
          </StickyTable>
        </section>
      </main>
    </>
  );
}
