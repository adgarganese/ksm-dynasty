"use client";

import { useMemo, useState } from "react";

import { Money } from "@/components/league/money";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { formatLeagueDateTime } from "@/lib/format";
import { transactionTypeLabel } from "@/lib/league/labels";

export type TransactionLogRow = {
  id: string;
  sleeperTransactionId: string;
  type: string | null;
  occurredAt: string | null;
  seasonGuess: number | null;
  teamIds: string[];
  teamNames: string[];
  summary: string;
  bidCents: number | null;
  sleeperLeagueId: string | null;
};

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

export function TransactionsLog({
  rows,
  teams,
  timeZone,
}: {
  rows: TransactionLogRow[];
  teams: { id: string; name: string }[];
  timeZone: string;
}) {
  const [teamId, setTeamId] = useState("all");
  const [type, setType] = useState("all");
  const [season, setSeason] = useState("all");

  const seasons = useMemo(() => {
    const set = new Set<number>();
    for (const row of rows) {
      if (row.seasonGuess != null) set.add(row.seasonGuess);
    }
    return [...set].sort((a, b) => b - a);
  }, [rows]);

  const types = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.type) set.add(row.type);
    }
    return [...set].sort();
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((row) => {
      if (teamId !== "all" && !row.teamIds.includes(teamId)) return false;
      if (type !== "all" && row.type !== type) return false;
      if (season !== "all" && String(row.seasonGuess) !== season) return false;
      return true;
    });
  }, [rows, teamId, type, season]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="txn-team">Team</Label>
          <select
            id="txn-team"
            className={selectClass + " w-full"}
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
          >
            <option value="all">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="txn-type">Type</Label>
          <select
            id="txn-type"
            className={selectClass + " w-full"}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {transactionTypeLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="txn-season">Season</Label>
          <select
            id="txn-season"
            className={selectClass + " w-full"}
            value={season}
            onChange={(e) => setSeason(e.target.value)}
          >
            <option value="all">All seasons</option>
            {seasons.map((s) => (
              <option key={s} value={String(s)}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!filtered.length ? (
        <p className="text-muted-foreground text-sm">
          No transactions match these filters.
        </p>
      ) : (
        <ul className="border-border divide-border divide-y rounded-xl border">
          {filtered.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    {transactionTypeLabel(row.type)}
                  </Badge>
                  <span className="text-muted-foreground tabular-nums">
                    {formatLeagueDateTime(row.occurredAt, timeZone)}
                  </span>
                  {row.teamNames.length ? (
                    <span className="text-muted-foreground">
                      · {row.teamNames.join(", ")}
                    </span>
                  ) : null}
                </div>
                <p>{row.summary}</p>
                {row.sleeperLeagueId ? (
                  <a
                    className="text-primary text-xs underline-offset-2 hover:underline"
                    href={`https://sleeper.app/leagues/${row.sleeperLeagueId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open league on Sleeper
                  </a>
                ) : null}
              </div>
              {row.bidCents != null ? (
                <span className="shrink-0 font-medium">
                  Bid <Money cents={row.bidCents} />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
