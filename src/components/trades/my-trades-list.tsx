import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatLeagueDateTime } from "@/lib/format";
import type { TradeReviewStatus, TradeScenario } from "@/lib/supabase/types";

const statusLabel: Record<TradeReviewStatus, string> = {
  pending: "Pending review",
  approved: "Approved",
  flagged: "Flagged",
};

export function MyTradesList({
  scenarios,
  teamNames,
}: {
  scenarios: Array<
    TradeScenario & { latest_review_status: TradeReviewStatus | null }
  >;
  teamNames: Map<string, string>;
}) {
  if (!scenarios.length) {
    return (
      <div className="border-border bg-card rounded-xl border p-5">
        <p className="text-muted-foreground text-sm">
          No saved trades yet. Build a 2–3 team scenario, then save a share
          link.
        </p>
        <Button asChild className="mt-3">
          <Link href="/trades/new">New trade</Link>
        </Button>
      </div>
    );
  }

  return (
    <ul className="space-y-2">
      {scenarios.map((s) => {
        const teams = s.team_ids
          .map((id) => teamNames.get(id) ?? "Team")
          .join(" · ");
        return (
          <li key={s.id}>
            <Link
              href={`/trades/${s.id}`}
              className="border-border bg-card hover:bg-muted/40 flex flex-col gap-1 rounded-xl border px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {s.title?.trim() || "Untitled trade"}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {teams}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {s.latest_review_status ? (
                  <Badge variant="secondary">
                    {statusLabel[s.latest_review_status]}
                  </Badge>
                ) : (
                  <Badge variant="outline">Draft</Badge>
                )}
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatLeagueDateTime(s.updated_at)}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
