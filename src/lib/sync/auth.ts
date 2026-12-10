import { getCronSecret } from "@/lib/env";

/**
 * Accepts either:
 * - Authorization: Bearer <CRON_SECRET>
 * - x-cron-secret: <CRON_SECRET>
 */
export function authorizeCronRequest(request: Request): boolean {
  const expected = getCronSecret();
  if (!expected) return false;

  const bearer = request.headers.get("authorization");
  if (bearer?.toLowerCase().startsWith("bearer ")) {
    const token = bearer.slice(7).trim();
    if (token && timingSafeEqual(token, expected)) return true;
  }

  const header = request.headers.get("x-cron-secret")?.trim();
  if (header && timingSafeEqual(header, expected)) return true;

  return false;
}

/** Constant-time-ish string compare for secrets. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) {
    out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return out === 0;
}
