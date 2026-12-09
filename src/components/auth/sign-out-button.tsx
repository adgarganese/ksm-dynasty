"use client";

import { LogOut } from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost" size="sm" className="gap-1.5">
        <LogOut data-icon="inline-start" />
        Sign out
      </Button>
    </form>
  );
}
