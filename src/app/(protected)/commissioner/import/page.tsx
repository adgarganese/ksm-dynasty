export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { ImportWizard } from "@/components/commissioner/import-wizard";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Import contracts",
};

export default async function ImportContractsPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  const supabase = await createClient();
  const [{ data: teams }, { data: settings }] = await Promise.all([
    supabase
      .from("teams")
      .select("id, name, sleeper_username")
      .order("name"),
    supabase.from("league_settings").select("baseline_timestamp").limit(1).maybeSingle(),
  ]);

  return (
    <>
      <AppHeader
        title="Import contracts"
        description="CSV upload, team map, dry run, baseline, and unresolved player queue"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>
        <section className="border-border bg-card rounded-xl border p-5">
          <ImportWizard
            teams={teams ?? []}
            baselineTimestamp={settings?.baseline_timestamp ?? null}
          />
        </section>
      </main>
    </>
  );
}
