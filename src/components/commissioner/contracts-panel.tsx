"use client";

import { useActionState, useState } from "react";

import {
  deleteDeadCapAction,
  endContractAction,
  upsertContractAction,
  upsertDeadCapAction,
  type ContractActionState,
} from "@/app/actions/contracts";
import {
  StickyTable,
  StickyTd,
  StickyTh,
} from "@/components/league/sticky-table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDollarsFromCents } from "@/lib/format";
import type {
  AcquisitionType,
  Contract,
  ContractStatus,
  DeadCap,
  Player,
  Team,
} from "@/lib/supabase/types";

const initial: ContractActionState = {};

type ContractRow = Contract & {
  player?: Pick<Player, "id" | "full_name" | "position"> | null;
  team?: Pick<Team, "id" | "name"> | null;
};

type DeadCapRow = DeadCap & {
  player?: Pick<Player, "full_name"> | null;
  team?: Pick<Team, "name"> | null;
};

const ACQUISITIONS: AcquisitionType[] = [
  "initial_import",
  "free_agent",
  "rookie_draft",
  "aav_resign",
  "commissioner_adjustment",
];

const STATUSES: ContractStatus[] = [
  "active",
  "pending_expiring",
  "released",
  "expired",
];

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

function ActionAlert({ state }: { state: ContractActionState }) {
  if (state.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Error</AlertTitle>
        <AlertDescription>{state.error}</AlertDescription>
      </Alert>
    );
  }
  if (state.success) {
    return (
      <Alert>
        <AlertTitle>Done</AlertTitle>
        <AlertDescription>{state.success}</AlertDescription>
      </Alert>
    );
  }
  return null;
}

