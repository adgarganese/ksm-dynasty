import { Money } from "@/components/league/money";
import { capStatusKind } from "@/lib/league/cap-status";
import { cn } from "@/lib/utils";

export function CapBar({
  usedCents,
  capCents,
  className,
}: {
  usedCents: number;
  capCents: number;
  className?: string;
}) {
  const space = capCents - usedCents;
  const kind = capStatusKind({
    overCap: usedCents > capCents,
    capSpaceCents: space,
  });
  const pct = Math.min(100, Math.max(0, (usedCents / Math.max(capCents, 1)) * 100));
  const fill =
    kind === "over"
      ? "bg-cap-over"
      : kind === "near"
        ? "bg-cap-near"
        : "bg-cap-space";

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">
          Used{" "}
          <Money cents={usedCents} />
          <span className="text-muted-foreground"> / </span>
          <Money cents={capCents} tone="muted" />
        </span>
        <span>
          Space{" "}
          <Money
            cents={space}
            signed
            tone={
              kind === "over" ? "over" : kind === "near" ? "near" : "space"
            }
          />
        </span>
      </div>
      <div
        className="bg-muted h-2.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Cap used"
      >
        <div
          className={cn("h-full rounded-full transition-[width]", fill)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
