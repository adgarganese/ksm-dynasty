export const instant = false;

import Link from "next/link";
import { redirect } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { canViewAuditLog } from "@/lib/auth/permissions";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Audit log",
};

export default async function AuditLogPage() {
  const profile = await getCurrentProfile();
  if (!canViewAuditLog(profile)) {
    redirect("/login");
  }

  const supabase = await createClient();
  const actionFilter = undefined as string | undefined;
  const { data: rows, error } = await supabase
    .from("audit_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <AppHeader
        title="Audit log"
        description="Commissioner edits and system changes (read-only)"
      />
      <main id="main-content" className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="flex justify-end">
          <Button asChild variant="outline" size="sm">
            <Link href="/more">Back</Link>
          </Button>
        </div>

        <section className="border-border bg-card rounded-xl border p-5">
          {error ? (
            <p className="text-destructive text-sm">{error.message}</p>
          ) : !rows?.length ? (
            <p className="text-muted-foreground text-sm">
              No audit entries yet. Commissioner saves will show up here.
              {actionFilter ? ` Filter: ${actionFilter}` : null}
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {rows.map((row) => (
                <li key={row.id} className="space-y-1 py-3 text-sm first:pt-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{row.action}</Badge>
                    <span className="text-muted-foreground">
                      {row.entity_type}
                      {row.entity_id ? ` · ${row.entity_id.slice(0, 8)}` : ""}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {new Date(row.created_at).toLocaleString("en-US", {
                        timeZone: "America/New_York",
                      })}{" "}
                      ET
                    </span>
                  </div>
                  <p className="text-muted-foreground">
                    {row.actor_label ?? "unknown"}
                    {row.reason ? ` — ${row.reason}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
