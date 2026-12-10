export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { ContractsPanel } from "@/components/commissioner/contracts-panel";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Contract editor",
};

export default async function ContractsPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  const supabase = await createClient();
  const [
    { data: contracts, error: contractsError },
    { data: teams },
    { data: deadCap },
    { data: season },
  ] = await Promise.all([
    supabase
      .from("contracts")
      .select(
        "*, player:players(id, full_name, position), team:teams(id, name)",
      )
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase.from("teams").select("id, name").order("name"),
    supabase
      .from("dead_cap")
      .select("*, player:players(full_name), team:teams(name)")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("seasons").select("season").eq("is_current", true).maybeSingle(),
  ]);

  return (
    <>
      <AppHeader
        title="Contract editor"
        description="Add, edit, or end contracts and manage dead cap"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>
        {contractsError ? (
          <p className="text-destructive text-sm">{contractsError.message}</p>
        ) : (
          <ContractsPanel
            contracts={(contracts ?? []) as never}
            teams={teams ?? []}
            deadCap={(deadCap ?? []) as never}
            currentSeason={season?.season ?? new Date().getFullYear()}
          />
        )}
      </main>
    </>
  );
}
