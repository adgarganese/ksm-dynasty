import { AlertTriangle, CheckCircle2, CircleAlert } from "lucide-react";

import { Money } from "@/components/league/money";
import { Badge } from "@/components/ui/badge";
import type { CapSettings, TradeCapProjection } from "@/lib/rules";
import { tradeTeamOutcome } from "@/lib/rules";
import { cn } from "@/lib/utils";

type TeamMeta = { id: string; name: string };

export function TradeProjectionPanel({
  projections,
  teams,
  currentSeason,
  settings,
}: {
  projections: TradeCapProjection[];
  teams: TeamMeta[];
  currentSeason: number;
  settings: CapSettings;
}) {
  const nameById = new Map(teams.map((t) => [t.id, t.name]));

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-semibold tracking-tight">
          Before → after
        </h2>
        <p className="text-muted-foreground text-xs md:text-sm">
          Cap used / space for {currentSeason}–{currentSeason + 2}, plus roster
          counts. Site does not execute the trade in Sleeper.
        </p>
      </div>
      <div className="space-y-3">
        {projections.map((proj) => {
          const before = proj.before[0]!;
          const after = proj.after[0]!;
          const outcome = tradeTeamOutcome(before, after);
          return (
            <article
              key={proj.teamId}
              className="border-border bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">
                  {nameById.get(proj.teamId) ?? "Team"}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      outcome.okBefore
                        ? "border-transparent bg-cap-space/15 text-cap-space"
                        : "border-transparent bg-cap-over/15 text-cap-over",
                    )}
                  >
                    Before: {outcome.okBefore ? "OK" : "Issues"}
                  </Badge>
                  {outcome.okAfter ? (
                    <Badge className="border-transparent bg-cap-space/15 text-cap-space">
                      <CheckCircle2 aria-hidden data-icon="inline-start" />
                      Under cap after
                    </Badge>
                  ) : (
                    <Badge className="border-transparent bg-cap-over/15 text-cap-over">
                      <CircleAlert aria-hidden data-icon="inline-start" />
                      Needs attention
                    </Badge>
                  )}
                </div>
              </div>

              {!outcome.okAfter ? (
                <ul className="text-cap-over space-y-1 text-xs">
                  {outcome.overCapAfter ? (
                    <li className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      Over cap after trade (would need cuts)
                    </li>
                  ) : null}
                  {outcome.overRosterAfter ? (
                    <li className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      Over {settings.maxActiveRoster} active roster spots
                    </li>
                  ) : null}
                  {outcome.overIrAfter ? (
                    <li className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                      Over {settings.maxIr} IR spots
                    </li>
                  ) : null}
                </ul>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <thead>
                    <tr className="text-muted-foreground border-b text-xs">
                      <th className="py-2 pr-3 font-medium">Season</th>
                      <th className="py-2 pr-3 font-medium">Used before</th>
                      <th className="py-2 pr-3 font-medium">Used after</th>
                      <th className="py-2 pr-3 font-medium">Space after</th>
                      <th className="py-2 font-medium">Roster after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {proj.after.map((snap, idx) => {
                      const prev = proj.before[idx]!;
                      return (
                        <tr key={snap.season} className="border-b last:border-0">
                          <td className="py-2 pr-3 tabular-nums">
                            {snap.season}
                          </td>
                          <td className="py-2 pr-3">
                            <Money cents={prev.capUsedCents} />
                          </td>
                          <td className="py-2 pr-3">
                            <Money
                              cents={snap.capUsedCents}
                              tone={snap.overCap ? "over" : "default"}
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <Money
                              cents={snap.capSpaceCents}
                              signed
                              tone={
                                snap.overCap
                                  ? "over"
                                  : snap.capSpaceCents < 1500
                                    ? "near"
                                    : "space"
                              }
                            />
                          </td>
                          <td className="text-muted-foreground py-2 text-xs tabular-nums">
                            {idx === 0
                              ? `${snap.activeCount}/${settings.maxActiveRoster} · IR ${snap.irCount}/${settings.maxIr}`
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
