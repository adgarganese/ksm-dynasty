"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  resolveTradeReviewAction,
  type TradeActionState,
} from "@/app/actions/trades";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatLeagueDateTime } from "@/lib/format";
import type { TradeReview, TradeScenario } from "@/lib/supabase/types";

const initial: TradeActionState = {};

export function TradeReviewQueue({
  items,
  teamNames,
}: {
  items: Array<{
    review: TradeReview;
    scenario: TradeScenario;
    assetCount: number;
  }>;
  teamNames: Map<string, string>;
}) {
  const [state, action, pending] = useActionState(
    resolveTradeReviewAction,
    initial,
  );

  if (!items.length) {
    return (
      <div className="border-border bg-card rounded-xl border p-5">
        <p className="text-muted-foreground text-sm">
          No trades waiting for review.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {state.error || state.success ? (
        <Alert variant={state.error ? "destructive" : "default"}>
          <AlertTitle>{state.error ? "Error" : "Updated"}</AlertTitle>
          <AlertDescription>{state.error ?? state.success}</AlertDescription>
        </Alert>
      ) : null}

      {items.map(({ review, scenario, assetCount }) => {
        const teams = scenario.team_ids
          .map((id) => teamNames.get(id) ?? "Team")
          .join(" · ");
        return (
          <article
            key={review.id}
            className="border-border bg-card space-y-3 rounded-xl border p-4 md:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-medium">
                  {scenario.title?.trim() || "Untitled trade"}
                </h3>
                <p className="text-muted-foreground text-sm">{teams}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {assetCount} asset{assetCount === 1 ? "" : "s"} · submitted{" "}
                  {formatLeagueDateTime(review.created_at)}
                </p>
              </div>
              <Badge variant="secondary">Pending</Badge>
            </div>

            {scenario.notes?.trim() ? (
              <p className="text-sm">{scenario.notes}</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/trades/${scenario.id}`}>Open scenario</Link>
              </Button>
              {scenario.share_token ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/trades/s/${scenario.share_token}`}>
                    Share view
                  </Link>
                </Button>
              ) : null}
            </div>

            <form action={action} className="space-y-2 border-t pt-3">
              <input type="hidden" name="review_id" value={review.id} />
              <div className="space-y-1.5">
                <Label htmlFor={`note-${review.id}`}>Note (optional)</Label>
                <Textarea
                  id={`note-${review.id}`}
                  name="note"
                  rows={2}
                  placeholder="Cap compliance note for the owners"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  name="status"
                  value="approved"
                  disabled={pending}
                >
                  Approve
                </Button>
                <Button
                  type="submit"
                  name="status"
                  value="flagged"
                  variant="destructive"
                  disabled={pending}
                >
                  Flag
                </Button>
              </div>
            </form>
          </article>
        );
      })}
    </div>
  );
}
