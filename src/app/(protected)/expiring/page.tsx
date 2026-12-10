export const instant = false;

import Link from "next/link";

import { DeadlineBanner } from "@/components/expiring/deadline-banner";
import { ExpiringTeamPanel } from "@/components/expiring/expiring-team-panel";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { loadExpiringPageData } from "@/lib/expiring";

export const metadata = {
  title: "Expiring contracts",
};

export default async function ExpiringPage() {
  const profile = await getCurrentProfile();
  const isCommissioner = isCommissionerRole(profile?.role);
  const data = await loadExpiringPageData({
    viewerTeamId: profile?.team_id ?? null,
    isCommissioner,
  });

  return (
    <>
      <AppHeader
        title="Expiring contracts"
        description={`Re-sign or release before the deadline · ${data.upcomingSeason} season`}
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        {data.deadline ? (
          <DeadlineBanner
            daysRemaining={data.deadline.daysRemaining}
            deadlineIso={data.deadline.deadline.toISOString()}
            timeZone={data.ctx.settings?.league_timezone ?? "America/New_York"}
            month={data.ctx.settings?.expiring_decision_month ?? 8}
            day={data.ctx.settings?.expiring_decision_day ?? 15}
          />
        ) : null}

        {isCommissioner ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/commissioner/league-year">Start new league year</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/commissioner/august-15">August 15 processing</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/commissioner/aav">Upload AAV CSV</Link>
            </Button>
          </div>
        ) : null}

        {!data.groups.length ? (
          <div className="border-border bg-card rounded-xl border p-5">
            <p className="text-sm font-medium">No pending expiring contracts</p>
            <p className="text-muted-foreground mt-1 text-sm">
              After the commissioner runs{" "}
              <span className="text-foreground">Start New League Year</span>,
              contracts that just finished their third season appear here for
              re-sign / release decisions.
            </p>
            {isCommissioner ? (
              <Button asChild className="mt-3" size="sm">
                <Link href="/commissioner/league-year">Open league year wizard</Link>
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-muted-foreground text-sm">
              {data.pendingDecisionCount} still pending · default is re-sign at
              AAV (or $1 if AAV is missing). Drag or use arrows to set August 15
              priority.
            </p>
            {data.groups.map((group) => (
              <ExpiringTeamPanel
                key={group.team.id}
                group={group}
                upcomingSeason={data.upcomingSeason}
              />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
