"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState, useEffect } from "react";
import { Plus, Trash2, ArrowRight } from "lucide-react";

import {
  deleteTradeScenarioAction,
  saveTradeScenarioAction,
  submitTradeForReviewAction,
  type TradeActionState,
} from "@/app/actions/trades";
import { PositionChip } from "@/components/league/position-chip";
import { Money } from "@/components/league/money";
import { TeamAvatar } from "@/components/league/team-avatar";
import { TradeProjectionPanel } from "@/components/trades/trade-projection";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDollarsFromCents } from "@/lib/format";
import { projectTradeCaps } from "@/lib/rules";
import {
  TRADE_UI_MAX_TEAMS,
  TRADE_UI_MIN_TEAMS,
} from "@/lib/trades/constants";
import type {
  PlannerAsset,
  TradePlannerProps,
} from "@/lib/trades/planner-types";
import type { PlayerPosition } from "@/lib/supabase/types";
import { cn } from "@/lib/utils";

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

const initial: TradeActionState = {};

function newAssetKey() {
  return `asset-${Math.random().toString(36).slice(2, 10)}`;
}

export function TradePlanner(props: TradePlannerProps) {
  const router = useRouter();
  const seed = props.scenario;
  const canEdit = seed?.canEdit ?? true;

  const [title, setTitle] = useState(seed?.title ?? "");
  const [notes, setNotes] = useState(seed?.notes ?? "");
  const [teamIds, setTeamIds] = useState<string[]>(() => {
    if (seed?.teamIds?.length) return seed.teamIds.slice(0, TRADE_UI_MAX_TEAMS);
    if (props.viewerTeamId) {
      const other = props.teams.find((t) => t.id !== props.viewerTeamId);
      return other
        ? [props.viewerTeamId, other.id]
        : props.teams.slice(0, 2).map((t) => t.id);
    }
    return props.teams.slice(0, 2).map((t) => t.id);
  });
  const [assets, setAssets] = useState<PlannerAsset[]>(seed?.assets ?? []);
  const [copied, setCopied] = useState(false);

  const [saveState, saveAction, savePending] = useActionState(
    saveTradeScenarioAction,
    initial,
  );
  const [submitState, submitAction, submitPending] = useActionState(
    submitTradeForReviewAction,
    initial,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteTradeScenarioAction,
    initial,
  );

  const scenarioId =
    saveState.scenarioId ?? submitState.scenarioId ?? seed?.id ?? "";
  const shareToken =
    saveState.shareToken ?? submitState.shareToken ?? seed?.shareToken ?? "";

  useEffect(() => {
    if (!seed?.id && saveState.scenarioId) {
      router.replace(`/trades/${saveState.scenarioId}`);
    }
  }, [saveState.scenarioId, seed?.id, router]);

  const selectedTeams = useMemo(
    () =>
      teamIds
        .map((id) => props.teams.find((t) => t.id === id))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [teamIds, props.teams],
  );

  const projections = useMemo(() => {
    if (teamIds.length < TRADE_UI_MIN_TEAMS) return [];
    const moves = assets
      .filter((a) => a.contractId && a.fromTeamId && a.toTeamId)
      .map((a) => ({
        contractId: a.contractId!,
        fromTeamId: a.fromTeamId,
        toTeamId: a.toTeamId,
      }));
    try {
      return projectTradeCaps({
        teamIds,
        contracts: props.contractInputs,
        deadCap: props.deadCapEntries,
        moves,
        currentSeason: props.currentSeason,
        settings: props.capSettings,
      });
    } catch {
      return [];
    }
  }, [
    assets,
    teamIds,
    props.contractInputs,
    props.deadCapEntries,
    props.currentSeason,
    props.capSettings,
  ]);

  const usedContractIds = new Set(
    assets.map((a) => a.contractId).filter(Boolean),
  );
  const usedPickIds = new Set(assets.map((a) => a.draftPickId).filter(Boolean));

  function onTeamIdsChange(next: string[]) {
    setTeamIds(next);
    const set = new Set(next);
    setAssets((prev) =>
      prev.filter((a) => set.has(a.fromTeamId) && set.has(a.toTeamId)),
    );
  }

  function addTeamSlot() {
    if (teamIds.length >= TRADE_UI_MAX_TEAMS) return;
    const available = props.teams.find((t) => !teamIds.includes(t.id));
    if (!available) return;
    onTeamIdsChange([...teamIds, available.id]);
  }

  function removeTeamSlot(index: number) {
    if (teamIds.length <= TRADE_UI_MIN_TEAMS) return;
    onTeamIdsChange(teamIds.filter((_, i) => i !== index));
  }

  function togglePlayer(fromTeamId: string, contractId: string) {
    if (!canEdit) return;
    setAssets((prev) => {
      const existing = prev.find((a) => a.contractId === contractId);
      if (existing) return prev.filter((a) => a.key !== existing.key);
      const receivers = teamIds.filter((id) => id !== fromTeamId);
      const toTeamId = receivers[0];
      if (!toTeamId) return prev;
      return [
        ...prev,
        {
          key: newAssetKey(),
          fromTeamId,
          toTeamId,
          contractId,
        },
      ];
    });
  }

  function togglePick(fromTeamId: string, draftPickId: string) {
    if (!canEdit) return;
    setAssets((prev) => {
      const existing = prev.find((a) => a.draftPickId === draftPickId);
      if (existing) return prev.filter((a) => a.key !== existing.key);
      const receivers = teamIds.filter((id) => id !== fromTeamId);
      const toTeamId = receivers[0];
      if (!toTeamId) return prev;
      return [
        ...prev,
        {
          key: newAssetKey(),
          fromTeamId,
          toTeamId,
          draftPickId,
        },
      ];
    });
  }

  const outgoingSalaryByTeam = useMemo(() => {
    const totals = new Map<string, { cents: number; players: number }>();
    for (const id of teamIds) {
      totals.set(id, { cents: 0, players: 0 });
    }
    for (const asset of assets) {
      if (!asset.contractId) continue;
      const contract = props.contracts.find((c) => c.id === asset.contractId);
      if (!contract) continue;
      const entry = totals.get(asset.fromTeamId) ?? { cents: 0, players: 0 };
      entry.cents += contract.salaryCents;
      entry.players += 1;
      totals.set(asset.fromTeamId, entry);
    }
    return totals;
  }, [assets, teamIds, props.contracts]);

  function updateAsset(key: string, patch: Partial<PlannerAsset>) {
    setAssets((prev) =>
      prev.map((a) => (a.key === key ? { ...a, ...patch } : a)),
    );
  }

  function removeAsset(key: string) {
    setAssets((prev) => prev.filter((a) => a.key !== key));
  }

  const shareUrl =
    typeof window !== "undefined" && shareToken
      ? `${window.location.origin}/trades/s/${shareToken}`
      : shareToken
        ? `/trades/s/${shareToken}`
        : "";

  const canSubmit =
    Boolean(scenarioId) &&
    (props.isCommissioner ||
      (props.viewerTeamId != null && teamIds.includes(props.viewerTeamId)));

  const flash = saveState.error || saveState.success
    ? saveState
    : submitState.error || submitState.success
      ? submitState
      : deleteState;

  return (
    <div className="space-y-8">
      {(flash.error || flash.success) && (
        <Alert variant={flash.error ? "destructive" : "default"}>
          <AlertTitle>{flash.error ? "Error" : "Saved"}</AlertTitle>
          <AlertDescription>
            {flash.error ?? flash.success}
          </AlertDescription>
        </Alert>
      )}

      {seed?.reviewStatus ? (
        <Alert>
          <AlertTitle>
            Review status: {seed.reviewStatus}
          </AlertTitle>
          <AlertDescription>
            {seed.reviewNote?.trim() ||
              (seed.reviewStatus === "pending"
                ? "Waiting on commissioner cap review."
                : "Owners should finish matching this in Sleeper when approved.")}
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="border-border bg-card space-y-4 rounded-xl border p-4 md:p-5">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="trade-title">Title</Label>
            <Input
              id="trade-title"
              value={title}
              disabled={!canEdit}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. WR swap + 2027 1st"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Teams in trade ({TRADE_UI_MIN_TEAMS}–{TRADE_UI_MAX_TEAMS})</Label>
            <div className="flex flex-wrap gap-2">
              {teamIds.map((id, index) => (
                <div key={`${id}-${index}`} className="flex min-w-[10rem] flex-1 items-center gap-1">
                  <select
                    className={selectClass}
                    value={id}
                    disabled={!canEdit}
                    onChange={(e) => {
                      const next = [...teamIds];
                      next[index] = e.target.value;
                      // prevent duplicates by swapping if needed
                      const dup = next.findIndex(
                        (tid, i) => i !== index && tid === e.target.value,
                      );
                      if (dup >= 0) next[dup] = id;
                      onTeamIdsChange(next);
                    }}
                    aria-label={`Team slot ${index + 1}`}
                  >
                    {props.teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                  {canEdit && teamIds.length > TRADE_UI_MIN_TEAMS ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => removeTeamSlot(index)}
                      aria-label="Remove team"
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </div>
              ))}
              {canEdit && teamIds.length < TRADE_UI_MAX_TEAMS ? (
                <Button type="button" variant="outline" size="sm" onClick={addTeamSlot}>
                  <Plus data-icon="inline-start" />
                  Add team
                </Button>
              ) : null}
            </div>
            <p className="text-muted-foreground text-xs">
              v1 supports up to three teams. Schema can grow later.
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="trade-notes">Notes</Label>
          <Textarea
            id="trade-notes"
            value={notes}
            disabled={!canEdit}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context for the commissioner"
            rows={2}
          />
        </div>
      </section>

      {selectedTeams.length > 0 ? (
        <section
          aria-label="Outgoing salary by team"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          {selectedTeams.map((team) => {
            const outgoing = outgoingSalaryByTeam.get(team.id) ?? {
              cents: 0,
              players: 0,
            };
            return (
              <div
                key={`salary-${team.id}`}
                className="border-border bg-card flex items-center gap-3 rounded-xl border px-4 py-3"
              >
                <TeamAvatar name={team.name} avatar={team.avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{team.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {outgoing.players === 0
                      ? "No players selected"
                      : `${outgoing.players} player${outgoing.players === 1 ? "" : "s"} sending`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
                    Salary out
                  </p>
                  <Money
                    cents={outgoing.cents}
                    className="text-base"
                    tone={outgoing.cents > 0 ? "default" : "muted"}
                  />
                </div>
              </div>
            );
          })}
        </section>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {selectedTeams.map((team) => {
          const roster = props.contracts
            .filter((c) => c.teamId === team.id)
            .sort((a, b) => b.salaryCents - a.salaryCents);
          const picks = props.picks
            .filter((p) => p.currentTeamId === team.id)
            .sort(
              (a, b) =>
                a.season - b.season || a.round - b.round || (a.pickInRound ?? 99) - (b.pickInRound ?? 99),
            );
          return (
            <div
              key={team.id}
              className="border-border bg-card space-y-3 rounded-xl border p-4"
            >
              <div className="flex items-center gap-2">
                <TeamAvatar name={team.name} avatar={team.avatar} size="sm" />
                <div>
                  <h3 className="text-sm font-semibold">{team.name}</h3>
                  <p className="text-muted-foreground text-xs">
                    Tap to select or deselect
                  </p>
                </div>
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                {roster.map((c) => {
                  const used = usedContractIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!canEdit}
                      aria-pressed={used}
                      onClick={() => togglePlayer(team.id, c.id)}
                      className={cn(
                        "hover:bg-muted/60 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
                        used &&
                          "bg-accent/15 ring-accent/40 hover:bg-accent/20 ring-1",
                      )}
                    >
                      <PositionChip
                        position={(c.position ?? "WR") as PlayerPosition}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {c.playerName}
                        {c.onIr ? (
                          <Badge variant="secondary" className="ml-1 text-[10px]">
                            IR
                          </Badge>
                        ) : null}
                      </span>
                      <Money cents={c.salaryCents} className="text-xs" />
                    </button>
                  );
                })}
              </div>
              <div className="border-border space-y-1 border-t pt-3">
                <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
                  Draft picks
                </p>
                {picks.length === 0 ? (
                  <p className="text-muted-foreground text-xs">No picks in window.</p>
                ) : (
                  picks.map((p) => {
                    const used = usedPickIds.has(p.id);
                    const label = `${p.season} R${p.round}${
                      p.pickInRound != null
                        ? `.${String(p.pickInRound).padStart(2, "0")}`
                        : ""
                    }`;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={!canEdit}
                        aria-pressed={used}
                        onClick={() => togglePick(team.id, p.id)}
                        className={cn(
                          "hover:bg-muted/60 flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors",
                          used &&
                            "bg-accent/15 ring-accent/40 hover:bg-accent/20 ring-1",
                        )}
                      >
                        <span>
                          {label}
                          <span className="text-muted-foreground ml-1 text-xs">
                            (was {p.originalTeamName})
                          </span>
                        </span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {p.salaryLabel}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-tight">Assets moving</h2>
        {assets.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No assets yet. Choose players and picks from each team above.
          </p>
        ) : (
          <ul className="space-y-2">
            {assets.map((asset) => {
              const from = props.teams.find((t) => t.id === asset.fromTeamId);
              const contract = asset.contractId
                ? props.contracts.find((c) => c.id === asset.contractId)
                : null;
              const pick = asset.draftPickId
                ? props.picks.find((p) => p.id === asset.draftPickId)
                : null;
              const receivers = teamIds.filter((id) => id !== asset.fromTeamId);
              return (
                <li
                  key={asset.key}
                  className="border-border bg-card flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-sm"
                >
                  <span className="font-medium">{from?.name ?? "From"}</span>
                  <ArrowRight className="text-muted-foreground size-4" />
                  <select
                    className={cn(selectClass, "max-w-[12rem]")}
                    value={asset.toTeamId}
                    disabled={!canEdit}
                    onChange={(e) =>
                      updateAsset(asset.key, { toTeamId: e.target.value })
                    }
                    aria-label="Receiving team"
                  >
                    {receivers.map((id) => {
                      const team = props.teams.find((t) => t.id === id);
                      return (
                        <option key={id} value={id}>
                          {team?.name ?? id}
                        </option>
                      );
                    })}
                  </select>
                  <span className="min-w-0 flex-1 truncate">
                    {contract
                      ? `${contract.playerName} · ${formatDollarsFromCents(contract.salaryCents)}`
                      : pick
                        ? `${pick.season} R${pick.round}${
                            pick.pickInRound != null
                              ? `.${String(pick.pickInRound).padStart(2, "0")}`
                              : ""
                          } · ${pick.salaryLabel}`
                        : "Unknown asset"}
                  </span>
                  {canEdit ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => removeAsset(asset.key)}
                      aria-label="Remove asset"
                    >
                      <Trash2 />
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {projections.length > 0 ? (
        <TradeProjectionPanel
          projections={projections}
          teams={selectedTeams}
          currentSeason={props.currentSeason}
          settings={props.capSettings}
        />
      ) : null}

      <section className="border-border bg-card space-y-3 rounded-xl border p-4 md:p-5">
        <h2 className="text-sm font-semibold tracking-tight">Save / share / review</h2>
        <p className="text-muted-foreground text-sm">
          Saving creates a link any logged-in league member can open. Submitting
          sends it to the commissioner Trade Review Queue — it still must be
          completed in Sleeper.
        </p>
        {shareToken ? (
          <div className="flex flex-wrap items-center gap-2">
            <code className="bg-muted rounded-md px-2 py-1 text-xs break-all">
              {shareUrl || `/trades/s/${shareToken}`}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                const url =
                  shareUrl ||
                  `${window.location.origin}/trades/s/${shareToken}`;
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/trades/s/${shareToken}`}>Open share view</Link>
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {canEdit ? (
            <form action={saveAction}>
              <input type="hidden" name="scenario_id" value={scenarioId} />
              <input type="hidden" name="title" value={title} />
              <input type="hidden" name="notes" value={notes} />
              <input
                type="hidden"
                name="team_ids"
                value={JSON.stringify(teamIds)}
              />
              <input
                type="hidden"
                name="assets"
                value={JSON.stringify(
                  assets.map((a) => ({
                    fromTeamId: a.fromTeamId,
                    toTeamId: a.toTeamId,
                    contractId: a.contractId ?? null,
                    draftPickId: a.draftPickId ?? null,
                  })),
                )}
              />
              <Button type="submit" disabled={savePending}>
                {savePending ? "Saving…" : scenarioId ? "Update trade" : "Save trade"}
              </Button>
            </form>
          ) : null}

          {canSubmit ? (
            <form action={submitAction}>
              <input type="hidden" name="scenario_id" value={scenarioId} />
              <Button
                type="submit"
                variant="secondary"
                disabled={!scenarioId || submitPending || seed?.reviewStatus === "pending"}
              >
                {submitPending ? "Submitting…" : "Submit for commissioner review"}
              </Button>
            </form>
          ) : null}

          {canEdit && scenarioId ? (
            <form action={deleteAction}>
              <input type="hidden" name="scenario_id" value={scenarioId} />
              <Button
                type="submit"
                variant="outline"
                disabled={deletePending}
              >
                {deletePending ? "Deleting…" : "Delete"}
              </Button>
            </form>
          ) : null}

          <Button asChild variant="ghost">
            <Link href="/trades">My Trades</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
