"use client";

import { useActionState } from "react";

import {
  updateEmailPreferencesAction,
  type NotificationActionState,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

const initial: NotificationActionState = {};

type EmailPreferencesFormProps = {
  emailTrades: boolean;
  emailExpiring: boolean;
  emailDiscrepancies: boolean;
  isCommissioner: boolean;
};

export function EmailPreferencesForm({
  emailTrades,
  emailExpiring,
  emailDiscrepancies,
  isCommissioner,
}: EmailPreferencesFormProps) {
  const [state, action, pending] = useActionState(
    updateEmailPreferencesAction,
    initial,
  );

  return (
    <form action={action} className="space-y-4">
      <p className="text-muted-foreground text-sm leading-relaxed">
        Cap and roster{" "}
        <span className="text-foreground font-medium">violation</span> emails
        always send and cannot be turned off.
      </p>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="email_trades"
          defaultChecked={emailTrades}
          className="border-input mt-0.5 size-4 rounded"
        />
        <span>
          <span className="font-medium">Trade reviews</span>
          <span className="text-muted-foreground block text-xs">
            Submitted, approved, and flagged trade emails.
          </span>
        </span>
      </label>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="email_expiring"
          defaultChecked={emailExpiring}
          className="border-input mt-0.5 size-4 rounded"
        />
        <span>
          <span className="font-medium">Expiring contracts</span>
          <span className="text-muted-foreground block text-xs">
            AAV ready, August 15 reminders, and processing results.
          </span>
        </span>
      </label>

      {isCommissioner ? (
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name="email_discrepancies"
            defaultChecked={emailDiscrepancies}
            className="border-input mt-0.5 size-4 rounded"
          />
          <span>
            <span className="font-medium">Sync discrepancies</span>
            <span className="text-muted-foreground block text-xs">
              Batched when a sync opens new discrepancy items (max one email per
              sync).
            </span>
          </span>
        </label>
      ) : (
        <input
          type="hidden"
          name="email_discrepancies"
          value={emailDiscrepancies ? "on" : ""}
        />
      )}

      {state.error ? (
        <p className="text-destructive text-sm" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p
          className="text-sm text-emerald-700 dark:text-emerald-400"
          role="status"
        >
          {state.success}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save email preferences"}
      </Button>
    </form>
  );
}
