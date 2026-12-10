import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/lib/supabase/types";

const PUBLIC_PATHS = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/update-password",
]);

function isPublicPath(pathname: string) {
  if (PUBLIC_PATHS.has(pathname)) return true;
  if (pathname.startsWith("/auth/")) return true;
  // Cron routes authenticate via CRON_SECRET, not a user session.
  if (pathname.startsWith("/api/cron/")) return true;
  return false;
}

function isOnboardingPath(pathname: string) {
  return (
    pathname === "/claim" ||
    pathname === "/pending" ||
    pathname.startsWith("/commissioner/")
  );
}

function copySession(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie.name, cookie.value);
  });
  for (const header of ["cache-control", "expires", "pragma"] as const) {
    const value = from.headers.get(header);
    if (value) to.headers.set(header, value);
  }
  return to;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow the marketing/shell to boot before env is configured.
  if (!url || !anonKey) {
    if (
      !isPublicPath(request.nextUrl.pathname) &&
      request.nextUrl.pathname !== "/"
    ) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.searchParams.set("error", "missing-supabase-env");
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        Object.entries(cacheHeaders).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub ?? null;
  const pathname = request.nextUrl.pathname;

  if (!userId && !isPublicPath(pathname)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("next", pathname);
    return copySession(supabaseResponse, NextResponse.redirect(redirectUrl));
  }

  if (userId && (pathname === "/login" || pathname === "/signup")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.search = "";
    return copySession(supabaseResponse, NextResponse.redirect(redirectUrl));
  }

  if (userId && !isPublicPath(pathname)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, team_id")
      .eq("id", userId)
      .maybeSingle();

    const isCommissioner = profile?.role === "commissioner";
    const isApproved = Boolean(profile?.team_id) || isCommissioner;

    if (!isApproved && !isOnboardingPath(pathname)) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/claim";
      redirectUrl.search = "";
      return copySession(supabaseResponse, NextResponse.redirect(redirectUrl));
    }

    if (
      isApproved &&
      (pathname === "/claim" || pathname === "/pending") &&
      profile?.team_id
    ) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/";
      redirectUrl.search = "";
      return copySession(supabaseResponse, NextResponse.redirect(redirectUrl));
    }

    if (pathname.startsWith("/commissioner/") && !isCommissioner) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/";
      redirectUrl.search = "";
      return copySession(supabaseResponse, NextResponse.redirect(redirectUrl));
    }
  }

  return supabaseResponse;
}
