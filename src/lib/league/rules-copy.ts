import { formatDollarsFromCents } from "@/lib/format";
import { acquisitionLabel } from "@/lib/league/labels";
import type { AcquisitionType, LeagueSettings } from "@/lib/supabase/types";

/** Fixed starting lineup — not stored in league_settings (see DECISIONS). */
export const LEAGUE_STARTING_LINEUP =
  "QB, RB, RB, WR, WR, WR, TE, FLEX, FLEX (no K, no DEF)";

export type RulesSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
};

export type RulesDocumentModel = {
  leagueName: string;
  updatedHint: string;
  sections: RulesSection[];
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function monthName(month: number): string {
  return MONTH_NAMES[Math.min(11, Math.max(0, month - 1))] ?? `Month ${month}`;
}

function formatDeadline(month: number, day: number): string {
  return `${monthName(month)} ${day}`;
}

function deadCapTypeList(types: AcquisitionType[]): string {
  if (!types.length) return "no acquisition types (effectively off)";
  return types.map((t) => acquisitionLabel(t).toLowerCase()).join(", ");
}

/**
 * Build the public league-rules document from live settings.
 * Commissioner edits on /commissioner/settings flow through here automatically.
 */
export function buildRulesDocument(
  settings: LeagueSettings | null | undefined,
): RulesDocumentModel {
  const leagueName = settings?.league_name?.trim() || "Kon Su Ming Dynasty";
  const teamCount = settings?.team_count ?? 12;
  const scoring = settings?.scoring?.trim() || "PPR";
  const rosterSize = settings?.roster_size ?? 28;
  const irSpots = settings?.ir_spots ?? 6;
  const salaryCap = formatDollarsFromCents(settings?.salary_cap_cents ?? 35_000);
  const contractYears = settings?.contract_length_seasons ?? 3;
  const minSalary = formatDollarsFromCents(
    settings?.minimum_salary_cents ?? 100,
  );
  const deadThreshold = formatDollarsFromCents(
    settings?.dead_cap_threshold_cents ?? 1_000,
  );
  const deadPct = settings?.dead_cap_percentage ?? 50;
  const deadTypes = settings?.dead_cap_acquisition_types ?? ["free_agent"];
  const deadline = formatDeadline(
    settings?.expiring_decision_month ?? 8,
    settings?.expiring_decision_day ?? 15,
  );
  const pickWindow = settings?.draft_pick_window_seasons ?? 3;
  const rookieRounds = settings?.rookie_draft_rounds ?? 5;
  const timeZone = settings?.league_timezone?.trim() || "America/New_York";

  const sections: RulesSection[] = [
    {
      id: "overview",
      title: "How this companion works",
      paragraphs: [
        `${leagueName} is a ${teamCount}-team dynasty league that plays on Sleeper (${scoring} scoring). This site never writes to Sleeper. Sleeper stays the source of truth for rosters, drafts, matchups, waivers, and trades. We add the money layer: salaries, contracts, cap space, dead cap, and compliance warnings.`,
        `Starting lineup: ${LEAGUE_STARTING_LINEUP}. Active roster max is ${rosterSize}; IR max is ${irSpots}. There is no taxi squad. League times are shown in ${timeZone}.`,
      ],
    },
    {
      id: "salary-cap",
      title: "Salary cap",
      paragraphs: [
        `The hard salary cap is ${salaryCap} per team for the current season. Cap used equals every active and IR contract that covers that season, plus any dead-cap charges for that season. Cap space is ${salaryCap} minus cap used.`,
        "A team is over the cap when current-season cap used is greater than the hard cap. The site flags violations and notifies the owner and commissioner; it does not block anything in Sleeper. Future seasons show committed money on the 3-year outlook.",
      ],
      bullets: [
        "There is no separate FAAB budget. A winning Sleeper bid becomes the player’s salary and counts against the cap.",
        `The free-agent bid helper never suggests less than ${minSalary}, and never more than your current empty cap space.`,
        "IR players count against the cap the same as active roster players.",
      ],
    },
    {
      id: "contracts",
      title: "Contracts",
      paragraphs: [
        `Every contract is ${contractYears} seasons at a flat salary (no yearly raises). Minimum salary is ${minSalary}.`,
        "Year 1 is the season the player was acquired for: an in-season pickup starts that season; an offseason pickup (including the rookie draft) starts the upcoming season. We show progress as “Year X of 3” and “Expires after [season].”",
      ],
      bullets: [
        "Free agent / waiver: winning FAAB bid (or $0 / missing bid → minimum salary).",
        "Rookie draft: salary from the rookie scale for that slot.",
        "AAV re-sign: FantasyPros average auction value from the commissioner’s CSV (missing or $0 → minimum salary).",
        "Initial import / commissioner adjustment: set during import or manual edit.",
        "Acquisition type travels with the player when traded.",
      ],
    },
    {
      id: "dead-cap",
      title: "Cutting players and dead cap",
      paragraphs: [
        "When a player is dropped in Sleeper, the contract ends for that team. Dead cap is charged only when every condition below is true.",
      ],
      bullets: [
        "The league is in the IN_SEASON phase.",
        `The contract’s acquisition type is one of: ${deadCapTypeList(deadTypes)}.`,
        `The salary is at least ${deadThreshold}.`,
        `Dead cap = ${deadPct}% of that season’s salary, charged to the dropping team for the current season only. It clears when the next league year starts.`,
        "Offseason cuts carry no penalty. If another team later picks the player up, they get a brand-new contract; the original dead cap is unchanged.",
      ],
    },
    {
      id: "rookie-scale",
      title: "Rookie draft and scale",
      paragraphs: [
        `The rookie draft is ${rookieRounds} rounds. Rounds 1–2 use per-pick salaries (1.01–2.${teamCount}); rounds 3–${rookieRounds} use one flat salary per round. The commissioner edits the scale; until values are filled in, the site shows a “Rookie scale not set” warning and pick salary ranges where possible.`,
        `We track draft picks for a rolling ${pickWindow}-season window (current season plus the next ${Math.max(0, pickWindow - 1)}). Traded picks keep their original owner for labeling and use the current owner for who holds the pick.`,
      ],
    },
    {
      id: "expiring",
      title: "Expiring contracts",
      paragraphs: [
        `When the commissioner starts a new league year, contracts whose final season just ended become expiring / pending. New salary is the player’s AAV (minimum ${minSalary}) once the AAV CSV is uploaded; until then we show “AAV pending.”`,
        `Before the ${deadline} deadline each year, owners choose Re-sign (default), Release (also drop in Sleeper), or Trade the pending player. Owners can set a priority order for who gets re-signed first if cap room is tight.`,
      ],
      bullets: [
        `On ${deadline}, still-pending players are auto re-signed if the team has upcoming-season room, processed in priority order (or highest AAV first if no order is set). Anyone who does not fit is released.`,
        "Released players must still be dropped in Sleeper; the site reminds the owner and commissioner.",
      ],
    },
    {
      id: "trades",
      title: "Trades",
      paragraphs: [
        "A traded player keeps salary, years remaining, and acquisition type exactly as they are. Draft picks move with Sleeper traded-pick data. Multi-team trades are allowed in the league; the planner UI supports planning 2–3 teams at a time.",
        "Teams should be under the cap to make trades, but this site never blocks a Sleeper trade. Use the trade tool to model before/after cap and roster counts, save/share a scenario, and optionally submit it for commissioner cap review. After approval, complete the trade in Sleeper; sync will match it. Trades do not need to balance financially because teams can cut or trade again afterward.",
      ],
    },
    {
      id: "compliance",
      title: "Compliance and notifications",
      paragraphs: [
        "After every sync and every commissioner edit, we recompute caps and roster counts. Going over the cap, over the active roster limit, or over IR creates a violation, emails the owner and commissioner once when it opens and once when it resolves, and shows in-app alerts. Enforcement stays with the league; the site only reports.",
      ],
    },
  ];

  return {
    leagueName,
    updatedHint:
      "Values on this page come from live league settings. When the commissioner changes a setting, this page updates automatically.",
    sections,
  };
}
