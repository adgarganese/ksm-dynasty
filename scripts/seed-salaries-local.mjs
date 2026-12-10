#!/usr/bin/env node
/**
 * Local-only: rename seed teams to spreadsheet nicknames, import
 * data/ksm-salaries-long.csv contracts, queue unresolved players.
 *
 * Usage (from repo root, with .env.local filled in):
 *   npm run seed:salaries
 *   npm run seed:salaries -- --dry-run
 *   npm run seed:salaries -- --link-email=garganese187@gmail.com
 *
 * NEVER run against a production Supabase project.
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const SPREADSHEET_TEAMS = [
  { owner: "Garganese", teamName: "K.YARD", username: "ownerone", seedName: "Midnight Express" },
  { owner: "Beye", teamName: "JSN Vorhees", username: "ownertwo", seedName: "Gridiron Guild" },
  { owner: "Bessette", teamName: "Laces Out", username: "ownerthree", seedName: "Cap Crushers" },
  { owner: "Boudreau", teamName: "Average Joe's", username: "ownerfour", seedName: "Salary Snipers" },
  { owner: "Cote", teamName: "Boutte-tang", username: "ownerfive", seedName: "Dynasty Dogs" },
  { owner: "Delmonico", teamName: "Bad Bowers Movement", username: "ownersix", seedName: "Waiver Warriors" },
  { owner: "McShane", teamName: "Deport the Competition", username: "ownerseven", seedName: "Trade Titans" },
  { owner: "Moore", teamName: "Empire In the Making", username: "ownereight", seedName: "Rookie Royals" },
  { owner: "Murphy", teamName: "PMQ2x", username: "ownernine", seedName: "Flex Factory" },
  { owner: "Rossi", teamName: "Your Sisters Azz", username: "ownerten", seedName: "IR Island" },
  { owner: "Wilson", teamName: "Wadd Sqaud", username: "ownereleven", seedName: "PPR Pacers" },
  { owner: "Winpenny", teamName: "Team Fantasyfatigue", username: "ownertwelve", seedName: "Commissioner Club" },
];

function loadEnvLocal() {
  const path = resolve(root, ".env.local");
  if (!existsSync(path)) {
    throw new Error("Missing .env.local — copy .env.example and fill Supabase keys.");
  }
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function norm(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/gi, " ")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function parseArgs(argv) {
  const out = { dryRun: false, linkEmail: null, csv: resolve(root, "data/ksm-salaries-long.csv") };
  for (const arg of argv) {
    if (arg === "--dry-run") out.dryRun = true;
    else if (arg.startsWith("--link-email=")) out.linkEmail = arg.slice("--link-email=".length).trim().toLowerCase();
    else if (arg.startsWith("--csv=")) out.csv = resolve(root, arg.slice("--csv=".length));
  }
  return out;
}

function parseMoneyToCents(raw) {
  const cleaned = String(raw ?? "").replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** PostgREST / Supabase JS default max rows per request. */
const SUPABASE_PAGE_SIZE = 1000;

function matchPlayer(name, players) {
  const needle = norm(name);
  if (!needle) return null;
  const scored = [];
  for (const p of players) {
    const search = norm(p.search_name || p.full_name);
    if (!search) continue;
    let score = 0;
    if (search === needle) score = 100;
    else if (search.startsWith(needle) || needle.startsWith(search)) score = 70;
    else if (search.includes(needle) || needle.includes(search)) score = 50;
    else continue;
    scored.push({ player: p, score });
  }
  scored.sort((a, b) => b.score - a.score || a.player.full_name.localeCompare(b.player.full_name));
  const best = scored[0];
  const second = scored[1];
  if (!best || best.score < 70) return null;
  if (second && best.score - second.score < 15) return null;
  return best.player;
}

/** Page through all players until exhausted (avoids the default 1000-row cap). */
async function fetchAllPlayers(admin) {
  const players = [];
  let from = 0;
  for (;;) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await admin
      .from("players")
      .select("id, full_name, position, nfl_team, search_name")
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    players.push(...page);
    if (page.length < SUPABASE_PAGE_SIZE) break;
    from += SUPABASE_PAGE_SIZE;
  }
  return players;
}

