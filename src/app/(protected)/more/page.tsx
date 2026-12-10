export const instant = false;

import Link from "next/link";

import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";

export const metadata = {
  title: "More",
};

export default async function MorePage() {
  const profile = await getCurrentProfile();

  return (
    <>
      <AppHeader
        title="More"
        description="Rules, settings, and commissioner tools"
      />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="border-border bg-card space-y-3 rounded-xl border p-5">
          <h2 className="text-sm font-semibold">Account</h2>
          <p className="text-muted-foreground text-sm">
            Signed in as{" "}
            <span className="text-foreground font-medium">
              {profile?.email ?? "unknown"}
            </span>{" "}
            ({profile?.role ?? "owner"}).
          </p>
          {!profile?.team_id ? (
            <Button asChild variant="outline">
              <Link href="/claim">Claim your team</Link>
            </Button>
          ) : null}
        </section>

        {profile?.role === "commissioner" ? (
          <section className="border-border bg-card space-y-3 rounded-xl border p-5">
            <h2 className="text-sm font-semibold">Commissioner</h2>
            <p className="text-muted-foreground text-sm">
              Approve team claims and run Sleeper sync. Settings, contract
              editor, and imports arrive in Phase 5.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/commissioner/sync">Sleeper sync</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/commissioner/claims">Team claims</Link>
              </Button>
            </div>
          </section>
        ) : (
          <section className="border-border bg-card rounded-xl border p-5">
            <p className="text-muted-foreground text-sm">
              League rules, settings, audit log, and commissioner queues will
              appear here as later phases ship.
            </p>
          </section>
        )}
      </main>
    </>
  );
}
