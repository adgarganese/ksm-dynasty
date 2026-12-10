function requiredPublic(
  name: "NEXT_PUBLIC_SUPABASE_URL" | "NEXT_PUBLIC_SUPABASE_ANON_KEY",
) {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env.local and fill in your Supabase project keys.`,
    );
  }
  return value;
}

export function getSupabaseUrl() {
  return requiredPublic("NEXT_PUBLIC_SUPABASE_URL");
}

export function getSupabaseAnonKey() {
  return requiredPublic("NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

export function getCommissionerEmail() {
  return (
    process.env.COMMISSIONER_EMAIL?.trim().toLowerCase() ||
    "mrossi4099@gmail.com"
  );
}

export function getSiteUrl() {
  return process.env.SITE_URL?.replace(/\/$/, "") || "http://localhost:3000";
}

export function getSleeperLeagueId() {
  const id = process.env.SLEEPER_LEAGUE_ID?.trim();
  return id && id.length > 0 ? id : null;
}

export function getServiceRoleKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "Missing SUPABASE_SERVICE_ROLE_KEY. Required for commissioner bootstrap and claim approval.",
    );
  }
  return key;
}

export function getCronSecret() {
  const secret = process.env.CRON_SECRET?.trim();
  return secret && secret.length > 0 ? secret : null;
}

export function getGmailUser() {
  const user = process.env.GMAIL_USER?.trim();
  return user && user.length > 0 ? user : null;
}

export function hasGmailCredentials() {
  return Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim(),
  );
}

export function hasSupabasePublicEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
