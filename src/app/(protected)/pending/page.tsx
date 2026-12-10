export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Claim pending",
};

export default async function PendingClaimPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();

  const { data: claim } = profile
    ? await supabase
        .from("team_claims")
        .select("id, status, sleeper_username, created_at, teams(name)")
        .eq("user_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };

  const teamName =
    claim &&
    typeof claim.teams === "object" &&
    claim.teams &&
    "name" in claim.teams
      ? String((claim.teams as { name: string }).name)
      : null;

  return (
    <>
      <AppHeader
        title="Waiting for approval"
        description="Commissioner review required"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card space-y-4 rounded-xl border p-5">
          {claim?.status === "pending" ? (
            <>
              <Badge variant="secondary">Pending</Badge>
              <h2 className="text-lg font-semibold tracking-tight">
                Claim submitted
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                You claimed{" "}
                <span className="text-foreground font-medium">
                  {teamName ?? "your team"}
                </span>{" "}
                as Sleeper user{" "}
                <span className="text-foreground font-medium">
                  @{claim.sleeper_username}
                </span>
                . Hang tight until the commissioner approves it.
              </p>
            </>
          ) : claim?.status === "rejected" ? (
            <>
              <Badge variant="destructive">Rejected</Badge>
              <h2 className="text-lg font-semibold tracking-tight">
                Claim was rejected
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                You can submit a new claim with the correct Sleeper username.
              </p>
              <Button asChild>
                <Link href="/claim">Try again</Link>
              </Button>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold tracking-tight">
                No claim on file
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Claim your Sleeper team to unlock the league site.
              </p>
              <Button asChild>
                <Link href="/claim">Claim your team</Link>
              </Button>
            </>
          )}
        </section>
      </main>
    </>
  );
}
