export const instant = false;

import { PlayersBrowser } from "@/components/league/players-browser";
import { AppHeader } from "@/components/layout/app-header";
import { getCurrentProfile } from "@/lib/auth/profile";
import { loadLeagueContext } from "@/lib/league/load";
import {
  capAfterPickupCents,
  contractYearOf,
  freeAgentBidHelper,
  teamCapSnapshot,
  threeYearOutlook,
} from "@/lib/rules";
import { createClient } from "@/lib/supabase/server";
import type { PlayerPosition } from "@/lib/supabase/types";

export const metadata = {
  title: "Players",
};

export default async function PlayersPage() {
  const profile = await getCurrentProfile();
  const ctx = await loadLeagueContext();
  const supabase = await createClient();

  const [{ data: players }, { data: aavRows }] = await Promise.all([
    supabase
      .from("players")
      .select("id, full_name, position, nfl_team, status")
      .order("full_name")
      .limit(4000),
    supabase
      .from("aav_values")
      .select("player_id, value_cents")
      .eq("season", ctx.currentSeason),
  ]);

  const aavByPlayer = new Map(
    (aavRows ?? []).map((r) => [r.player_id, r.value_cents]),
  );
  const teamById = new Map(ctx.teams.map((t) => [t.id, t]));
  const activeByPlayer = new Map(
    ctx.contracts.map((c) => [c.player_id, c] as const),
  );

  const rows = (players ?? []).map((p) => {
    const contract = activeByPlayer.get(p.id);
    const team = contract ? teamById.get(contract.team_id) : null;
    const year = contract
      ? contractYearOf(
          {
            firstSeason: contract.first_season,
            lastSeason: contract.last_season,
          },
          ctx.currentSeason,
        )
      : null;
    return {
      id: p.id,
      fullName: p.full_name,
      position: (p.position as PlayerPosition | null) ?? null,
      nflTeam: p.nfl_team,
      status: p.status,
      rostered: Boolean(contract),
      teamId: contract?.team_id ?? null,
      teamName: team?.name ?? null,
      salaryCents: contract?.salary_cents ?? null,
      acquisitionType: contract?.acquisition_type ?? null,
      contractLabel:
        year != null
          ? `Year ${year} of 3 · thru ${contract!.last_season}`
          : null,
      aavCents: aavByPlayer.get(p.id) ?? null,
    };
  });

  let bidHelper = null;
  let viewerTeamName: string | null = null;
  let outlookAfterMax: { season: number; spaceCents: number }[] | null = null;

  if (profile?.team_id) {
    const team = teamById.get(profile.team_id);
    viewerTeamName = team?.name ?? "Your team";
    const snap = teamCapSnapshot({
      teamId: profile.team_id,
      season: ctx.currentSeason,
      contracts: ctx.contractInputs,
      deadCap: ctx.deadCapEntries,
      settings: ctx.capSettings,
    });
    const openSpots = Math.max(
      0,
      ctx.capSettings.maxActiveRoster - snap.activeCount,
    );
    bidHelper = freeAgentBidHelper({
      capSpaceCents: snap.capSpaceCents,
      openRosterSpots: openSpots,
      settings: ctx.capSettings,
    });
    if (bidHelper.canBid) {
      const outlook = threeYearOutlook({
        teamId: profile.team_id,
        currentSeason: ctx.currentSeason,
        contracts: ctx.contractInputs,
        deadCap: ctx.deadCapEntries,
        settings: ctx.capSettings,
      });
      outlookAfterMax = outlook.map((o, idx) => {
        // New FA contract covers current + next 2 from year-one rules; for
        // display after max bid, subtract salary from each covered season.
        const space =
          idx === 0
            ? capAfterPickupCents({
                capSpaceCents: o.capSpaceCents,
                bidCents: bidHelper!.maxBidCents,
                settings: ctx.capSettings,
              })
            : o.capSpaceCents - bidHelper!.maxBidCents;
        return { season: o.season, spaceCents: space };
      });
    }
  }

  return (
    <>
      <AppHeader
        title="Players"
        description="Search rostered players and free agents"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <PlayersBrowser
          rows={rows}
          bidHelper={bidHelper}
          viewerTeamName={viewerTeamName}
          outlookAfterMax={outlookAfterMax}
          deadCapThresholdCents={ctx.capSettings.deadCapThresholdCents}
        />
      </main>
    </>
  );
}
