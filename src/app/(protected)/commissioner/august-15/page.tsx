export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { August15Panel } from "@/components/expiring/august-15-panel";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { previewAugust15 } from "@/lib/expiring";

export const metadata = {
  title: "August 15 processing",
};

export default async function August15Page() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  let initialPreview = null;
  try {
    initialPreview = await previewAugust15();
  } catch {
    initialPreview = null;
  }

  return (
    <>
      <AppHeader
        title="August 15 processing"
        description="Preview auto re-sign / release, then run when ready"
        trailing={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/expiring">Expiring page</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/commissioner/league-year">League year</Link>
            </Button>
          </div>
        }
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <August15Panel initialPreview={initialPreview} />
      </main>
    </>
  );
}
