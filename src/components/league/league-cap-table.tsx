"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

import { CapStatusBadge } from "@/components/league/cap-status-badge";
import { Money } from "@/components/league/money";
import {
  StickyTable,
  StickyTd,
  StickyTh,
} from "@/components/league/sticky-table";
import { TeamAvatar } from "@/components/league/team-avatar";
import { Button } from "@/components/ui/button";
import { capStatusKind } from "@/lib/league/cap-status";

export type LeagueCapTableRow = {
  teamId: string;
  name: string;
  avatar: string | null;
  capUsedCents: number;
  capSpaceCents: number;
  deadCapCents: number;
  activeCount: number;
  irCount: number;
  overCap: boolean;
};

type SortKey =
  | "name"
  | "capUsedCents"
  | "capSpaceCents"
  | "deadCapCents"
  | "activeCount"
  | "irCount"
  | "status";

function statusRank(row: LeagueCapTableRow) {
  const kind = capStatusKind({
    overCap: row.overCap,
    capSpaceCents: row.capSpaceCents,
  });
  return kind === "over" ? 2 : kind === "near" ? 1 : 0;
}

function SortButton({
  label,
  column,
  sortKey,
  asc,
  onToggle,
}: {
  label: string;
  column: SortKey;
  sortKey: SortKey;
  asc: boolean;
  onToggle: (key: SortKey) => void;
}) {
  const active = sortKey === column;
  const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
  const sortState = !active ? "none" : asc ? "ascending" : "descending";
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-2 h-7 gap-1 px-2 text-xs font-semibold tracking-wide uppercase"
      onClick={() => onToggle(column)}
      aria-label={`Sort by ${label}`}
      aria-pressed={active}
    >
      <span aria-hidden={false}>{label}</span>
      <Icon className="size-3.5 opacity-70" aria-hidden />
      <span className="sr-only">
        {sortState === "none"
          ? "not sorted"
          : sortState === "ascending"
            ? "sorted ascending"
            : "sorted descending"}
      </span>
    </Button>
  );
}

export function LeagueCapTable({ rows }: { rows: LeagueCapTableRow[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("capSpaceCents");
  const [asc, setAsc] = useState(true);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (sortKey === "status") cmp = statusRank(a) - statusRank(b);
      else cmp = a[sortKey] - b[sortKey];
      return asc ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, asc]);

  function toggle(key: SortKey) {
    if (sortKey === key) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(key === "name" || key === "capSpaceCents");
    }
  }

  if (!rows.length) {
    return (
      <p className="text-muted-foreground text-sm">
        No teams yet. Seed local data or run a Sleeper sync.
      </p>
    );
  }

  return (
    <StickyTable label="League cap table">
      <thead>
        <tr>
          <StickyTh sticky>
            <SortButton
              label="Team"
              column="name"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="Cap used"
              column="capUsedCents"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="Cap space"
              column="capSpaceCents"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="Dead cap"
              column="deadCapCents"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="Active"
              column="activeCount"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="IR"
              column="irCount"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
          <StickyTh>
            <SortButton
              label="Status"
              column="status"
              sortKey={sortKey}
              asc={asc}
              onToggle={toggle}
            />
          </StickyTh>
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => (
          <tr key={row.teamId} className="hover:bg-muted/40">
            <StickyTd sticky>
              <Link
                href={`/teams/${row.teamId}`}
                className="hover:text-primary flex items-center gap-2 font-medium"
              >
                <TeamAvatar name={row.name} avatar={row.avatar} size="sm" />
                <span className="max-w-[10rem] truncate md:max-w-[14rem]">
                  {row.name}
                </span>
              </Link>
            </StickyTd>
            <StickyTd>
              <Money cents={row.capUsedCents} />
            </StickyTd>
            <StickyTd>
              <Money
                cents={row.capSpaceCents}
                signed
                tone={
                  row.overCap
                    ? "over"
                    : capStatusKind({
                          overCap: false,
                          capSpaceCents: row.capSpaceCents,
                        }) === "near"
                      ? "near"
                      : "space"
                }
              />
            </StickyTd>
            <StickyTd>
              <Money cents={row.deadCapCents} tone="muted" />
            </StickyTd>
            <StickyTd>
              <span data-numeric className="tabular-nums">
                {row.activeCount}
              </span>
            </StickyTd>
            <StickyTd>
              <span data-numeric className="tabular-nums">
                {row.irCount}
              </span>
            </StickyTd>
            <StickyTd>
              <CapStatusBadge
                overCap={row.overCap}
                capSpaceCents={row.capSpaceCents}
              />
            </StickyTd>
          </tr>
        ))}
      </tbody>
    </StickyTable>
  );
}
