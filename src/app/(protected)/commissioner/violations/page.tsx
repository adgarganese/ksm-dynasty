export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireCommissioner } from "@/lib/auth/require-commissioner";
import { formatLeagueDateTime, formatDollarsFromCents } from "@/lib/format";
import { violationTypeLabel } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";
import type { Json, Violation } from "@/lib/supabase/types";

export const metadata = {
  title: "Violations",
};

function detailSummary(type: Violation["type"], details: Json | null): string {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return "—";
  }
  const row = details as Record<string, unknown>;
  if (type === "over_cap") {
    const used =
      typeof row.cap_used_cents === "number" ? row.cap_used_cents : null;
    const space =
      typeof row.cap_space_cents === "number" ? row.cap_space_cents : null;
    if (used != null && space != null) {
      return `Used ${formatDollarsFromCents(used)} · space ${formatDollarsFromCents(space)}`;
    }
  }
  if (type === "over_roster") {
    const active =
      typeof row.active_count === "number" ? row.active_count : null;
    const max = typeof row.max === "number" ? row.max : null;
    if (active != null && max != null) return `${active} / ${max} active`;
  }
  if (type === "over_ir") {
    const ir = typeof row.ir_count === "number" ? row.ir_count : null;
    const max = typeof row.max === "number" ? row.max : null;
    if (ir != null && max != null) return `${ir} / ${max} IR`;
  }
  return "—";
}

export default async function CommissionerViolationsPage() {
  const auth = await requireCommissioner();
  if ("error" in auth) {
    return (
      <>
        <AppHeader title="Violations" description="Commissioner only" />
        <main className="p-6">
          <p className="text-destructive text-sm">{auth.error}</p>
        </main>
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: violations }, { data: teams }, { data: settings }] =
    await Promise.all([
      supabase
        .from("violations")
        .select("*")
        .order("opened_at", { ascending: false })
        .limit(200),
      supabase.from("teams").select("id, name"),
      supabase.from("league_settings").select("league_timezone").maybeSingle(),
    ]);

  const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]));
  const tz = settings?.league_timezone ?? "America/New_York";
  const rows = violations ?? [];
  const open = rows.filter((v) => v.status === "open");
  const resolved = rows.filter((v) => v.status === "resolved");

  return (
    <>
      <AppHeader
        title="Violations"
        description="Open and resolved cap / roster violations"
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="flex flex-wrap items-center gap-2">
          <Badge variant="destructive">{open.length} open</Badge>
          <Badge variant="secondary">{resolved.length} resolved (recent)</Badge>
          <Button asChild variant="outline" size="sm">
            <Link href="/commissioner/sync">Run sync</Link>
          </Button>
        </section>

        <ViolationTable
          title="Open"
          empty="No open violations."
          rows={open}
          teamName={teamName}
          timeZone={tz}
        />
        <ViolationTable
          title="Resolved"
          empty="No resolved violations in this list."
          rows={resolved}
          teamName={teamName}
          timeZone={tz}
        />
      </main>
    </>
  );
}

function ViolationTable(args: {
  title: string;
  empty: string;
  rows: Violation[];
  teamName: Map<string, string>;
  timeZone: string;
}) {
  return (
    <section className="border-border bg-card space-y-3 rounded-xl border p-5">
      <h2 className="text-sm font-semibold tracking-tight">{args.title}</h2>
      {args.rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{args.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="text-muted-foreground border-border border-b text-xs">
              <tr>
                <th className="py-2 pr-3 font-medium">Team</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium">Season</th>
                <th className="py-2 pr-3 font-medium">Details</th>
                <th className="py-2 font-medium">Opened</th>
              </tr>
            </thead>
            <tbody>
              {args.rows.map((v) => (
                <tr key={v.id} className="border-border border-b last:border-0">
                  <td className="py-2.5 pr-3">
                    <Link
                      href={`/teams/${v.team_id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {args.teamName.get(v.team_id) ?? "Team"}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 capitalize">
                    {violationTypeLabel(v.type)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">{v.season}</td>
                  <td className="text-muted-foreground py-2.5 pr-3 text-xs">
                    {detailSummary(v.type, v.details)}
                  </td>
                  <td className="text-muted-foreground py-2.5 text-xs tabular-nums">
                    {formatLeagueDateTime(v.opened_at, args.timeZone)}
                    {v.resolved_at
                      ? ` · resolved ${formatLeagueDateTime(v.resolved_at, args.timeZone)}`
                      : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
