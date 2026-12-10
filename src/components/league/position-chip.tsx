import { cn } from "@/lib/utils";
import type { PlayerPosition } from "@/lib/supabase/types";

const positionClass: Record<PlayerPosition, string> = {
  QB: "bg-violet-600/15 text-violet-700 dark:text-violet-300",
  RB: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300",
  WR: "bg-sky-600/15 text-sky-800 dark:text-sky-300",
  TE: "bg-amber-600/15 text-amber-800 dark:text-amber-300",
};

export function PositionChip({
  position,
  className,
}: {
  position: PlayerPosition | string | null | undefined;
  className?: string;
}) {
  if (!position) {
    return (
      <span
        className={cn(
          "inline-flex h-5 min-w-8 items-center justify-center rounded-md bg-muted px-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground",
          className,
        )}
      >
        —
      </span>
    );
  }
  const key = position as PlayerPosition;
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-8 items-center justify-center rounded-md px-1.5 text-[11px] font-semibold tracking-wide",
        positionClass[key] ?? "bg-muted text-muted-foreground",
        className,
      )}
    >
      {position}
    </span>
  );
}
