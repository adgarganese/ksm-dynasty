import { Money } from "@/components/league/money";
import type { TeamCapSnapshot } from "@/lib/rules";
import { cn } from "@/lib/utils";

export function OutlookChart({
  outlook,
  projectedBySeason,
  salaryCapCents,
}: {
  outlook: TeamCapSnapshot[];
  /** Extra projected rookie salaries keyed by season (not yet on contracts). */
  projectedBySeason?: Record<number, number>;
  salaryCapCents: number;
}) {
  const max = Math.max(
    salaryCapCents,
    ...outlook.map(
      (o) => o.capUsedCents + (projectedBySeason?.[o.season] ?? 0),
    ),
    1,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3 md:gap-4">
        {outlook.map((snap) => {
          const projected = projectedBySeason?.[snap.season] ?? 0;
          const committedPct = (snap.capUsedCents / max) * 100;
          const projectedPct = (projected / max) * 100;
          const space = salaryCapCents - snap.capUsedCents - projected;
          return (
            <div key={snap.season} className="flex flex-1 flex-col gap-2">
              <div className="bg-muted relative flex h-36 items-end overflow-hidden rounded-lg">
                <div
                  className="bg-primary/80 w-full"
                  style={{ height: `${committedPct}%` }}
                  title="Committed"
                />
                {projected > 0 ? (
                  <div
                    className="bg-primary/35 absolute bottom-0 w-full"
                    style={{
                      height: `${committedPct + projectedPct}%`,
                      clipPath: `inset(0 0 ${committedPct}% 0)`,
                    }}
                    title="Projected rookies"
                  />
                ) : null}
                <div
                  className="border-border/80 pointer-events-none absolute inset-x-0 border-t border-dashed"
                  style={{
                    bottom: `${(salaryCapCents / max) * 100}%`,
                  }}
                  title="Salary cap"
                />
              </div>
              <div className="space-y-0.5 text-center">
                <p className="text-sm font-semibold tabular-nums">
                  {snap.season}
                </p>
                <p className="text-muted-foreground text-xs">
                  Used <Money cents={snap.capUsedCents} className="text-xs" />
                </p>
                {projected > 0 ? (
                  <p className="text-muted-foreground text-xs">
                    +Proj{" "}
                    <Money cents={projected} className="text-xs" tone="muted" />
                  </p>
                ) : null}
                <p
                  className={cn(
                    "text-xs font-medium",
                    space < 0 ? "text-cap-over" : "text-cap-space",
                  )}
                >
                  Space <Money cents={space} signed className="text-xs" />
                </p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="bg-primary/80 size-2.5 rounded-sm" /> Committed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="bg-primary/35 size-2.5 rounded-sm" /> Projected
          rookies
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="border-border size-2.5 border-t border-dashed" /> Cap
          line
        </span>
      </div>
    </div>
  );
}
