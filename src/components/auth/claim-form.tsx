"use client";

import { useActionState } from "react";

import {
  submitTeamClaimAction,
  type ClaimActionState,
} from "@/app/actions/claims";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: ClaimActionState = {};

export function ClaimForm({ demoHint }: { demoHint?: string }) {
  const [state, formAction, pending] = useActionState(
    submitTeamClaimAction,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="sleeperUsername">Sleeper username</Label>
        <Input
          id="sleeperUsername"
          name="sleeperUsername"
          autoComplete="username"
          placeholder="your_sleeper_name"
          required
        />
        <p className="text-muted-foreground text-xs leading-relaxed">
          Use the username you log into Sleeper with (not your team name). We
          match it to the league, then the commissioner approves one account per
          team.
        </p>
        {demoHint ? (
          <p className="text-muted-foreground text-xs leading-relaxed">
            {demoHint}
          </p>
        ) : null}
      </div>

      {state.error ? (
        <Alert variant="destructive">
          <AlertTitle>Claim failed</AlertTitle>
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Checking…" : "Submit claim"}
      </Button>
    </form>
  );
}
