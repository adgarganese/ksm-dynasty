"use client";

import { useMemo, useState, useTransition } from "react";

import {
  confirmContractImportAction,
  dryRunContractImportAction,
  type ImportConfirmState,
  type ImportDryRunState,
} from "@/app/actions/import-contracts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTRACT_COLUMN_ALIASES,
  guessColumn,
  parseCsvText,
} from "@/lib/import/csv";
import type { ContractImportMappedRow } from "@/lib/import/contracts";
import { formatDollarsFromCents } from "@/lib/format";
import type { Team } from "@/lib/supabase/types";

type Step = "upload" | "map" | "review" | "done";

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

export function ImportWizard({
  teams,
  baselineTimestamp,
}: {
  teams: Array<Pick<Team, "id" | "name" | "sleeper_username">>;
  baselineTimestamp: string | null;
}) {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState<string>("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [mapping, setMapping] = useState({
    player: "",
    team: "",
    salary: "",
    contractYear: "",
    finalSeason: "",
    acquisitionType: "",
    position: "",
    nflTeam: "",
  });
  const [overrides, setOverrides] = useState<
    Record<number, { playerId?: string; teamId?: string }>
  >({});
  const [dryRun, setDryRun] = useState<ImportDryRunState["dryRun"]>();
  const [confirmState, setConfirmState] = useState<ImportConfirmState | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [baseline, setBaseline] = useState(() =>
    new Date().toISOString().slice(0, 16),
  );
  const [pending, startTransition] = useTransition();

  const mappedRows: ContractImportMappedRow[] = useMemo(() => {
    return rawRows.map((row, index) => {
      const rowNumber = index + 2;
      const ov = overrides[rowNumber] ?? {};
      return {
        rowNumber,
        playerName: mapping.player ? row[mapping.player] ?? "" : "",
        teamLabel: mapping.team ? row[mapping.team] ?? "" : "",
        salaryRaw: mapping.salary ? row[mapping.salary] ?? "" : "",
        contractYearRaw: mapping.contractYear
          ? row[mapping.contractYear] || null
          : null,
        finalSeasonRaw: mapping.finalSeason
          ? row[mapping.finalSeason] || null
          : null,
        acquisitionRaw: mapping.acquisitionType
          ? row[mapping.acquisitionType] || null
          : null,
        position: mapping.position ? row[mapping.position] || null : null,
        nflTeam: mapping.nflTeam ? row[mapping.nflTeam] || null : null,
        playerIdOverride: ov.playerId || null,
        teamIdOverride: ov.teamId || null,
      };
    });
  }, [rawRows, mapping, overrides]);

  function onFile(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const parsed = parseCsvText(text);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setParseErrors(parsed.errors);
      setMapping({
        player: guessColumn(parsed.headers, [...CONTRACT_COLUMN_ALIASES.player]) ?? "",
        team: guessColumn(parsed.headers, [...CONTRACT_COLUMN_ALIASES.team]) ?? "",
        salary:
          guessColumn(parsed.headers, [...CONTRACT_COLUMN_ALIASES.salary]) ?? "",
        contractYear:
          guessColumn(parsed.headers, [
            ...CONTRACT_COLUMN_ALIASES.contractYear,
          ]) ?? "",
        finalSeason:
          guessColumn(parsed.headers, [
            ...CONTRACT_COLUMN_ALIASES.finalSeason,
          ]) ?? "",
        acquisitionType:
          guessColumn(parsed.headers, [
            ...CONTRACT_COLUMN_ALIASES.acquisitionType,
          ]) ?? "",
        position:
          guessColumn(parsed.headers, [...CONTRACT_COLUMN_ALIASES.position]) ??
          "",
        nflTeam:
          guessColumn(parsed.headers, [...CONTRACT_COLUMN_ALIASES.nflTeam]) ??
          "",
      });
      setStep("map");
    };
    reader.readAsText(file);
  }

  function runDryRun() {
    setError(null);
    if (!mapping.player || !mapping.team || !mapping.salary) {
      setError("Map Player, Team, and Salary at minimum.");
      return;
    }
    if (!mapping.contractYear && !mapping.finalSeason) {
      setError("Map either Contract year or Final season.");
      return;
    }
    startTransition(async () => {
      const result = await dryRunContractImportAction(mappedRows);
      if (result.error) {
        setError(result.error);
        return;
      }
      setDryRun(result.dryRun);
      setStep("review");
    });
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const baselineIso = new Date(baseline).toISOString();
      const result = await confirmContractImportAction({
        rows: mappedRows,
        baselineTimestamp: baselineIso,
        reason,
      });
      setConfirmState(result);
      if (result.error) {
        setError(result.error);
        return;
      }
      setStep("done");
    });
  }

  return (
    <div className="space-y-6">
      {baselineTimestamp ? (
        <Alert>
          <AlertTitle>Baseline already set</AlertTitle>
          <AlertDescription>
            Current baseline:{" "}
            <span className="tabular-nums">
              {new Date(baselineTimestamp).toLocaleString("en-US", {
                timeZone: "America/New_York",
              })}{" "}
              ET
            </span>
            . Confirming another import will overwrite it.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Import error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {step === "upload" ? (
        <div className="space-y-3">
          <p className="text-muted-foreground text-sm">
            Export your contracts spreadsheet to CSV, then upload it here.
            Column headers can vary — you will map them on the next step. Do not
            ask owners for the file until this screen is ready (it is).
          </p>
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
        </div>
      ) : null}

      {step === "map" ? (
        <div className="space-y-4">
          <p className="text-sm">
            File: <span className="font-medium">{fileName}</span> ·{" "}
            <span className="tabular-nums">{rawRows.length}</span> data rows
          </p>
          {parseErrors.length ? (
            <Alert variant="destructive">
              <AlertTitle>CSV parse warnings</AlertTitle>
              <AlertDescription>{parseErrors.slice(0, 5).join(" · ")}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["player", "Player name *"],
                ["team", "Team / owner *"],
                ["salary", "Salary *"],
                ["contractYear", "Contract year (1–3)"],
                ["finalSeason", "Final / expire season"],
                ["acquisitionType", "Acquisition type"],
                ["position", "Position"],
                ["nflTeam", "NFL team"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`map-${key}`}>{label}</Label>
                <select
                  id={`map-${key}`}
                  className={selectClass}
                  value={mapping[key]}
                  onChange={(e) =>
                    setMapping((m) => ({ ...m, [key]: e.target.value }))
                  }
                >
                  <option value="">— not mapped —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={runDryRun} disabled={pending}>
              {pending ? "Matching…" : "Dry run"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep("upload")}
            >
              Back
            </Button>
          </div>
        </div>
      ) : null}

      {step === "review" && dryRun ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge>{dryRun.readyCount} ready</Badge>
            <Badge variant="secondary">{dryRun.blockedCount} blocked</Badge>
            <Badge variant="outline">{dryRun.warningCount} with warnings</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse text-sm">
              <thead>
                <tr className="border-border border-b text-left">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Player</th>
                  <th className="py-2 pr-2">Team</th>
                  <th className="py-2 pr-2">Salary</th>
                  <th className="py-2 pr-2">Seasons</th>
                  <th className="py-2 pr-2">Match</th>
                  <th className="py-2">Overrides</th>
                </tr>
              </thead>
              <tbody>
                {dryRun.rows.map((row) => (
                  <tr key={row.rowNumber} className="border-border border-b align-top">
                    <td className="py-2 pr-2 tabular-nums">{row.rowNumber}</td>
                    <td className="py-2 pr-2">
                      {row.playerName}
                      {!row.ready ? (
                        <div className="text-destructive text-xs">
                          {row.warnings.join(" · ")}
                        </div>
                      ) : row.warnings.length ? (
                        <div className="text-muted-foreground text-xs">
                          {row.warnings.join(" · ")}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2 pr-2">{row.teamLabel}</td>
                    <td className="py-2 pr-2 tabular-nums" data-money>
                      {row.salaryCents != null
                        ? formatDollarsFromCents(row.salaryCents)
                        : "—"}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {row.firstSeason && row.lastSeason
                        ? `${row.firstSeason}–${row.lastSeason}`
                        : "—"}
                    </td>
                    <td className="py-2 pr-2">
                      <Badge
                        variant={row.ready ? "default" : "destructive"}
                      >
                        {row.playerMatchStatus}/{row.teamMatchStatus}
                      </Badge>
                    </td>
                    <td className="space-y-1 py-2">
                      <Input
                        placeholder="Player ID override"
                        className="h-7"
                        defaultValue={overrides[row.rowNumber]?.playerId ?? ""}
                        onBlur={(e) =>
                          setOverrides((o) => ({
                            ...o,
                            [row.rowNumber]: {
                              ...o[row.rowNumber],
                              playerId: e.target.value.trim() || undefined,
                            },
                          }))
                        }
                      />
                      <select
                        className={selectClass}
                        defaultValue={
                          overrides[row.rowNumber]?.teamId ?? row.teamId ?? ""
                        }
                        onChange={(e) =>
                          setOverrides((o) => ({
                            ...o,
                            [row.rowNumber]: {
                              ...o[row.rowNumber],
                              teamId: e.target.value || undefined,
                            },
                          }))
                        }
                      >
                        <option value="">Team override…</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {dryRun.crossCheck.sleeperWithoutImport.length > 0 ? (
            <Alert>
              <AlertTitle>
                On Sleeper roster, missing from import (
                {dryRun.crossCheck.sleeperWithoutImport.length})
              </AlertTitle>
              <AlertDescription>
                {dryRun.crossCheck.sleeperWithoutImport
                  .slice(0, 12)
                  .map(
                    (x) =>
                      `${x.teamName}: ${x.playerName}`,
                  )
                  .join(" · ")}
                {dryRun.crossCheck.sleeperWithoutImport.length > 12
                  ? "…"
                  : ""}
              </AlertDescription>
            </Alert>
          ) : null}

          {dryRun.crossCheck.importNotOnSleeper.length > 0 ? (
            <Alert>
              <AlertTitle>
                In import, not on that Sleeper roster (
                {dryRun.crossCheck.importNotOnSleeper.length})
              </AlertTitle>
              <AlertDescription>
                {dryRun.crossCheck.importNotOnSleeper
                  .slice(0, 12)
                  .map((x) => `row ${x.rowNumber}: ${x.playerName}`)
                  .join(" · ")}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="baseline">Baseline timestamp (local)</Label>
              <Input
                id="baseline"
                type="datetime-local"
                value={baseline}
                onChange={(e) => setBaseline(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                Sync will ignore Sleeper transactions at or before this time.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import_reason">Audit note</Label>
              <Textarea
                id="import_reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                placeholder="Initial contracts import from league spreadsheet"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={confirm}
              disabled={pending || !dryRun.canConfirm || !reason.trim()}
            >
              {pending ? "Importing…" : "Confirm import + set baseline"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={runDryRun}
              disabled={pending}
            >
              Re-run dry run
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep("map")}
            >
              Back to mapping
            </Button>
          </div>
          {!dryRun.canConfirm ? (
            <p className="text-destructive text-sm">
              Fix blocked rows (player/team overrides) before confirming.
            </p>
          ) : null}
        </div>
      ) : null}

      {step === "done" && confirmState?.success ? (
        <Alert>
          <AlertTitle>Import complete</AlertTitle>
          <AlertDescription>
            {confirmState.success}
            {confirmState.baselineTimestamp ? (
              <>
                {" "}
                Baseline:{" "}
                <span className="tabular-nums">
                  {new Date(confirmState.baselineTimestamp).toLocaleString(
                    "en-US",
                    { timeZone: "America/New_York" },
                  )}{" "}
                  ET
                </span>
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
