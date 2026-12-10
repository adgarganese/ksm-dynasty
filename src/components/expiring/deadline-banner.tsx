import { Clock3 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatLeagueDate } from "@/lib/format";

export function DeadlineBanner({
  daysRemaining,
  deadlineIso,
  timeZone,
  month,
  day,
}: {
  daysRemaining: number;
  deadlineIso: string;
  timeZone: string;
  month: number;
  day: number;
}) {
  const label = `${month}/${day}`;
  return (
    <section className="border-border from-primary/10 via-background to-background rounded-xl border bg-gradient-to-br p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Clock3 className="text-primary size-4" aria-hidden />
        <Badge variant="secondary">Decision deadline {label}</Badge>
        <span className="text-sm font-medium tabular-nums">
          {daysRemaining} day{daysRemaining === 1 ? "" : "s"} remaining
        </span>
      </div>
      <p className="text-muted-foreground mt-2 text-sm">
        Re-sign or release pending players by{" "}
        {formatLeagueDate(deadlineIso, timeZone)} ({timeZone}). Still-pending
        players are auto-processed that day.
      </p>
    </section>
  );
}
