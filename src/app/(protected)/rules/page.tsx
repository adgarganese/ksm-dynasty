export const instant = false;

import { AppHeader } from "@/components/layout/app-header";
import { RulesDocument } from "@/components/league/rules-document";
import { getCurrentProfile } from "@/lib/auth/profile";
import { isCommissionerRole } from "@/lib/auth/permissions";
import { buildRulesDocument } from "@/lib/league/rules-copy";
import { createClient } from "@/lib/supabase/server";
import type { LeagueSettings } from "@/lib/supabase/types";

export const metadata = {
  title: "League rules",
};

export default async function RulesPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("league_settings")
    .select("*")
    .maybeSingle();
  const settings = (data as LeagueSettings | null) ?? null;
  const model = buildRulesDocument(settings);

  return (
    <>
      <AppHeader
        title="League rules"
        description={`${model.leagueName} — salary cap companion rules`}
      />
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 md:p-6"
      >
        <RulesDocument
          model={model}
          showCommissionerLink={isCommissionerRole(profile?.role)}
        />
      </main>
    </>
  );
}
