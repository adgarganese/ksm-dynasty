/**
 * Browser Supabase client stub.
 * Wired in Phase 2 (auth). Do not call createBrowserClient until env is set.
 */
export function createClient() {
  throw new Error(
    "Supabase browser client is not wired yet. Complete Phase 2 auth setup and set NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  );
}
