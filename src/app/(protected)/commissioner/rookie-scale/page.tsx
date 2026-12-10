export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { RookieScaleForm } from "@/components/commissioner/rookie-scale-form";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Rookie scale",
};

export default async function RookieScalePage() {
  const profile = await getCurrentProfile();
  if (!isCommissionerRole(profile?.role)) {
    redirect("/more");
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("rookie_scale")
    .select("*")
    .order("round", { ascending: true })
    .order("pick_in_round", { ascending: true, nullsFirst: false });

  return (
    <>
      <AppHeader
        title="Rookie scale"
        description="Pick salaries for rounds 1–2; flat amounts for rounds 3–5"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>
        {error ? (
          <p className="text-destructive text-sm">{error.message}</p>
        ) : (
          <section className="border-border bg-card rounded-xl border p-5">
            <RookieScaleForm rows={rows ?? []} />
          </section>
        )}
      </main>
    </>
  );
}
