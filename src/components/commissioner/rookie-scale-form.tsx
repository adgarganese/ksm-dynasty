"use client";

import { useActionState } from "react";

import {
  updateRookieScaleAction,
  type RookieScaleActionState,
} from "@/app/actions/rookie-scale";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { RookieScale } from "@/lib/supabase/types";

const initial: RookieScaleActionState = {};

function slotLabel(row: RookieScale) {
  if (row.pick_in_round == null) return `Round ${row.round} (all picks)`;
  return `${row.round}.${String(row.pick_in_round).padStart(2, "0")}`;
}

export function RookieScaleForm({ rows }: { rows: RookieScale[] }) {
  const [state, action, pending] = useActionState(
    updateRookieScaleAction,
    initial,
  );
  const unset = rows.filter((r) => r.salary_cents == null).length;

  return (
    <form action={action} className="space-y-6">
      {unset > 0 ? (
        <Alert>
          <AlertTitle>Rookie scale not fully set</AlertTitle>
          <AlertDescription>
            {unset} salary slot(s) are still blank. Enter the amounts when you
            have them — leave blank to keep unset.
          </AlertDescription>
        </Alert>
      ) : null}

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

      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] border-collapse text-sm">
          <thead>
            <tr className="border-border border-b text-left">
              <th className="sticky left-0 bg-card py-2 pr-3 font-medium">
                Pick
              </th>
              <th className="py-2 font-medium">Salary ($)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-border border-b">
                <td className="sticky left-0 bg-card py-2 pr-3 font-medium tabular-nums">
                  {slotLabel(row)}
                  <input type="hidden" name="id" value={row.id} />
                </td>
                <td className="py-2">
                  <Input
                    name="salary_dollars"
                    type="number"
                    step="0.01"
                    min={0}
                    className="max-w-36 tabular-nums"
                    defaultValue={
                      row.salary_cents == null ? "" : row.salary_cents / 100
                    }
                    placeholder="TBD"
                    aria-label={`Salary for ${slotLabel(row)}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="reason">Audit note (required)</Label>
        <Textarea
          id="reason"
          name="reason"
          required
          placeholder="e.g. Entered 2027 rookie scale from league vote"
        />
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save rookie scale"}
      </Button>
    </form>
  );
}
