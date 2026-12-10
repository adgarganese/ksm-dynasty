"use client";

import { useActionState, useEffect, useState } from "react";

import {
  confirmNewLeagueYearAction,
  previewNewLeagueYearAction,
  type LeagueYearActionState,
} from "@/app/actions/league-year";
import { Money } from "@/components/league/money";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { NewLeagueYearPreview } from "@/lib/expiring";

const initial: LeagueYearActionState = {};

export function NewLeagueYearWizard({
  initialPreview,
}: {
  initialPreview: NewLeagueYearPreview | null;
  initialError?: string | null;
}) {
  const [preview, setPreview] = useState(initialPreview);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initialPreview);
  const [state, action, pending] = useActionState(
    confirmNewLeagueYearAction,
    initial,
  );

  useEffect(() => {
    if (initialPreview) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const result = await previewNewLeagueYearAction();
      if (cancelled) return;
      if (result.error) setLoadError(result.error);
      else setPreview(result.preview ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialPreview]);

  if (loading) {
    return (
      <p className="text-muted-foreground text-sm">Loading year preview…</p>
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

  const defaultLeagueId =
    preview.suggestedSleeperLeagueId ?? preview.oldSleeperLeagueId ?? "";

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

      <section className="border-border bg-card space-y-3 rounded-xl border p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Ended season {preview.endedSeason}</Badge>
          <Badge>Upcoming {preview.upcomingSeason}</Badge>
          <Badge variant="outline">{preview.currentPhase}</Badge>
        </div>
        <ul className="text-muted-foreground list-inside list-disc text-sm">
          <li>
            Mark{" "}
            <span className="text-foreground font-medium tabular-nums">
              {preview.expiringContractCount}
            </span>{" "}
            contracts as pending expiring
          </li>
          <li>
            Clear{" "}
            <span className="text-foreground font-medium tabular-nums">
              {preview.deadCapRowsToClear}
            </span>{" "}
            dead-cap rows (
            <Money cents={preview.deadCapCentsToClear} className="text-sm" />)
          </li>
          <li>
            Ensure draft picks for{" "}
            {preview.draftPickSeasonsToEnsure.join(", ")} (
            <span className="tabular-nums">{preview.draftPicksMissing}</span>{" "}
            missing)
          </li>
          <li>Create owner re-sign decisions (default: re-sign)</li>
        </ul>

        {preview.expiringByTeam.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[16rem] text-left text-sm">
              <thead>
                <tr className="text-muted-foreground text-xs uppercase">
                  <th className="py-1 pr-3">Team</th>
                  <th className="py-1">Expiring</th>
                </tr>
              </thead>
              <tbody>
                {preview.expiringByTeam.map((row) => (
                  <tr key={row.teamId} className="border-border border-t">
                    <td className="py-1.5 pr-3">{row.teamName}</td>
                    <td className="py-1.5 tabular-nums">{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No contracts expire after {preview.endedSeason}.
          </p>
        )}
      </section>

      <section className="border-border bg-card space-y-3 rounded-xl border p-4 md:p-5">
        <h2 className="text-sm font-semibold">Sleeper league ID</h2>
        <p className="text-muted-foreground text-sm">
          Dynasty leagues get a new ID each season. Old ID:{" "}
          <span className="text-foreground font-mono text-xs">
            {preview.oldSleeperLeagueId ?? "none"}
          </span>
          . {preview.sleeperLookupNote}
        </p>
        {preview.sleeperCandidates.length > 0 ? (
          <ul className="text-muted-foreground list-inside list-disc text-sm">
            {preview.sleeperCandidates.map((c) => (
              <li key={c.leagueId}>
                {c.name} ({c.season}) —{" "}
                <span className="font-mono text-xs">{c.leagueId}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <form action={action} className="space-y-4">
          <input
            type="hidden"
            name="confirm_ended_season"
            value={preview.endedSeason}
          />
          <div className="space-y-2">
            <Label htmlFor="sleeper_league_id">New Sleeper league ID</Label>
            <Input
              id="sleeper_league_id"
              name="sleeper_league_id"
              defaultValue={defaultLeagueId}
              placeholder="Leave blank for local seed / no Sleeper"
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm_text">Type START to confirm</Label>
            <Input
              id="confirm_text"
              name="confirm_text"
              placeholder="START"
              autoComplete="off"
              required
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Starting…" : "Start new league year"}
          </Button>
        </form>
      </section>
    </div>
  );
}
