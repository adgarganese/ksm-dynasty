export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { TradeReviewQueue } from "@/components/trades/trade-review-queue";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { loadLeagueContext } from "@/lib/league/load";
import { loadPendingTradeReviews } from "@/lib/trades/load";

export const metadata = {
  title: "Trade review",
};

export default async function CommissionerTradesPage() {
  const profile = await getCurrentProfile();
  if (!profile || !isCommissionerRole(profile.role)) {
    redirect("/trades");
  }

  const [ctx, items] = await Promise.all([
    loadLeagueContext(),
    loadPendingTradeReviews(),
  ]);
  const teamNames = new Map(ctx.teams.map((t) => [t.id, t.name]));

  return (
    <>
      <AppHeader
        title="Trade review queue"
        description="Approve or flag planned trades for cap compliance — owners still execute in Sleeper"
        trailing={
          <Button asChild variant="outline" size="sm">
            <Link href="/trades">My Trades</Link>
          </Button>
        }
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <TradeReviewQueue items={items} teamNames={teamNames} />
      </main>
    </>
  );
}