async function main() {
  loadEnvLocal();
  const args = parseArgs(process.argv.slice(2));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }

  const leagueNameHint = process.env.FORCE_SALARY_SEED === "1";
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: settings, error: settingsError } = await admin
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (settingsError) throw new Error(settingsError.message);
  if (!settings) throw new Error("No league_settings row — run migrations + phase3_local.sql first.");

  if (
    settings.sleeper_league_id &&
    !leagueNameHint &&
    !String(settings.league_name ?? "").toLowerCase().includes("local")
  ) {
    throw new Error(
      `Refusing to seed: sleeper_league_id is set and league_name does not look local (${settings.league_name}). ` +
        `Use the commissioner Import UI for the real league, or set FORCE_SALARY_SEED=1 only on a throwaway DB.`,
    );
  }

  const { data: season, error: seasonError } = await admin
    .from("seasons")
    .select("*")
    .eq("is_current", true)
    .maybeSingle();
  if (seasonError) throw new Error(seasonError.message);
  if (!season) throw new Error("No current season.");

  const { data: teams, error: teamsError } = await admin
    .from("teams")
    .select("id, name, sleeper_username");
  if (teamsError) throw new Error(teamsError.message);

  console.log(`Teams in DB: ${(teams ?? []).length}`);
  console.log(`CSV: ${args.csv}`);
  console.log(args.dryRun ? "Mode: dry-run (no writes)" : "Mode: write");

  const renamePlan = [];
  for (const sheet of SPREADSHEET_TEAMS) {
    const team = (teams ?? []).find(
      (t) =>
        t.sleeper_username?.toLowerCase() === sheet.username ||
        norm(t.name) === norm(sheet.seedName) ||
        norm(t.name) === norm(sheet.teamName),
    );
    if (!team) {
      console.warn(`  ! missing site team for ${sheet.teamName} (@${sheet.username})`);
      continue;
    }
    renamePlan.push({ team, sheet });
    if (team.name !== sheet.teamName) {
      console.log(`  rename ${team.name} → ${sheet.teamName} (@${sheet.username})`);
    }
  }

  if (renamePlan.length !== 12) {
    throw new Error(`Expected 12 mapped teams, found ${renamePlan.length}. Run phase3_local.sql first.`);
  }

  const teamBySheetName = new Map();
  for (const { team, sheet } of renamePlan) {
    teamBySheetName.set(norm(sheet.teamName), team.id);
    teamBySheetName.set(norm(sheet.owner), team.id);
  }

  const csvText = readFileSync(args.csv, "utf8");
  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
    transform: (v) => (typeof v === "string" ? v.trim() : v),
  });
  const rows = (parsed.data ?? []).filter((row) =>
    Object.values(row).some((v) => String(v ?? "").trim().length > 0),
  );
  console.log(`CSV rows: ${rows.length}`);

  const players = await fetchAllPlayers(admin);
  console.log(`Players in DB: ${players.length}`);
  if (players.length < 100) {
    console.warn(
      "  ! Player DB looks thin. Prefer: npm run dev → More → Sleeper sync → Refresh player DB, then re-run.",
    );
  }

  const contractLength = settings.contract_length_seasons ?? 3;
  const minSalary = settings.minimum_salary_cents ?? 100;
  const currentSeason = season.season;
  const ready = [];
  const unresolved = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 2;
    const playerName = row.player ?? row.Player ?? "";
    const teamName = row.team_name ?? row.team ?? row.Team ?? "";
    const salaryCents = parseMoneyToCents(row.salary ?? row.Salary);
    const contractYear = Number(row.contract_year ?? row.contractYear ?? "");
    const acquisition = (row.acquisition_type ?? "initial_import").trim() || "initial_import";

    const teamId = teamBySheetName.get(norm(teamName));
    const player = matchPlayer(playerName, players);
    const warnings = [];
    if (!teamId) warnings.push("team unmatched");
    if (!player) warnings.push("player unmatched");
    if (salaryCents == null) warnings.push("bad salary");
    if (!Number.isInteger(contractYear) || contractYear < 1 || contractYear > contractLength) {
      warnings.push("bad contract year");
    }

    if (warnings.length || !teamId || !player || salaryCents == null) {
      unresolved.push({
        rowNumber,
        playerName,
        teamName,
        warnings,
        teamId: teamId ?? null,
        playerId: player?.id ?? null,
      });
      continue;
    }

    const firstSeason = currentSeason - (contractYear - 1);
    ready.push({
      player_id: player.id,
      team_id: teamId,
      salary_cents: Math.max(salaryCents, minSalary),
      first_season: firstSeason,
      last_season: firstSeason + contractLength - 1,
      acquisition_type: acquisition,
      status: "active",
      notes: `seed-salaries-local row ${rowNumber}`,
    });
  }

  console.log(`Ready contracts: ${ready.length}`);
  console.log(`Unresolved: ${unresolved.length}`);
  if (unresolved.length) {
    console.log(
      "  sample unresolved:",
      unresolved.slice(0, 8).map((u) => `${u.playerName} (${u.warnings.join(",")})`).join(" · "),
    );
  }

  if (args.dryRun) {
    console.log("Dry run complete — no database writes.");
    return;
  }

  for (const { team, sheet } of renamePlan) {
    if (team.name === sheet.teamName) continue;
    const { error } = await admin.from("teams").update({ name: sheet.teamName }).eq("id", team.id);
    if (error) throw new Error(error.message);
  }

  const { error: releaseError } = await admin
    .from("contracts")
    .update({ status: "released", notes: "Replaced by seed-salaries-local" })
    .eq("status", "active");
  if (releaseError) throw new Error(releaseError.message);

  // Insert in chunks
  const chunkSize = 100;
  let created = 0;
  for (let i = 0; i < ready.length; i += chunkSize) {
    const chunk = ready.slice(i, i + chunkSize);
    const { data, error } = await admin.from("contracts").insert(chunk).select("id");
    if (error) throw new Error(error.message);
    created += data?.length ?? chunk.length;
  }

  if (unresolved.length) {
    const discrepancyRows = unresolved.map((u) => ({
      team_id: u.teamId,
      player_id: u.playerId,
      status: "open",
      kind: "import_unresolved_player",
      suggested_fix:
        "Refresh player DB / fix name, then re-run seed or use Import contracts overrides.",
      details: {
        row_number: u.rowNumber,
        player_name: u.playerName,
        team_label: u.teamName,
        warnings: u.warnings,
        source: "seed-salaries-local",
      },
    }));
    for (let i = 0; i < discrepancyRows.length; i += chunkSize) {
      const chunk = discrepancyRows.slice(i, i + chunkSize);
      const { error } = await admin.from("discrepancies").insert(chunk);
      if (error) throw new Error(error.message);
    }
  }

  const baseline = new Date().toISOString();
  const { error: baselineError } = await admin
    .from("league_settings")
    .update({ baseline_timestamp: baseline })
    .eq("id", settings.id);
  if (baselineError) throw new Error(baselineError.message);

  if (args.linkEmail) {
    const andrew = renamePlan.find((p) => p.sheet.owner === "Garganese");
    if (!andrew) throw new Error("Andrew team missing from map.");
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, email, team_id")
      .ilike("email", args.linkEmail)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) {
      console.warn(`No profile for ${args.linkEmail} — sign up first, then re-run with --link-email.`);
    } else {
      // Clear anyone else on K.YARD
      await admin.from("profiles").update({ team_id: null }).eq("team_id", andrew.team.id);
      const { error: linkError } = await admin
        .from("profiles")
        .update({ team_id: andrew.team.id })
        .eq("id", profile.id);
      if (linkError) throw new Error(linkError.message);
      console.log(`Linked ${profile.email} → ${andrew.sheet.teamName} (@${andrew.sheet.username})`);
    }
  }

  console.log(`Done. Created ${created} contracts, queued ${unresolved.length}, baseline ${baseline}`);
  console.log("Andrew: claim/keep @ownerone for K.YARD. Unlink Midnight Express first only if still linked under the old name without rename.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
