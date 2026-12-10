export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { MyTradesList } from "@/components/trades/my-trades-list";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { loadLeagueContext } from "@/lib/league/load";
import {
  countPendingTradeReviews,
  loadMyTradeScenarios,
} from "@/lib/trades/load";

export const metadata = {
  title: "Trades",
};

export default async function TradesPage() {
  const profile = await getCurrentProfile();
  const ctx = await loadLeagueContext();
  const scenarios = profile
    ? await loadMyTradeScenarios(profile.id)
    : [];
  const teamNames = new Map(ctx.teams.map((t) => [t.id, t.name]));
  const pendingReviews =
    profile && isCommissionerRole(profile.role)
      ? await countPendingTradeReviews()
      : 0;

  return (
    <>
      <AppHeader
        title="Trades"
        description="Plan 2–3 team trades with live cap math — Sleeper still executes"
        trailing={
          <div className="flex flex-wrap gap-2">
            {pendingReviews > 0 ? (
              <Button asChild variant="secondary" size="sm">
                <Link href="/commissioner/trades">
                  Review queue ({pendingReviews})
                </Link>
              </Button>
            ) : isCommissionerRole(profile?.role) ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/commissioner/trades">Review queue</Link>
              </Button>
            ) : null}
            <Button asChild size="sm">
              <Link href="/trades/new">New trade</Link>
            </Button>
          </div>
        }
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold tracking-tight">My Trades</h2>
          <MyTradesList scenarios={scenarios} teamNames={teamNames} />
        </section>
      </main>
    </>
  );
}
