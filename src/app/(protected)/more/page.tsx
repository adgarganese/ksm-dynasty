export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { EmailPreferencesForm } from "@/components/notifications/email-preferences-form";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getEmailTransportMode } from "@/lib/email";
import { isCommissionerRole } from "@/lib/auth/permissions";

export const metadata = {
  title: "More",
};

export default async function MorePage() {
  const profile = await getCurrentProfile();
  const emailMode = getEmailTransportMode();

  return (
    <>
      <AppHeader
        title="More"
        description="Rules, settings, and commissioner tools"
      />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card space-y-3 rounded-xl border p-5">
          <h2 className="text-sm font-semibold">Account</h2>
          <p className="text-muted-foreground text-sm">
            Signed in as{" "}
            <span className="text-foreground font-medium">
              {profile?.email ?? "unknown"}
            </span>{" "}
            ({profile?.role ?? "owner"}).
          </p>
          {!profile?.team_id ? (
            <Button asChild variant="outline">
              <Link href="/claim">Claim your team</Link>
            </Button>
          ) : null}
        </section>

        {profile ? (
          <section className="border-border bg-card space-y-3 rounded-xl border p-5">
            <h2 className="text-sm font-semibold">Email notifications</h2>
            <p className="text-muted-foreground text-xs">
              Outbound mail mode:{" "}
              <span className="text-foreground font-medium tabular-nums">
                {emailMode === "dry_run" ? "dry-run (logged only)" : "Gmail"}
              </span>
              . Set <code className="text-foreground">GMAIL_USER</code> +{" "}
              <code className="text-foreground">GMAIL_APP_PASSWORD</code> and
              turn off <code className="text-foreground">EMAIL_DRY_RUN</code> to
              send for real.
            </p>
            <EmailPreferencesForm
              emailTrades={profile.email_trades ?? true}
              emailExpiring={profile.email_expiring ?? true}
              emailDiscrepancies={profile.email_discrepancies ?? true}
              isCommissioner={isCommissionerRole(profile.role)}
            />
          </section>
        ) : null}

        <section className="border-border bg-card space-y-3 rounded-xl border p-5">
          <h2 className="text-sm font-semibold">League</h2>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/expiring">Expiring contracts</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/trades">Trades</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/transactions">Transactions</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/draft-picks">Draft picks</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/audit">Audit log</Link>
              </Button>
            </div>
        </section>

        {profile?.role === "commissioner" ? (
          <section className="border-border bg-card space-y-3 rounded-xl border p-5">
            <h2 className="text-sm font-semibold">Commissioner</h2>
            <p className="text-muted-foreground text-sm">
              Settings, contracts, imports, sync, claims, violations, trade
              review, Start New League Year, and August 15 processing.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/commissioner/settings">League settings</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/contracts">Contract editor</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/rookie-scale">Rookie scale</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/import">Import contracts</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/aav">AAV upload</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/violations">Violations</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/league-year">Start new league year</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/august-15">August 15 processing</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/sync">Sleeper sync</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/claims">Team claims</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/trades">Trade review</Link>
              </Button>
            </div>
          </section>
        ) : (
          <section className="border-border bg-card rounded-xl border p-5">
            <p className="text-muted-foreground text-sm">
              League rules and more tools will appear here as later phases ship.
            </p>
          </section>
        )}
      </main>
    </>
  );
}
