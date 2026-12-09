export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { formatDollarsFromCents } from "@/lib/format";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const sampleCap = formatDollarsFromCents(35000_00);

  return (
    <>
      <AppHeader
        title="Dashboard"
        description="League cap overview (auth ready; cap math later)"
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border from-primary/10 via-background to-background relative overflow-hidden rounded-xl border bg-gradient-to-br p-5 md:p-7">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge>Phase 2</Badge>
            <Badge variant="secondary">Auth & roles</Badge>
            {profile?.role === "commissioner" ? (
              <Badge variant="outline">Commissioner</Badge>
            ) : null}
          </div>
          <h2 className="mb-2 text-2xl font-semibold tracking-tight md:text-3xl">
            Kon Su Ming Dynasty
          </h2>
          <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed md:text-base">
            You are signed in
            {profile?.display_name ? ` as ${profile.display_name}` : ""}. Cap
            tables and Sleeper sync land in later phases. Hard cap placeholder:{" "}
            <span
              className="text-foreground font-medium tabular-nums"
              data-money
            >
              {sampleCap}
            </span>
            .
          </p>
          {profile?.role === "commissioner" ? (
            <div className="mt-4">
              <Button asChild>
                <Link href="/commissioner/claims">Review team claims</Link>
              </Button>
            </div>
          ) : null}
        </section>

        <section className="border-border bg-card rounded-xl border p-5">
          <h3 className="mb-2 text-sm font-semibold">What works now</h3>
          <ul className="text-muted-foreground list-inside list-disc space-y-1 text-sm">
            <li>Signup, login, and password reset via Supabase Auth</li>
            <li>Private app gate (login/signup public only)</li>
            <li>Team claim by Sleeper username → commissioner approval</li>
            <li>
              Commissioner bootstrap from{" "}
              <code className="text-foreground">COMMISSIONER_EMAIL</code>
            </li>
            <li>Row Level Security on profiles, teams, and team_claims</li>
          </ul>
        </section>
      </main>
    </>
  );
}
