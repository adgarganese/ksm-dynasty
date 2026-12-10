"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import { Money } from "@/components/league/money";
import { PositionChip } from "@/components/league/position-chip";
import {
  StickyTable,
  StickyTd,
  StickyTh,
} from "@/components/league/sticky-table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDollarsFromCents } from "@/lib/format";
import { acquisitionLabel } from "@/lib/league/labels";
import type { BidHelperResult } from "@/lib/rules";
import type { PlayerPosition } from "@/lib/supabase/types";

export type PlayerBrowserRow = {
  id: string;
  fullName: string;
  position: PlayerPosition | null;
  nflTeam: string | null;
  status: string | null;
  rostered: boolean;
  teamId: string | null;
  teamName: string | null;
  salaryCents: number | null;
  acquisitionType: string | null;
  contractLabel: string | null;
  aavCents: number | null;
};

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

export function PlayersBrowser({
  rows,
  bidHelper,
  viewerTeamName,
  outlookAfterMax,
  deadCapThresholdCents,
}: {
  rows: PlayerBrowserRow[];
  bidHelper: BidHelperResult | null;
  viewerTeamName: string | null;
  outlookAfterMax: { season: number; spaceCents: number }[] | null;
  deadCapThresholdCents: number;
}) {
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<string>("all");
  const [nflTeam, setNflTeam] = useState<string>("all");
  const [rosterFilter, setRosterFilter] = useState<
    "all" | "rostered" | "free_agent"
  >("all");

  const nflTeams = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.nflTeam) set.add(row.nflTeam);
    }
    return [...set].sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (position !== "all" && row.position !== position) return false;
      if (nflTeam !== "all" && row.nflTeam !== nflTeam) return false;
      if (rosterFilter === "rostered" && !row.rostered) return false;
      if (rosterFilter === "free_agent" && row.rostered) return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        (row.teamName?.toLowerCase().includes(q) ?? false) ||
        (row.nflTeam?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, query, position, nflTeam, rosterFilter]);

  return (
    <div className="space-y-5">
      {bidHelper && viewerTeamName ? (
        <Alert>
          <AlertTitle>Free-agent bid helper · {viewerTeamName}</AlertTitle>
          <AlertDescription>
            <div className="mt-2 space-y-1 text-sm">
              {bidHelper.canBid ? (
                <>
                  <p>
                    Max bid that keeps you under the cap:{" "}
                    <span className="font-semibold tabular-nums" data-money>
                      {formatDollarsFromCents(bidHelper.maxBidCents)}
                    </span>{" "}
                    (FAAB = empty cap space; never less than $1).
                  </p>
                  {outlookAfterMax ? (
                    <p className="text-muted-foreground">
                      Cap after max bid:{" "}
                      {outlookAfterMax
                        .map(
                          (o) =>
                            `${o.season} ${formatDollarsFromCents(o.spaceCents)}`,
                        )
                        .join(" · ")}
                    </p>
                  ) : null}
                  {bidHelper.deadCapWarningAtMax ? (
                    <p className="text-cap-near">
                      Warning: a contract at bid ≥{" "}
                      {formatDollarsFromCents(deadCapThresholdCents)} carries
                      dead cap if cut in-season.
                    </p>
                  ) : null}
                </>
              ) : (
                <p>
                  {bidHelper.hasOpenRosterSpot
                    ? "Not enough cap space for a $1 minimum bid."
                    : "No open roster spot — you would need a cut or IR move first."}
                </p>
              )}
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <p className="text-muted-foreground text-sm">
          Claim and get your team approved to see your personal max bid helper.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="player-search">Search</Label>
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              id="player-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Player, team, NFL…"
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pos-filter">Position</Label>
          <select
            id="pos-filter"
            className={selectClass + " w-full"}
            value={position}
            onChange={(e) => setPosition(e.target.value)}
          >
            <option value="all">All</option>
            <option value="QB">QB</option>
            <option value="RB">RB</option>
            <option value="WR">WR</option>
            <option value="TE">TE</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nfl-filter">NFL team</Label>
          <select
            id="nfl-filter"
            className={selectClass + " w-full"}
            value={nflTeam}
            onChange={(e) => setNflTeam(e.target.value)}
          >
            <option value="all">All</option>
            {nflTeams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
          <Label htmlFor="roster-filter">Roster status</Label>
          <select
            id="roster-filter"
            className={selectClass + " w-full max-w-xs"}
            value={rosterFilter}
            onChange={(e) =>
              setRosterFilter(e.target.value as typeof rosterFilter)
            }
          >
            <option value="all">All players</option>
            <option value="rostered">Rostered</option>
            <option value="free_agent">Free agents</option>
          </select>
        </div>
      </div>

      <p className="text-muted-foreground text-xs tabular-nums">
        Showing {filtered.length} of {rows.length}
      </p>

      <StickyTable label="Players">
        <thead>
          <tr>
            <StickyTh sticky>Player</StickyTh>
            <StickyTh>Pos</StickyTh>
            <StickyTh>NFL</StickyTh>
            <StickyTh>Status</StickyTh>
            <StickyTh>Contract / AAV</StickyTh>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, 250).map((row) => (
            <tr key={row.id} className="hover:bg-muted/40">
              <StickyTd sticky>
                <span className="font-medium">{row.fullName}</span>
              </StickyTd>
              <StickyTd>
                <PositionChip position={row.position} />
              </StickyTd>
              <StickyTd className="tabular-nums">{row.nflTeam ?? "—"}</StickyTd>
              <StickyTd>
                {row.rostered && row.teamId ? (
                  <Link
                    href={`/teams/${row.teamId}`}
                    className="hover:text-primary text-sm font-medium underline-offset-2 hover:underline"
                  >
                    {row.teamName}
                  </Link>
                ) : (
                  <Badge variant="secondary">FA</Badge>
                )}
              </StickyTd>
              <StickyTd>
                {row.rostered ? (
                  <div className="space-y-0.5">
                    <Money cents={row.salaryCents ?? 0} />
                    <p className="text-muted-foreground text-xs">
                      {row.contractLabel}
                      {row.acquisitionType
                        ? ` · ${acquisitionLabel(row.acquisitionType as never)}`
                        : ""}
                    </p>
                  </div>
                ) : (
                  <span className="text-muted-foreground text-sm">
                    AAV{" "}
                    {row.aavCents != null ? (
                      <Money cents={row.aavCents} className="text-sm" />
                    ) : (
                      "—"
                    )}
                  </span>
                )}
              </StickyTd>
            </tr>
          ))}
        </tbody>
      </StickyTable>
      {filtered.length > 250 ? (
        <p className="text-muted-foreground text-xs">
          Showing first 250 matches — narrow the search to see more.
        </p>
      ) : null}
    </div>
  );
}
