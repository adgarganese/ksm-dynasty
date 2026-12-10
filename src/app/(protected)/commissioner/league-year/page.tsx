export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { NewLeagueYearWizard } from "@/components/expiring/new-league-year-wizard";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { previewNewLeagueYear } from "@/lib/expiring";

export const metadata = {
  title: "Start new league year",
};

export default async function LeagueYearPage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  let initialPreview = null;
  let initialError: string | null = null;
  try {
    initialPreview = await previewNewLeagueYear();
  } catch (e) {
    initialError = e instanceof Error ? e.message : "Preview failed.";
  }

  return (
    <>
      <AppHeader
        title="Start new league year"
        description="After the championship — clear dead cap, mark expirings, roll Sleeper ID"
        trailing={
          <Button asChild variant="outline" size="sm">
            <Link href="/commissioner/august-15">August 15 tools</Link>
          </Button>
        }
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        {initialError ? (
          <p className="text-destructive text-sm">{initialError}</p>
        ) : null}
        <NewLeagueYearWizard initialPreview={initialPreview} />
      </main>
    </>
  );
}
