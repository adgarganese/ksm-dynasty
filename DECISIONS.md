# Decisions — Kon Su Ming Dynasty

Architecture choices made while building. Prefer updating this file over asking when a sensible default exists.

## Phase 1 (scaffold)

| Topic         | Choice                                                                                     | Why                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Framework     | Next.js 16 (App Router) + TypeScript strict, `src/` layout                                 | Latest stable from create-next-app; matches build brief                                                    |
| UI            | Tailwind CSS v4 + shadcn/ui (radix-nova) + lucide-react                                    | Brief stack; Nova preset uses Lucide + Geist                                                               |
| Font          | **Geist** (+ Geist Mono)                                                                   | Locked preference: Geist or IBM Plex Sans; not Inter. Tabular numerals via `tabular-nums` / `[data-money]` |
| Accent        | **Deep emerald** on slate / charcoal                                                       | Locked in project decisions (not gold, not purple)                                                         |
| Theme         | Light + dark; **system default** + header/sidebar toggle (`next-themes`, `class` strategy) | Brief + decisions                                                                                          |
| Navigation    | Desktop **sidebar**; mobile **bottom tab bar**                                             | Dashboard, Teams, Players, Trades, More (placeholders)                                                     |
| Money display | Integer cents in code; format as dollars with tabular numerals                             | Brief; helper stub in `src/lib/format.ts`                                                                  |
| Lint / format | ESLint (next) + Prettier (+ `prettier-plugin-tailwindcss`)                                 | Brief quality bar                                                                                          |
| Hosting       | Not deployed in Phase 1                                                                    | Stop after local scaffold; Vercel later                                                                    |

## Phase 2 (auth and roles)

| Topic                  | Choice                                                                                   | Why                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Auth library           | `@supabase/ssr` + `@supabase/supabase-js`                                                | Official cookie session pattern for App Router                     |
| Session refresh        | Next.js 16 `src/proxy.ts` (not deprecated `middleware.ts`) calling `getClaims()`         | Next 16 rename; verifies JWT instead of trusting cookie session    |
| Public routes          | `/login`, `/signup`, `/forgot-password`, `/update-password`, `/auth/*` only              | Private league site                                                |
| Unapproved users       | Forced to `/claim` or `/pending`; commissioner may use `/commissioner/*` without a team  | Members need approval; commissioner must approve claims            |
| Commissioner bootstrap | `COMMISSIONER_EMAIL` env; `ensureProfileForUser` promotes on signup/login (service role) | Locked email `mrossi4099@gmail.com`; env stays out of the database |
| Profile creation       | DB trigger on `auth.users` + app-side ensure/promote                                     | Trigger covers signup; app handles commissioner role               |
| Team claim             | Sleeper username → pending `team_claims` → commissioner approve/reject                   | Brief flow; one account per team via unique indexes                |
| Live Sleeper match     | If `SLEEPER_LEAGUE_ID` set, verify username via Sleeper API and upsert team              | Phase 4 sync not ready; claim still works                          |
| Local demo             | Seed 12 teams (`ownerone`…`ownertwelve`) when league ID unset                            | Andrew can test claim/approve without a league ID                  |
| Permission checks      | RLS on `teams` / `profiles` / `team_claims` **and** server action checks                 | Brief requires both                                                |
| Mutations              | Server Actions + Zod; claim approve uses service role after commissioner check           | Avoid brittle client RLS for multi-table approve                   |
| Route groups           | `(auth)` without app chrome; `(protected)` with shell                                    | Login pages stay focused                                           |

## Deferred (later phases)

- Rules engine + Vitest
- Sleeper sync + cron
- Cap UI, trade tool, full commissioner tools, notifications, Vercel deploy
- Commissioner role transfer UI (settings)
