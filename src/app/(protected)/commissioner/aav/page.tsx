export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { AavWizard } from "@/components/commissioner/aav-wizard";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "AAV upload",
};

export default async function AavPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  const supabase = await createClient();
  const [{ data: season }, { data: uploads }] = await Promise.all([
    supabase
      .from("seasons")
      .select("season")
      .eq("is_current", true)
      .maybeSingle(),
    supabase
      .from("aav_uploads")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <>
      <AppHeader
        title="AAV upload"
        description="FantasyPros average auction values ($350 budget)"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>
        <section className="border-border bg-card rounded-xl border p-5">
          <AavWizard
            currentSeason={season?.season ?? new Date().getFullYear()}
            uploads={uploads ?? []}
          />
        </section>
      </main>
    </>
  );
}
