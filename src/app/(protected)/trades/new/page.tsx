export const instant = false;

import { redirect } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { TradePlanner } from "@/components/trades/trade-planner";
import { getCurrentProfile } from "@/lib/auth/profile";
import {
  loadActiveContractsWithPlayers,
  loadDraftPicks,
  loadLeagueContext,
} from "@/lib/league/load";
import { buildTradePlannerProps } from "@/lib/trades/build-planner-props";

export const metadata = {
  title: "New trade",
};

export default async function NewTradePage() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const ctx = await loadLeagueContext();
  const seasons = [
    ctx.currentSeason,
    ctx.currentSeason + 1,
    ctx.currentSeason + 2,
  ];
  const [contracts, picks] = await Promise.all([
    loadActiveContractsWithPlayers(),
    loadDraftPicks(seasons),
  ]);

  const plannerProps = buildTradePlannerProps({
    ctx,
    contracts,
    picks,
    profile,
    scenario: null,
  });

  return (
    <>
      <AppHeader
        title="New trade"
        description="Pick 2–3 teams, route players and picks, watch before/after caps"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <TradePlanner {...plannerProps} />
      </main>
    </>
  );
}
