"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

import {
  updateExpiringChoiceAction,
  updateExpiringPrioritiesAction,
  type ExpiringActionState,
} from "@/app/actions/expiring";
import { Money } from "@/components/league/money";
import { PositionChip } from "@/components/league/position-chip";
import { CapStatusBadge } from "@/components/league/cap-status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ExpiringTeamGroup } from "@/lib/expiring/load";
import type { ExpiringChoice, PlayerPosition } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const initial: ExpiringActionState = {};

function ChoiceButtons({
  contractId,
  season,
  choice,
  disabled,
}: {
  contractId: string;
  season: number;
  choice: ExpiringChoice;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(
    updateExpiringChoiceAction,
    initial,
  );

  return (
    <div className="space-y-1">
      <form action={action} className="flex flex-wrap gap-1.5">
        <input type="hidden" name="contract_id" value={contractId} />
        <input type="hidden" name="season" value={season} />
        <Button
          type="submit"
          name="choice"
          value="resign"
          size="sm"
          variant={choice === "resign" ? "default" : "outline"}
          disabled={disabled || pending}
        >
          Re-sign
        </Button>
        <Button
          type="submit"
          name="choice"
          value="release"
          size="sm"
          variant={choice === "release" ? "destructive" : "outline"}
          disabled={disabled || pending}
        >
          Release
        </Button>
      </form>
      {state.error ? (
        <p className="text-destructive text-xs">{state.error}</p>
      ) : null}
      {state.success ? (
        <p className="text-muted-foreground text-xs">{state.success}</p>
      ) : null}
    </div>
  );
}

export function ExpiringTeamPanel({
  group,
  upcomingSeason,
}: {
  group: ExpiringTeamGroup;
  upcomingSeason: number;
}) {
  const [order, setOrder] = useState(group.players.map((p) => p.contract.id));
  const [dragId, setDragId] = useState<string | null>(null);
  const [prioState, prioAction, prioPending] = useActionState(
    updateExpiringPrioritiesAction,
    initial,
  );
  const [isPending, startTransition] = useTransition();

  const byId = useMemo(() => {
    const map = new Map(group.players.map((p) => [p.contract.id, p]));
    return map;
  }, [group.players]);

  const orderedPlayers = order
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  function move(index: number, delta: number) {
    const next = [...order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const tmp = next[index]!;
    next[index] = next[target]!;
    next[target] = tmp;
    setOrder(next);
  }

  function onDrop(targetId: string) {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      return;
    }
    const next = [...order];
    const from = next.indexOf(dragId);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) {
      setDragId(null);
      return;
    }
    next.splice(from, 1);
    next.splice(to, 0, dragId);
    setOrder(next);
    setDragId(null);
  }

  return (
    <article className="border-border bg-card space-y-4 rounded-xl border p-4 md:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            {group.team.name}
          </h2>
          <p className="text-muted-foreground text-sm">
            {group.players.length} expiring · projected {upcomingSeason} cap
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CapStatusBadge
            overCap={group.projection.overCap}
            capSpaceCents={group.projection.projectedSpaceCents}
          />
          <span className="text-sm">
            Space{" "}
            <Money
              cents={group.projection.projectedSpaceCents}
              signed
              className="font-medium"
            />
          </span>
        </div>
      </header>

      <div className="text-muted-foreground grid gap-1 text-xs sm:grid-cols-3">
        <p>
          Kept roster:{" "}
          <Money cents={group.projection.baseSalaryCents} className="text-xs" />
        </p>
        <p>
          Re-sign AAV:{" "}
          <Money
            cents={group.projection.resignSalaryCents}
            className="text-xs"
          />
        </p>
        <p>
          Aug 15 room:{" "}
          <Money cents={group.availableCapCents} className="text-xs" />
        </p>
      </div>

      <ul className="divide-border border-border divide-y rounded-lg border">
        {orderedPlayers.map((row, index) => {
          const preview = group.augustPreview.find(
            (r) => r.contractId === row.contract.id,
          );
          return (
            <li
              key={row.contract.id}
              className={cn(
                "flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between",
                dragId === row.contract.id && "bg-muted/40",
              )}
              draggable={group.canEdit}
              onDragStart={() => setDragId(row.contract.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDrop(row.contract.id)}
            >
              <div className="flex min-w-0 items-start gap-2">
                {group.canEdit ? (
                  <span className="text-muted-foreground mt-1 inline-flex flex-col items-center gap-0.5">
                    <GripVertical className="size-4" aria-hidden />
                    <span className="tabular-nums text-[10px]">{index + 1}</span>
                  </span>
                ) : (
                  <span className="text-muted-foreground mt-1 w-5 text-center text-xs tabular-nums">
                    {index + 1}
                  </span>
                )}
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {row.player?.full_name ?? row.contract.player_id}
                    </span>
                    {row.player?.position ? (
                      <PositionChip
                        position={row.player.position as PlayerPosition}
                      />
                    ) : null}
                    {row.aavPending ? (
                      <Badge variant="outline">AAV pending</Badge>
                    ) : (
                      <Badge variant="secondary">
                        AAV{" "}
                        <Money
                          cents={row.effectiveResignSalaryCents}
                          className="text-[0.7rem]"
                        />
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Old deal ended after {row.contract.last_season} · was{" "}
                    <Money
                      cents={row.contract.salary_cents}
                      className="text-xs"
                    />
                    {preview ? (
                      <>
                        {" "}
                        · if unchanged Aug 15 →{" "}
                        <span className="text-foreground font-medium">
                          {preview.action}
                        </span>
                      </>
                    ) : null}
                  </p>
                  {row.choice === "release" ? (
                    <p className="text-amber-700 dark:text-amber-400 text-xs">
                      Offseason release — also drop this player in Sleeper.
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {group.canEdit ? (
                  <>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="outline"
                        aria-label="Move up in priority"
                        disabled={index === 0 || isPending}
                        onClick={() =>
                          startTransition(() => move(index, -1))
                        }
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="outline"
                        aria-label="Move down in priority"
                        disabled={
                          index === orderedPlayers.length - 1 || isPending
                        }
                        onClick={() =>
                          startTransition(() => move(index, 1))
                        }
                      >
                        <ArrowDown />
                      </Button>
                    </div>
                    <ChoiceButtons
                      contractId={row.contract.id}
                      season={upcomingSeason}
                      choice={row.choice}
                      disabled={false}
                    />
                  </>
                ) : (
                  <Badge variant="outline">{row.choice}</Badge>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {group.canEdit ? (
        <form action={prioAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="season" value={upcomingSeason} />
          <input type="hidden" name="team_id" value={group.team.id} />
          <input
            type="hidden"
            name="ordered_contract_ids"
            value={JSON.stringify(order)}
          />
          <Button type="submit" size="sm" disabled={prioPending}>
            {prioPending ? "Saving order…" : "Save priority order"}
          </Button>
          {prioState.error ? (
            <span className="text-destructive text-xs">{prioState.error}</span>
          ) : null}
          {prioState.success ? (
            <span className="text-muted-foreground text-xs">
              {prioState.success}
            </span>
          ) : null}
        </form>
      ) : null}

      {group.projection.overCap ? (
        <Alert variant="destructive">
          <AlertTitle>Projected over cap</AlertTitle>
          <AlertDescription>
            After current choices this team projects over the $350 cap for{" "}
            {upcomingSeason}. Release players or lower priority so August 15 can
            fit what remains.
          </AlertDescription>
        </Alert>
      ) : null}
    </article>
  );
}
