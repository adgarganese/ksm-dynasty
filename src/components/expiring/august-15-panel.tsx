"use client";

import { useActionState, useEffect, useState } from "react";

import {
  previewAugust15Action,
  runAugust15Action,
  type LeagueYearActionState,
} from "@/app/actions/league-year";
import { Money } from "@/components/league/money";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { August15Preview } from "@/lib/expiring";

const initial: LeagueYearActionState = {};

export function August15Panel({
  initialPreview,
}: {
  initialPreview: August15Preview | null;
}) {
  const [preview, setPreview] = useState(initialPreview);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialPreview);
  const [state, action, pending] = useActionState(runAugust15Action, initial);

  useEffect(() => {
    if (initialPreview) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const result = await previewAugust15Action();
      if (cancelled) return;
      if (result.error) setLoadError(result.error);
      else setPreview(result.augustPreview ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialPreview]);

  if (loading) {
    return (
      <p className="text-muted-foreground text-sm">Building August 15 preview…</p>
    );
  }

  if (loadError || !preview) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Cannot preview</AlertTitle>
        <AlertDescription>{loadError ?? "No preview available."}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-5">
      {state.error || state.success ? (
        <Alert variant={state.error ? "destructive" : "default"}>
          <AlertTitle>{state.error ? "Error" : "Done"}</AlertTitle>
          <AlertDescription>{state.error ?? state.success}</AlertDescription>
        </Alert>
      ) : null}

      {preview.warnings.map((w) => (
        <Alert key={w}>
          <AlertTitle>Heads up</AlertTitle>
          <AlertDescription>{w}</AlertDescription>
        </Alert>
      ))}

      <section className="border-border from-primary/10 via-background to-background rounded-xl border bg-gradient-to-br p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            Deadline {preview.deadlineMonth}/{preview.deadlineDay}
          </Badge>
          <Badge>Season {preview.upcomingSeason}</Badge>
        </div>
        <p className="mt-2 text-sm">
          Preview if processing ran now:{" "}
          <span className="font-medium tabular-nums">{preview.totalResign}</span>{" "}
          re-sign
          {preview.totalResign === 1 ? "" : "s"},{" "}
          <span className="font-medium tabular-nums">{preview.totalRelease}</span>{" "}
          release
          {preview.totalRelease === 1 ? "" : "s"}.
        </p>
      </section>

      {!preview.teams.length ? (
        <p className="text-muted-foreground text-sm">
          Nothing to process. Start a new league year first so contracts become
          pending.
        </p>
      ) : (
        <div className="space-y-4">
          {preview.teams.map((team) => (
            <article
              key={team.teamId}
              className="border-border bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">{team.teamName}</h3>
                <p className="text-muted-foreground text-xs">
                  Cap room{" "}
                  <Money cents={team.availableCapCents} className="text-xs" /> ·{" "}
                  {team.resignCount} re-sign / {team.releaseCount} release
                </p>
              </div>
              <ul className="divide-border border-border divide-y rounded-lg border text-sm">
                {team.results.map((r) => (
                  <li
                    key={r.contractId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                  >
                    <span>{r.playerName}</span>
                    <span className="flex items-center gap-2">
                      <Badge
                        variant={
                          r.action === "resign" ? "secondary" : "outline"
                        }
                      >
                        {r.action}
                      </Badge>
                      {r.salaryCents != null ? (
                        <Money cents={r.salaryCents} className="text-xs" />
                      ) : null}
                    </span>
                    <p className="text-muted-foreground w-full text-xs">
                      {r.reason}
                    </p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      <form action={action} className="border-border space-y-3 rounded-xl border p-4">
        <p className="text-sm font-medium">Run processing now</p>
        <p className="text-muted-foreground text-sm">
          Writes re-signs and releases, notifies owners to drop released players
          in Sleeper, and writes the audit log. Email delivery is Phase 9.
        </p>
        <div className="space-y-2">
          <Label htmlFor="confirm_text">Type RUN to confirm</Label>
          <Input
            id="confirm_text"
            name="confirm_text"
            placeholder="RUN"
            autoComplete="off"
            required
          />
        </div>
        <Button type="submit" disabled={pending || !preview.teams.length}>
          {pending ? "Running…" : "Run August 15 processing"}
        </Button>
      </form>
    </div>
  );
}
