import { Suspense } from "react";
import Link from "next/link";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentProfile } from "@/lib/auth/profile";
import { hasSupabasePublicEnv } from "@/lib/env";

/** Auth layouts read cookies/session — allow blocking navigations. */
export const instant = false;

async function ProtectedShell({ children }: { children: React.ReactNode }) {
  if (!hasSupabasePublicEnv()) {
    return (
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-4 p-6">
        <h1 className="text-xl font-semibold tracking-tight">
          Supabase env required
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Phase 2 needs{" "}
          <code className="text-foreground">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="text-foreground">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
          in <code className="text-foreground">.env.local</code>. See the README
          Auth setup section.
        </p>
        <Button asChild variant="outline">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  let profile = null;
  try {
    profile = await getCurrentProfile();
  } catch {
    profile = null;
  }

  return (
    <AppShell
      userLabel={profile?.display_name ?? profile?.email ?? null}
      role={profile?.role ?? null}
      isApproved={Boolean(profile?.team_id) || profile?.role === "commissioner"}
    >
      {children}
    </AppShell>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 flex-col gap-4 p-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-40 w-full max-w-3xl" />
        </div>
      }
    >
      <ProtectedShell>{children}</ProtectedShell>
    </Suspense>
  );
}
