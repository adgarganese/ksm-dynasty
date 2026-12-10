export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { SettingsForm } from "@/components/commissioner/settings-form";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "League settings",
};

export default async function CommissionerSettingsPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  const supabase = await createClient();
  const { data: settings, error } = await supabase
    .from("league_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  return (
    <>
      <AppHeader
        title="League settings"
        description="Cap, dead cap, deadlines, and Sleeper league ID"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>
        {error ? (
          <p className="text-destructive text-sm">{error.message}</p>
        ) : !settings ? (
          <p className="text-muted-foreground text-sm">
            No league_settings row yet. Run the Phase 3 migration and seed.
          </p>
        ) : (
          <section className="border-border bg-card rounded-xl border p-5">
            <SettingsForm settings={settings} />
          </section>
        )}
      </main>
    </>
  );
}
