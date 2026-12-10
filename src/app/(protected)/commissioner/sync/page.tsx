export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { SyncPanel } from "@/components/commissioner/sync-panel";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getRecentSyncRuns } from "@/lib/sync/last-synced";

export const metadata = {
  title: "Sync",
};

function statusVariant(status: string) {
  if (status === "success") return "default" as const;
  if (status === "failed") return "destructive" as const;
  return "secondary" as const;
}

export default async function CommissionerSyncPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  let runs: Awaited<ReturnType<typeof getRecentSyncRuns>> = [];
  let loadError: string | null = null;
  try {
    runs = await getRecentSyncRuns(25);
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Could not load sync history.";
  }

  return (
    <>
      <AppHeader
        title="Sleeper sync"
        description="Manual sync and run history"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card space-y-4 rounded-xl border p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Sync now</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Same job the 15-minute cron runs. Requires{" "}
                <code className="text-foreground">SLEEPER_LEAGUE_ID</code> (env
                or league settings) and Supabase service role.
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/more">Back</Link>
            </Button>
          </div>
          <SyncPanel />
        </section>

        <section className="border-border bg-card space-y-3 rounded-xl border p-5">
          <h2 className="text-sm font-semibold">Sync history</h2>
          {loadError ? (
            <p className="text-destructive text-sm">{loadError}</p>
          ) : runs.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No sync runs yet. Click Sync now or wait for cron.
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {runs.map((run) => {
                const counts =
                  run.counts && typeof run.counts === "object"
                    ? (run.counts as Record<string, unknown>)
                    : {};
                const countBits = Object.entries(counts)
                  .filter(([, v]) => typeof v === "number")
                  .slice(0, 6)
                  .map(([k, v]) => `${k}=${v}`)
                  .join(", ");
                return (
                  <li
                    key={run.id}
                    className="flex flex-col gap-1 py-3 text-sm first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusVariant(run.status)}>
                        {run.status}
                      </Badge>
                      <span className="text-muted-foreground">
                        {run.trigger_source ?? "unknown"}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {new Date(run.started_at).toLocaleString("en-US", {
                          timeZone: "America/New_York",
                        })}{" "}
                        ET
                      </span>
                    </div>
                    {run.error_message ? (
                      <p className="text-destructive text-xs">
                        {run.error_message}
                      </p>
                    ) : null}
                    {countBits ? (
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {countBits}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
