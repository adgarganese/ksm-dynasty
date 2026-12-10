export const instant = false;

import { Suspense } from "react";
import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { LastSyncedLabel } from "@/components/layout/last-synced";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { formatDollarsFromCents } from "@/lib/format";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const sampleCap = formatDollarsFromCents(35_000);

  return (
    <>
      <AppHeader
        title="Dashboard"
        description="League cap overview"
        trailing={
          <Suspense fallback={null}>
            <LastSyncedLabel />
          </Suspense>
        }
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border from-primary/10 via-background to-background relative overflow-hidden rounded-xl border bg-gradient-to-br p-5 md:p-7">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge>Phase 4</Badge>
            <Badge variant="secondary">Sleeper sync</Badge>
            {profile?.role === "commissioner" ? (
              <Badge variant="outline">Commissioner</Badge>
            ) : null}
          </div>
          <h2 className="mb-2 text-2xl font-semibold tracking-tight md:text-3xl">
            Kon Su Ming Dynasty
          </h2>
          <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed md:text-base">
            You are signed in
            {profile?.display_name ? ` as ${profile.display_name}` : ""}.
            Sleeper sync is live for the commissioner. Cap tables and trade
            tools come next. Hard cap:{" "}
            <span
              className="text-foreground font-medium tabular-nums"
              data-money
            >
              {sampleCap}
            </span>
            .
          </p>
          {profile?.role === "commissioner" ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/commissioner/sync">Sleeper sync</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/claims">Team claims</Link>
              </Button>
            </div>
          ) : null}
        </section>

        <section className="border-border bg-card rounded-xl border p-5">
          <h3 className="mb-2 text-sm font-semibold">What works now</h3>
          <ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm">
            <li>Signup, login, password reset, team claims</li>
            <li>Rules engine + data model (Phase 3)</li>
            <li>
              Sleeper sync: players, league/users/rosters, transactions, picks,
              drafts, discrepancies, sync history
            </li>
            <li>
              Protected cron routes + GitHub Actions every 15 minutes + daily
              player DB cron
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
