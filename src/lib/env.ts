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

/** Bootstrap default when COMMISSIONER_EMAIL is unset. */
export const DEFAULT_COMMISSIONER_EMAIL = "mrossi4099@gmail.com";

/**
 * Emails that auto-promote to commissioner on signup/login.
 * `COMMISSIONER_EMAIL` may be a single address or a comma-separated list
 * (useful for local testing while keeping the bootstrap email).
 */
export function getCommissionerEmails(): string[] {
  const raw = process.env.COMMISSIONER_EMAIL?.trim();
  const source = raw && raw.length > 0 ? raw : DEFAULT_COMMISSIONER_EMAIL;
  const emails = source
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
  return emails.length > 0 ? emails : [DEFAULT_COMMISSIONER_EMAIL];
}

/** Primary commissioner email (first entry). Prefer `isCommissionerEmail` for checks. */
export function getCommissionerEmail() {
  return getCommissionerEmails()[0] ?? DEFAULT_COMMISSIONER_EMAIL;
}

export function isCommissionerEmail(email: string | null | undefined) {
  if (!email) return false;
  return getCommissionerEmails().includes(email.trim().toLowerCase());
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
