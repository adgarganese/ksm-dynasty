"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import {
  refreshPlayersNowAction,
  syncNowAction,
  type SyncActionState,
} from "@/app/actions/sync";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

function summarizeCounts(counts: Record<string, unknown> | undefined) {
  if (!counts) return null;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(counts)) {
    if (typeof value === "number") parts.push(`${key}: ${value}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

export function SyncPanel() {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<SyncActionState | null>(null);
  const [mode, setMode] = useState<"league" | "players" | null>(null);

  function run(kind: "league" | "players") {
    setMode(kind);
    startTransition(async () => {
      const next =
        kind === "league"
          ? await syncNowAction()
          : await refreshPlayersNowAction();
      setState(next);
      setMode(null);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={pending}
          onClick={() => run("league")}
        >
          {pending && mode === "league" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          Sync now
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => run("players")}
        >
          {pending && mode === "players" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : null}
          Refresh player DB
        </Button>
      </div>

      {state?.error ? (
        <Alert variant="destructive">
          <AlertTitle>Sync failed</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      {state?.result && !state.error ? (
        <Alert>
          <AlertTitle>Sync finished</AlertTitle>
          <AlertDescription>
            Status: {state.result.status}.{" "}
            {summarizeCounts(
              state.result.counts as Record<string, unknown> | undefined,
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      <p className="text-muted-foreground text-sm leading-relaxed">
        Sync pulls Sleeper league users, rosters, transactions, traded picks,
        and drafts. Until you import contracts and set a{" "}
        <span className="text-foreground font-medium">baseline timestamp</span>{" "}
        under <span className="text-foreground font-medium">Import contracts</span>
        , transactions are recorded but do not create salaries — so the
        spreadsheet import stays the source of truth for existing deals.
      </p>
    </div>
  );
}
