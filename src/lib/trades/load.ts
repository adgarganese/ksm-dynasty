import { createClient } from "@/lib/supabase/server";
import type {
  DraftPick,
  Player,
  TradeReview,
  TradeScenario,
  TradeScenarioAsset,
} from "@/lib/supabase/types";

export type TradeAssetDetail = TradeScenarioAsset & {
  player: Pick<Player, "id" | "full_name" | "position" | "nfl_team"> | null;
  salary_cents: number | null;
  on_ir: boolean | null;
  draft_pick: DraftPick | null;
};

export type TradeScenarioBundle = {
  scenario: TradeScenario;
  assets: TradeAssetDetail[];
  latestReview: TradeReview | null;
};

async function hydrateAssets(
  assets: TradeScenarioAsset[],
): Promise<TradeAssetDetail[]> {
  if (!assets.length) return [];
  const supabase = await createClient();

  const contractIds = [
    ...new Set(
      assets
        .map((a) => a.contract_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const pickIds = [
    ...new Set(
      assets
        .map((a) => a.draft_pick_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [{ data: contracts }, { data: picks }] = await Promise.all([
    contractIds.length
      ? supabase
          .from("contracts")
          .select("id, player_id, salary_cents, on_ir")
          .in("id", contractIds)
      : Promise.resolve({ data: [] as Array<{
          id: string;
          player_id: string;
          salary_cents: number;
          on_ir: boolean;
        }> }),
    pickIds.length
      ? supabase.from("draft_picks").select("*").in("id", pickIds)
      : Promise.resolve({ data: [] as DraftPick[] }),
  ]);

  const playerIds = [...new Set((contracts ?? []).map((c) => c.player_id))];
  const { data: players } = playerIds.length
    ? await supabase
        .from("players")
        .select("id, full_name, position, nfl_team")
        .in("id", playerIds)
    : { data: [] as Pick<Player, "id" | "full_name" | "position" | "nfl_team">[] };

  const playerById = new Map((players ?? []).map((p) => [p.id, p]));
  const contractById = new Map((contracts ?? []).map((c) => [c.id, c]));
  const pickById = new Map((picks ?? []).map((p) => [p.id, p]));

  return assets.map((asset) => {
    const contract = asset.contract_id
      ? (contractById.get(asset.contract_id) ?? null)
      : null;
    return {
      ...asset,
      player: contract ? (playerById.get(contract.player_id) ?? null) : null,
      salary_cents: contract?.salary_cents ?? null,
      on_ir: contract?.on_ir ?? null,
      draft_pick: asset.draft_pick_id
        ? (pickById.get(asset.draft_pick_id) ?? null)
        : null,
    };
  });
}

export async function loadScenarioById(
  id: string,
): Promise<TradeScenarioBundle | null> {
  const supabase = await createClient();
  const { data: scenario } = await supabase
    .from("trade_scenarios")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!scenario) return null;

  const [{ data: assets }, { data: reviews }] = await Promise.all([
    supabase
      .from("trade_scenario_assets")
      .select("*")
      .eq("scenario_id", id)
      .order("created_at"),
    supabase
      .from("trade_reviews")
      .select("*")
      .eq("scenario_id", id)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  return {
    scenario,
    assets: await hydrateAssets(assets ?? []),
    latestReview: reviews?.[0] ?? null,
  };
}

export async function loadScenarioByShareToken(
  token: string,
): Promise<TradeScenarioBundle | null> {
  const supabase = await createClient();
  const { data: scenario } = await supabase
    .from("trade_scenarios")
    .select("*")
    .eq("share_token", token)
    .maybeSingle();
  if (!scenario) return null;
  return loadScenarioById(scenario.id);
}

export async function loadMyTradeScenarios(
  userId: string,
): Promise<
  Array<TradeScenario & { latest_review_status: TradeReview["status"] | null }>
> {
  const supabase = await createClient();
  const { data: scenarios } = await supabase
    .from("trade_scenarios")
    .select("*")
    .eq("created_by", userId)
    .order("updated_at", { ascending: false });
  const rows = scenarios ?? [];
  if (!rows.length) return [];

  const ids = rows.map((s) => s.id);
  const { data: reviews } = await supabase
    .from("trade_reviews")
    .select("*")
    .in("scenario_id", ids)
    .order("created_at", { ascending: false });

  const latestByScenario = new Map<string, TradeReview>();
  for (const review of reviews ?? []) {
    if (!latestByScenario.has(review.scenario_id)) {
      latestByScenario.set(review.scenario_id, review);
    }
  }

  return rows.map((s) => ({
    ...s,
    latest_review_status: latestByScenario.get(s.id)?.status ?? null,
  }));
}

export async function loadPendingTradeReviews(): Promise<
  Array<{
    review: TradeReview;
    scenario: TradeScenario;
    assetCount: number;
  }>
> {
  const supabase = await createClient();
  const { data: reviews } = await supabase
    .from("trade_reviews")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  const pending = reviews ?? [];
  if (!pending.length) return [];

  const scenarioIds = [...new Set(pending.map((r) => r.scenario_id))];
  const [{ data: scenarios }, { data: assets }] = await Promise.all([
    supabase.from("trade_scenarios").select("*").in("id", scenarioIds),
    supabase
      .from("trade_scenario_assets")
      .select("scenario_id")
      .in("scenario_id", scenarioIds),
  ]);

  const scenarioById = new Map((scenarios ?? []).map((s) => [s.id, s]));
  const countByScenario = new Map<string, number>();
  for (const asset of assets ?? []) {
    countByScenario.set(
      asset.scenario_id,
      (countByScenario.get(asset.scenario_id) ?? 0) + 1,
    );
  }

  return pending
    .map((review) => {
      const scenario = scenarioById.get(review.scenario_id);
      if (!scenario) return null;
      return {
        review,
        scenario,
        assetCount: countByScenario.get(scenario.id) ?? 0,
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));
}

export async function countPendingTradeReviews(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("trade_reviews")
    .select("*", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}
