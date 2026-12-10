export const instant = false;

import { AppHeader } from "@/components/layout/app-header";
import {
  ClaimsReviewList,
  type ClaimReviewRow,
} from "@/components/auth/claims-review";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";

export const metadata = {
  title: "Team claims",
};

export default async function CommissionerClaimsPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "commissioner") {
    redirect("/");
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("team_claims")
    .select(
      "id, sleeper_username, status, created_at, note, profiles(email, display_name), teams(name, sleeper_username)",
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const claims = (data ?? []).map((row) => ({
    id: row.id,
    sleeper_username: row.sleeper_username,
    status: row.status,
    created_at: row.created_at,
    note: row.note,
    profiles: Array.isArray(row.profiles)
      ? (row.profiles[0] ?? null)
      : row.profiles,
    teams: Array.isArray(row.teams) ? (row.teams[0] ?? null) : row.teams,
  })) as ClaimReviewRow[];

  const pending = claims.filter((claim) => claim.status === "pending");
  const history = claims.filter((claim) => claim.status !== "pending");

  return (
    <>
      <AppHeader
        title="Team claims"
        description="Approve owners linking Sleeper usernames to teams"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 p-4 md:p-6">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-wide uppercase">
            Pending ({pending.length})
          </h2>
          <ClaimsReviewList claims={pending} />
        </section>
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-wide uppercase">
            History
          </h2>
          <ClaimsReviewList claims={history} />
        </section>
      </main>
    </>
  );
}
