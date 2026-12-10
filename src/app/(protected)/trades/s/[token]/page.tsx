export const instant = false;

import { notFound, redirect } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { TradePlanner } from "@/components/trades/trade-planner";
import { getCurrentProfile } from "@/lib/auth/profile";
import {
  loadActiveContractsWithPlayers,
  loadDraftPicks,
  loadLeagueContext,
} from "@/lib/league/load";
import { buildTradePlannerProps } from "@/lib/trades/build-planner-props";
import { loadScenarioByShareToken } from "@/lib/trades/load";

export const metadata = {
  title: "Shared trade",
};

export default async function SharedTradePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const bundle = await loadScenarioByShareToken(token);
  if (!bundle) notFound();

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
    scenario: bundle,
  });

  return (
    <>
      <AppHeader
        title={bundle.scenario.title?.trim() || "Shared trade"}
        description="Share link — any approved league member can open this scenario"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <TradePlanner {...plannerProps} />
      </main>
    </>
  );
}
