"use client";

import { useMemo, useState, useTransition } from "react";

import {
  confirmAavImportAction,
  dryRunAavImportAction,
  type AavConfirmState,
} from "@/app/actions/aav";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AAV_COLUMN_ALIASES,
  guessColumn,
  parseCsvText,
} from "@/lib/import/csv";
import type { AavImportMappedRow } from "@/lib/import/aav";
import { formatDollarsFromCents } from "@/lib/format";
import type { AavUpload } from "@/lib/supabase/types";

type Step = "upload" | "map" | "review" | "done";

const selectClass =
  "border-input bg-transparent focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-3";

export function AavWizard({
  currentSeason,
  uploads,
}: {
  currentSeason: number;
  uploads: AavUpload[];
}) {
  const [step, setStep] = useState<Step>("upload");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState({
    player: "",
    position: "",
    nflTeam: "",
    value: "",
  });
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [season, setSeason] = useState(currentSeason);
  const [dryRun, setDryRun] =
    useState<Awaited<ReturnType<typeof dryRunAavImportAction>>["dryRun"]>();
  const [confirmState, setConfirmState] = useState<AavConfirmState | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  const mappedRows: AavImportMappedRow[] = useMemo(
    () =>
      rawRows.map((row, index) => {
        const rowNumber = index + 2;
        return {
          rowNumber,
          playerName: mapping.player ? row[mapping.player] ?? "" : "",
          position: mapping.position ? row[mapping.position] || null : null,
          nflTeam: mapping.nflTeam ? row[mapping.nflTeam] || null : null,
          valueRaw: mapping.value ? row[mapping.value] ?? "" : "",
          playerIdOverride: overrides[rowNumber] || null,
        };
      }),
    [rawRows, mapping, overrides],
  );

  function onFile(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvText(String(reader.result ?? ""));
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping({
        player:
          guessColumn(parsed.headers, [...AAV_COLUMN_ALIASES.player]) ?? "",
        position:
          guessColumn(parsed.headers, [...AAV_COLUMN_ALIASES.position]) ?? "",
        nflTeam:
          guessColumn(parsed.headers, [...AAV_COLUMN_ALIASES.nflTeam]) ?? "",
        value: guessColumn(parsed.headers, [...AAV_COLUMN_ALIASES.value]) ?? "",
      });
      setStep("map");
    };
    reader.readAsText(file);
  }

  function runDryRun() {
    setError(null);
    if (!mapping.player || !mapping.value) {
      setError("Map Player and Value at minimum.");
      return;
    }
    startTransition(async () => {
      const result = await dryRunAavImportAction(mappedRows);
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
      const result = await confirmAavImportAction({
        rows: mappedRows,
        season,
        fileName,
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
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>AAV upload error</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Previous uploads</h2>
        {uploads.length === 0 ? (
          <p className="text-muted-foreground text-sm">No AAV uploads yet.</p>
        ) : (
          <ul className="divide-border divide-y text-sm">
            {uploads.map((u) => (
              <li key={u.id} className="flex flex-wrap gap-2 py-2">
                <Badge variant="secondary">{u.season}</Badge>
                <span>{u.file_name ?? "upload"}</span>
                <span className="text-muted-foreground tabular-nums">
                  {u.row_count ?? 0} players
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {new Date(u.created_at).toLocaleString("en-US", {
                    timeZone: "America/New_York",
                  })}{" "}
                  ET
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {step === "upload" ? (
        <div className="space-y-3">
          <p className="text-muted-foreground text-sm">
            Upload a FantasyPros average auction value CSV ($350 budget). Do not
            scrape FantasyPros — export/download the CSV yourself.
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
            <span className="tabular-nums">{rawRows.length}</span> rows
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["player", "Player name *"],
                ["value", "AAV value *"],
                ["position", "Position"],
                ["nflTeam", "NFL team"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`aav-${key}`}>{label}</Label>
                <select
                  id={`aav-${key}`}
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
            <div className="space-y-1.5">
              <Label htmlFor="aav-season">Season</Label>
              <Input
                id="aav-season"
                type="number"
                value={season}
                onChange={(e) => setSeason(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={runDryRun} disabled={pending}>
              {pending ? "Matching…" : "Review matches"}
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
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] border-collapse text-sm">
              <thead>
                <tr className="border-border border-b text-left">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Player</th>
                  <th className="py-2 pr-2">AAV</th>
                  <th className="py-2 pr-2">Match</th>
                  <th className="py-2">Player ID override</th>
                </tr>
              </thead>
              <tbody>
                {dryRun.rows.map((row) => (
                  <tr key={row.rowNumber} className="border-border border-b">
                    <td className="py-2 pr-2 tabular-nums">{row.rowNumber}</td>
                    <td className="py-2 pr-2">
                      {row.playerName}
                      {row.warnings.length ? (
                        <div className="text-muted-foreground text-xs">
                          {row.warnings.join(" · ")}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2 pr-2 tabular-nums" data-money>
                      {row.valueCents != null
                        ? formatDollarsFromCents(row.valueCents)
                        : "—"}
                    </td>
                    <td className="py-2 pr-2">
                      <Badge variant={row.ready ? "default" : "destructive"}>
                        {row.playerMatchStatus}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <Input
                        className="h-7"
                        placeholder={row.playerId ?? "player id"}
                        defaultValue={overrides[row.rowNumber] ?? ""}
                        onBlur={(e) =>
                          setOverrides((o) => ({
                            ...o,
                            [row.rowNumber]: e.target.value.trim(),
                          }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="aav_reason">Audit note</Label>
            <Textarea
              id="aav_reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={confirm}
              disabled={pending || !dryRun.canConfirm || !reason.trim()}
            >
              {pending ? "Saving…" : "Confirm AAV upload"}
            </Button>
            <Button type="button" variant="outline" onClick={runDryRun}>
              Re-run matching
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep("map")}
            >
              Back
            </Button>
          </div>
        </div>
      ) : null}

      {step === "done" && confirmState?.success ? (
        <Alert>
          <AlertTitle>AAV stored</AlertTitle>
          <AlertDescription>{confirmState.success}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
