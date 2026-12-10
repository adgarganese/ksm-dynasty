"use client";

import { useActionState } from "react";

import {
  updateLeagueSettingsAction,
  type SettingsActionState,
} from "@/app/actions/settings";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { LeagueSettings } from "@/lib/supabase/types";

const initial: SettingsActionState = {};

function Field({
  label,
  name,
  children,
  hint,
}: {
  label: string;
  name: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}

export function SettingsForm({ settings }: { settings: LeagueSettings }) {
  const [state, action, pending] = useActionState(
    updateLeagueSettingsAction,
    initial,
  );

  const deadCapFa = settings.dead_cap_acquisition_types.includes("free_agent");

  return (
    <form action={action} className="space-y-6">
      {state.error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not save</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {state.success ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{state.success}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="League name" name="league_name">
          <Input
            id="league_name"
            name="league_name"
            defaultValue={settings.league_name}
            required
          />
        </Field>
        <Field
          label="Sleeper league ID"
          name="sleeper_league_id"
          hint="Leave blank until you have it."
        >
          <Input
            id="sleeper_league_id"
            name="sleeper_league_id"
            defaultValue={settings.sleeper_league_id ?? ""}
            placeholder="e.g. 123456789012345678"
          />
        </Field>
        <Field label="Teams" name="team_count">
          <Input
            id="team_count"
            name="team_count"
            type="number"
            min={2}
            max={32}
            defaultValue={settings.team_count}
            required
          />
        </Field>
        <Field label="Scoring" name="scoring">
          <Input
            id="scoring"
            name="scoring"
            defaultValue={settings.scoring}
            required
          />
        </Field>
        <Field label="Roster size (active)" name="roster_size">
          <Input
            id="roster_size"
            name="roster_size"
            type="number"
            defaultValue={settings.roster_size}
            required
          />
        </Field>
        <Field label="IR spots" name="ir_spots">
          <Input
            id="ir_spots"
            name="ir_spots"
            type="number"
            defaultValue={settings.ir_spots}
            required
          />
        </Field>
        <Field label="Salary cap ($)" name="salary_cap_dollars">
          <Input
            id="salary_cap_dollars"
            name="salary_cap_dollars"
            type="number"
            step="0.01"
            className="tabular-nums"
            defaultValue={settings.salary_cap_cents / 100}
            required
          />
        </Field>
        <Field label="Contract length (seasons)" name="contract_length_seasons">
          <Input
            id="contract_length_seasons"
            name="contract_length_seasons"
            type="number"
            defaultValue={settings.contract_length_seasons}
            required
          />
        </Field>
        <Field label="Minimum salary ($)" name="minimum_salary_dollars">
          <Input
            id="minimum_salary_dollars"
            name="minimum_salary_dollars"
            type="number"
            step="0.01"
            className="tabular-nums"
            defaultValue={settings.minimum_salary_cents / 100}
            required
          />
        </Field>
        <Field
          label="Dead cap threshold ($)"
          name="dead_cap_threshold_dollars"
        >
          <Input
            id="dead_cap_threshold_dollars"
            name="dead_cap_threshold_dollars"
            type="number"
            step="0.01"
            className="tabular-nums"
            defaultValue={settings.dead_cap_threshold_cents / 100}
            required
          />
        </Field>
        <Field label="Dead cap %" name="dead_cap_percentage">
          <Input
            id="dead_cap_percentage"
            name="dead_cap_percentage"
            type="number"
            defaultValue={settings.dead_cap_percentage}
            required
          />
        </Field>
        <Field label="League time zone" name="league_timezone">
          <Input
            id="league_timezone"
            name="league_timezone"
            defaultValue={settings.league_timezone}
            required
          />
        </Field>
        <Field label="Expiring deadline month" name="expiring_decision_month">
          <Input
            id="expiring_decision_month"
            name="expiring_decision_month"
            type="number"
            min={1}
            max={12}
            defaultValue={settings.expiring_decision_month}
            required
          />
        </Field>
        <Field label="Expiring deadline day" name="expiring_decision_day">
          <Input
            id="expiring_decision_day"
            name="expiring_decision_day"
            type="number"
            min={1}
            max={31}
            defaultValue={settings.expiring_decision_day}
            required
          />
        </Field>
        <Field
          label="Draft pick window (seasons)"
          name="draft_pick_window_seasons"
        >
          <Input
            id="draft_pick_window_seasons"
            name="draft_pick_window_seasons"
            type="number"
            defaultValue={settings.draft_pick_window_seasons}
            required
          />
        </Field>
        <Field label="Rookie draft rounds" name="rookie_draft_rounds">
          <Input
            id="rookie_draft_rounds"
            name="rookie_draft_rounds"
            type="number"
            defaultValue={settings.rookie_draft_rounds}
            required
          />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="dead_cap_free_agent"
          value="on"
          defaultChecked={deadCapFa}
          className="size-4 rounded border"
        />
        Dead cap applies to free-agent / waiver contracts
      </label>

      <div className="border-border rounded-lg border border-dashed p-3 text-sm">
        <p className="font-medium">Baseline timestamp</p>
        <p className="text-muted-foreground mt-1 tabular-nums">
          {settings.baseline_timestamp
            ? new Date(settings.baseline_timestamp).toLocaleString("en-US", {
                timeZone: settings.league_timezone || "America/New_York",
              })
            : "Not set — will be set when you confirm the contracts spreadsheet import."}
        </p>
      </div>

      <Field label="Audit note (required)" name="reason">
        <Textarea
          id="reason"
          name="reason"
          required
          placeholder="Why are you changing these settings?"
        />
      </Field>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}
