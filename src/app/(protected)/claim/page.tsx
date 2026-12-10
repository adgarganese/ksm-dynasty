export const instant = false;

import { redirect } from "next/navigation";

import { ClaimForm } from "@/components/auth/claim-form";
import { AppHeader } from "@/components/layout/app-header";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getSleeperLeagueId } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Claim your team",
};

export default async function ClaimPage() {
  const profile = await getCurrentProfile();
  if (profile?.team_id) {
    redirect("/");
  }

  if (profile) {
    const supabase = await createClient();
    const { data: pending } = await supabase
      .from("team_claims")
      .select("id")
      .eq("user_id", profile.id)
      .eq("status", "pending")
      .maybeSingle();
    if (pending) {
      redirect("/pending");
    }
  }

  const hasLeagueId = Boolean(getSleeperLeagueId());

  return (
    <>
      <AppHeader
        title="Claim your team"
        description="Link your account to your Sleeper team"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card space-y-4 rounded-xl border p-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Enter your Sleeper username
            </h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              We check that username against the league, then send a one-click
              approval to the commissioner. One account per team.
            </p>
          </div>
          <ClaimForm
            demoHint={
              hasLeagueId
                ? undefined
                : "No SLEEPER_LEAGUE_ID yet — local demo matches seeded usernames like ownerone through ownertwelve (see supabase/seed/local_teams.sql)."
            }
          />
        </section>
      </main>
    </>
  );
}
