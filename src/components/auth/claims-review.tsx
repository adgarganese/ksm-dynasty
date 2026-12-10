"use client";

import { useActionState } from "react";

import {
  reviewTeamClaimAction,
  unlinkTeamAction,
  type ClaimActionState,
} from "@/app/actions/claims";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type ClaimReviewRow = {
  id: string;
  sleeper_username: string;
  status: string;
  created_at: string;
  note: string | null;
  profiles: { email: string; display_name: string | null } | null;
  teams: { name: string; sleeper_username: string | null } | null;
};

export type LinkedOwnerRow = {
  id: string;
  email: string;
  display_name: string | null;
  team_name: string;
  sleeper_username: string | null;
};

const initialState: ClaimActionState = {};

function ClaimReviewActions({ claimId }: { claimId: string }) {
  const [state, formAction, pending] = useActionState(
    reviewTeamClaimAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="claimId" value={claimId} />
      <div className="space-y-2">
        <Label htmlFor={`note-${claimId}`}>Note (optional)</Label>
        <Input
          id={`note-${claimId}`}
          name="note"
          placeholder="Reason or note"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          name="decision"
          value="approved"
          disabled={pending}
        >
          Approve
        </Button>
        <Button
          type="submit"
          name="decision"
          value="rejected"
          variant="destructive"
          disabled={pending}
        >
          Reject
        </Button>
      </div>
      {state.error ? (
        <Alert variant="destructive">
          <AlertTitle>Review failed</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {state.success ? (
        <Alert>
          <AlertTitle>Updated</AlertTitle>
          <AlertDescription>{state.success}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}

function UnlinkOwnerForm({ owner }: { owner: LinkedOwnerRow }) {
  const [state, formAction, pending] = useActionState(
    unlinkTeamAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="userId" value={owner.id} />
      <div className="space-y-2">
        <Label htmlFor={`unlink-note-${owner.id}`}>Note (optional)</Label>
        <Input
          id={`unlink-note-${owner.id}`}
          name="note"
          placeholder="e.g. Moving off Midnight Express to K.YARD"
          defaultValue="Unlinked so owner can claim K.YARD (@ownerone)."
        />
      </div>
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Unlinking…" : "Unlink team"}
      </Button>
      {state.error ? (
        <Alert variant="destructive">
          <AlertTitle>Unlink failed</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      {state.success ? (
        <Alert>
          <AlertTitle>Unlinked</AlertTitle>
          <AlertDescription>{state.success}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}

export function ClaimsReviewList({ claims }: { claims: ClaimReviewRow[] }) {
  if (claims.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No pending team claims right now.
      </p>
    );
  }

  return (
    <ul className="space-y-4">
      {claims.map((claim) => (
        <li
          key={claim.id}
          className="border-border bg-card space-y-3 rounded-xl border p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-medium">
                {claim.profiles?.display_name ?? "Owner"}{" "}
                <span className="text-muted-foreground font-normal">
                  ({claim.profiles?.email})
                </span>
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                Sleeper @{claim.sleeper_username} →{" "}
                {claim.teams?.name ?? "Unknown team"}
              </p>
            </div>
            <Badge variant="secondary">{claim.status}</Badge>
          </div>
          {claim.status === "pending" ? (
            <ClaimReviewActions claimId={claim.id} />
          ) : claim.note ? (
            <p className="text-muted-foreground text-sm">Note: {claim.note}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function LinkedOwnersList({ owners }: { owners: LinkedOwnerRow[] }) {
  if (owners.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No accounts are linked to a team yet.
      </p>
    );
  }

  return (
    <ul className="space-y-4">
      {owners.map((owner) => (
        <li
          key={owner.id}
          className="border-border bg-card space-y-3 rounded-xl border p-4"
        >
          <div>
            <p className="font-medium">
              {owner.display_name ?? "Owner"}{" "}
              <span className="text-muted-foreground font-normal">
                ({owner.email})
              </span>
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              Linked to {owner.team_name}
              {owner.sleeper_username ? ` (@${owner.sleeper_username})` : ""}
            </p>
          </div>
          <UnlinkOwnerForm owner={owner} />
        </li>
      ))}
    </ul>
  );
}