export function ContractsPanel({
  contracts,
  teams,
  deadCap,
  currentSeason,
}: {
  contracts: ContractRow[];
  teams: Array<Pick<Team, "id" | "name">>;
  deadCap: DeadCapRow[];
  currentSeason: number;
}) {
  const [selectedId, setSelectedId] = useState<string>("");
  const selected = contracts.find((c) => c.id === selectedId) ?? null;

  const [upsertState, upsertAction, upsertPending] = useActionState(
    upsertContractAction,
    initial,
  );
  const [endState, endAction, endPending] = useActionState(
    endContractAction,
    initial,
  );
  const [deadState, deadAction, deadPending] = useActionState(
    upsertDeadCapAction,
    initial,
  );
  const [deleteDeadState, deleteDeadAction, deleteDeadPending] = useActionState(
    deleteDeadCapAction,
    initial,
  );

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Active / recent contracts</h2>
        <StickyTable label="Contracts">
          <thead>
            <tr>
              <StickyTh sticky>Player</StickyTh>
              <StickyTh>Team</StickyTh>
              <StickyTh>Salary</StickyTh>
              <StickyTh>Seasons</StickyTh>
              <StickyTh>Type</StickyTh>
              <StickyTh>Status</StickyTh>
            </tr>
          </thead>
          <tbody>
            {contracts.map((c) => (
              <tr
                key={c.id}
                className="hover:bg-muted/40 cursor-pointer"
                onClick={() => setSelectedId(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(c.id);
                  }
                }}
                tabIndex={0}
                aria-label={`Select contract for ${c.player?.full_name ?? c.player_id}`}
              >
                <StickyTd sticky className="font-medium">
                  {c.player?.full_name ?? c.player_id}
                  {c.on_ir ? (
                    <Badge className="ml-2" variant="secondary">
                      IR
                    </Badge>
                  ) : null}
                </StickyTd>
                <StickyTd>{c.team?.name ?? "—"}</StickyTd>
                <StickyTd className="tabular-nums font-medium">
                  <span data-money>{formatDollarsFromCents(c.salary_cents)}</span>
                </StickyTd>
                <StickyTd className="tabular-nums">
                  {c.first_season}–{c.last_season}
                </StickyTd>
                <StickyTd>{c.acquisition_type}</StickyTd>
                <StickyTd>{c.status}</StickyTd>
              </tr>
            ))}
          </tbody>
        </StickyTable>
      </section>

      <section className="border-border bg-card space-y-4 rounded-xl border p-5">
        <h2 className="text-sm font-semibold">
          {selected ? "Edit contract" : "Add contract"}
        </h2>
        <ActionAlert state={upsertState} />
        <form action={upsertAction} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={selected?.id ?? ""} />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="player_id">Player ID (Sleeper)</Label>
            <Input
              id="player_id"
              name="player_id"
              required
              defaultValue={selected?.player_id ?? ""}
              key={`player-${selected?.id ?? "new"}`}
              placeholder="Sleeper player id from Players sync"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="team_id">Team</Label>
            <select
              id="team_id"
              name="team_id"
              required
              className={selectClass}
              defaultValue={selected?.team_id ?? teams[0]?.id}
              key={`team-${selected?.id ?? "new"}`}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="salary_dollars">Salary ($)</Label>
            <Input
              id="salary_dollars"
              name="salary_dollars"
              type="number"
              step="0.01"
              className="tabular-nums"
              required
              defaultValue={
                selected ? selected.salary_cents / 100 : 1
              }
              key={`sal-${selected?.id ?? "new"}`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="first_season">First season</Label>
            <Input
              id="first_season"
              name="first_season"
              type="number"
              required
              defaultValue={selected?.first_season ?? currentSeason}
              key={`fs-${selected?.id ?? "new"}`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="last_season">Last season</Label>
            <Input
              id="last_season"
              name="last_season"
              type="number"
              required
              defaultValue={
                selected?.last_season ?? currentSeason + 2
              }
              key={`ls-${selected?.id ?? "new"}`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acquisition_type">Acquisition</Label>
            <select
              id="acquisition_type"
              name="acquisition_type"
              className={selectClass}
              defaultValue={
                selected?.acquisition_type ?? "commissioner_adjustment"
              }
              key={`acq-${selected?.id ?? "new"}`}
            >
              {ACQUISITIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="status">Status</Label>
            <select
              id="status"
              name="status"
              className={selectClass}
              defaultValue={selected?.status ?? "active"}
              key={`st-${selected?.id ?? "new"}`}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              name="on_ir"
              value="on"
              defaultChecked={selected?.on_ir ?? false}
              key={`ir-${selected?.id ?? "new"}`}
            />
            On IR (still counts vs cap)
          </label>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Input
              id="notes"
              name="notes"
              defaultValue={selected?.notes ?? ""}
              key={`notes-${selected?.id ?? "new"}`}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="reason">Audit note (required)</Label>
            <Textarea id="reason" name="reason" required />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" disabled={upsertPending}>
              {selected ? "Save changes" : "Create contract"}
            </Button>
            {selected ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedId("")}
              >
                Clear selection (add new)
              </Button>
            ) : null}
          </div>
        </form>

        {selected ? (
          <form action={endAction} className="space-y-3 border-t pt-4">
            <ActionAlert state={endState} />
            <input type="hidden" name="id" value={selected.id} />
            <Label htmlFor="end_reason">End contract note</Label>
            <Textarea id="end_reason" name="reason" required />
            <Button
              type="submit"
              variant="destructive"
              disabled={endPending}
            >
              End contract (release)
            </Button>
          </form>
        ) : null}
      </section>

      <section className="border-border bg-card space-y-4 rounded-xl border p-5">
        <h2 className="text-sm font-semibold">Dead cap</h2>
        <ActionAlert state={deadState} />
        <ActionAlert state={deleteDeadState} />
        <ul className="divide-border divide-y text-sm">
          {deadCap.length === 0 ? (
            <li className="text-muted-foreground py-2">No dead cap entries.</li>
          ) : (
            deadCap.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <span className="font-medium">
                    {d.team?.name ?? "Team"} · {d.season}
                  </span>
                  <span className="text-muted-foreground ml-2 tabular-nums">
                    {formatDollarsFromCents(d.amount_cents)}
                  </span>
                  {d.player?.full_name ? (
                    <span className="text-muted-foreground ml-2">
                      ({d.player.full_name})
                    </span>
                  ) : null}
                </div>
                <form action={deleteDeadAction} className="flex gap-2">
                  <input type="hidden" name="id" value={d.id} />
                  <Input
                    name="reason"
                    required
                    placeholder="Why remove?"
                    className="w-40"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={deleteDeadPending}
                  >
                    Remove
                  </Button>
                </form>
              </li>
            ))
          )}
        </ul>

        <form action={deadAction} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="dc_team">Team</Label>
            <select
              id="dc_team"
              name="team_id"
              required
              className={selectClass}
              defaultValue={teams[0]?.id}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dc_season">Season</Label>
            <Input
              id="dc_season"
              name="season"
              type="number"
              defaultValue={currentSeason}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dc_amount">Amount ($)</Label>
            <Input
              id="dc_amount"
              name="amount_dollars"
              type="number"
              step="0.01"
              className="tabular-nums"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dc_player">Player ID (optional)</Label>
            <Input id="dc_player" name="player_id" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dc_note">Entry note</Label>
            <Input id="dc_note" name="note" placeholder="Why this dead cap?" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="dc_reason">Audit note (required)</Label>
            <Textarea id="dc_reason" name="reason" required />
          </div>
          <Button type="submit" disabled={deadPending}>
            Add dead cap
          </Button>
        </form>
      </section>
    </div>
  );
}
