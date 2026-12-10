import { describe, expect, it } from "vitest";

import { buildAavImportDryRun } from "@/lib/import/aav";
import {
  buildContractImportDryRun,
  parseAcquisitionType,
  seasonsFromImportFields,
} from "@/lib/import/contracts";
import { guessColumn, parseCsvText } from "@/lib/import/csv";
import { matchPlayer } from "@/lib/import/match-players";
import { matchTeam, suggestTeamIdForLabel } from "@/lib/import/match-teams";
import { parseMoneyToCents } from "@/lib/import/money";
import {
  buildDefaultTeamLabelMap,
  normalizeTeamLabel,
} from "@/lib/import/spreadsheet-teams";

const players = [
  {
    id: "p1",
    full_name: "Jordan Hale",
    position: "QB" as const,
    nfl_team: "BUF",
    search_name: "jordanhale",
  },
  {
    id: "p2",
    full_name: "Jordan Hale Jr",
    position: "WR" as const,
    nfl_team: "DAL",
    search_name: "jordanhale",
  },
  {
    id: "p3",
    full_name: "Amari Cole",
    position: "RB" as const,
    nfl_team: "SF",
    search_name: "amaricole",
  },
];

const teams = [
  { id: "t1", name: "Midnight Express", sleeper_username: "ownerone" },
  { id: "t2", name: "Gridiron Guild", sleeper_username: "ownertwo" },
];

describe("parseMoneyToCents", () => {
  it("parses dollar strings", () => {
    expect(parseMoneyToCents("$15")).toBe(1500);
    expect(parseMoneyToCents("15.5")).toBe(1550);
    expect(parseMoneyToCents("1,200")).toBe(120000);
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("csv helpers", () => {
  it("parses headers and rows", () => {
    const parsed = parseCsvText("Player,Team,Salary\nJordan Hale,Midnight Express,$12\n");
    expect(parsed.headers).toEqual(["Player", "Team", "Salary"]);
    expect(parsed.rows[0]?.Player).toBe("Jordan Hale");
  });

  it("guesses columns from aliases", () => {
    expect(guessColumn(["Player Name", "Owner"], ["player", "playername"])).toBe(
      "Player Name",
    );
  });
});

describe("matching", () => {
  it("matches player by name + position", () => {
    const result = matchPlayer({
      name: "Jordan Hale",
      position: "QB",
      nflTeam: "BUF",
      players,
    });
    expect(result.status).toBe("exact");
    expect(result.best?.player.id).toBe("p1");
  });

  it("flags ambiguous same-name matches without position", () => {
    const result = matchPlayer({ name: "Jordan Hale", players });
    expect(result.status).toBe("ambiguous");
  });

  it("matches team by username", () => {
    const result = matchTeam({ label: "ownerone", teams });
    expect(result.status).toBe("exact");
    expect(result.best?.id).toBe("t1");
  });

  it("matches spreadsheet team via explicit label map", () => {
    const result = matchTeam({
      label: "K.YARD",
      teams,
      labelToTeamId: { [normalizeTeamLabel("K.YARD")]: "t1" },
    });
    expect(result.status).toBe("exact");
    expect(result.best?.id).toBe("t1");
  });

  it("suggests ownerone for Garganese / K.YARD on local seed teams", () => {
    expect(suggestTeamIdForLabel({ label: "K.YARD", teams })).toBe("t1");
    expect(suggestTeamIdForLabel({ label: "Garganese", teams })).toBe("t1");
    const map = buildDefaultTeamLabelMap({ teams });
    expect(map[normalizeTeamLabel("JSN Vorhees")]).toBe("t2");
  });

  it("prefers team_name over owner when guessing CSV columns", () => {
    expect(
      guessColumn(
        ["owner", "team_name", "player", "salary"],
        ["teamname", "team", "franchise", "teamowner", "owner"],
      ),
    ).toBe("team_name");
  });
});

describe("contract import dry run", () => {
  it("builds seasons from contract year", () => {
    expect(
      seasonsFromImportFields({
        contractYearRaw: "2",
        currentSeason: 2026,
        contractLengthSeasons: 3,
      }),
    ).toEqual({ firstSeason: 2025, lastSeason: 2027 });
  });

  it("parses acquisition types", () => {
    expect(parseAcquisitionType("Free Agent")).toBe("free_agent");
    expect(parseAcquisitionType(null)).toBe("initial_import");
  });

  it("marks ready rows and cross-checks Sleeper rosters", () => {
    const dry = buildContractImportDryRun({
      rows: [
        {
          rowNumber: 2,
          playerName: "Jordan Hale",
          teamLabel: "Midnight Express",
          salaryRaw: "$12",
          contractYearRaw: "1",
          position: "QB",
          nflTeam: "BUF",
        },
        {
          rowNumber: 3,
          playerName: "Amari Cole",
          teamLabel: "ownerone",
          salaryRaw: "8",
          finalSeasonRaw: "2028",
          position: "RB",
        },
      ],
      players,
      teams,
      currentSeason: 2026,
      contractLengthSeasons: 3,
      minimumSalaryCents: 100,
      sleeperPresence: [
        { teamId: "t1", playerIds: ["p1", "p3", "missing"] },
      ],
      playerNamesById: { missing: "Ghost Player" },
    });

    expect(dry.readyCount).toBe(2);
    expect(dry.canConfirm).toBe(true);
    expect(dry.crossCheck.sleeperWithoutImport).toEqual([
      expect.objectContaining({ playerId: "missing" }),
    ]);
  });

  it("blocks ambiguous player matches until override", () => {
    const dry = buildContractImportDryRun({
      rows: [
        {
          rowNumber: 2,
          playerName: "Jordan Hale",
          teamLabel: "Midnight Express",
          salaryRaw: "10",
          contractYearRaw: "1",
        },
      ],
      players,
      teams,
      currentSeason: 2026,
      contractLengthSeasons: 3,
      minimumSalaryCents: 100,
    });
    expect(dry.canConfirm).toBe(false);
    expect(dry.rows[0]?.ready).toBe(false);
  });

  it("uses labelToTeamId so spreadsheet nicknames resolve on seed teams", () => {
    const dry = buildContractImportDryRun({
      rows: [
        {
          rowNumber: 2,
          playerName: "Amari Cole",
          teamLabel: "K.YARD",
          salaryRaw: "44",
          contractYearRaw: "2",
          position: "RB",
        },
      ],
      players,
      teams,
      currentSeason: 2026,
      contractLengthSeasons: 3,
      minimumSalaryCents: 100,
      labelToTeamId: buildDefaultTeamLabelMap({ teams }),
    });
    expect(dry.rows[0]?.ready).toBe(true);
    expect(dry.rows[0]?.teamId).toBe("t1");
    expect(dry.canConfirm).toBe(true);
  });
});

describe("aav import dry run", () => {
  it("requires player match and value", () => {
    const dry = buildAavImportDryRun({
      rows: [
        {
          rowNumber: 2,
          playerName: "Amari Cole",
          position: "RB",
          nflTeam: "SF",
          valueRaw: "22",
        },
      ],
      players,
      minimumSalaryCents: 100,
    });
    expect(dry.canConfirm).toBe(true);
    expect(dry.rows[0]?.valueCents).toBe(2200);
  });
});
