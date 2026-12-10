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
| Commissioner bootstrap | `COMMISSIONER_EMAIL` env (single or comma-separated); `ensureProfileForUser` promotes on signup/login (service role) | Default bootstrap `mrossi4099@gmail.com`; local override for tester; production go-live swaps to Andrew; env stays out of the database |
| Profile creation       | DB trigger on `auth.users` + app-side ensure/promote                                     | Trigger covers signup; app handles commissioner role               |
| Team claim             | Sleeper username → pending `team_claims` → commissioner approve/reject                   | Brief flow; one account per team via unique indexes                |
| Live Sleeper match     | If `SLEEPER_LEAGUE_ID` set, verify username via Sleeper API and upsert team              | Phase 4 sync not ready; claim still works                          |
| Local demo             | Seed 12 teams (`ownerone`…`ownertwelve`) when league ID unset                            | Andrew can test claim/approve without a league ID                  |
| Permission checks      | RLS on `teams` / `profiles` / `team_claims` **and** server action checks                 | Brief requires both                                                |
| Mutations              | Server Actions + Zod; claim approve uses service role after commissioner check           | Avoid brittle client RLS for multi-table approve                   |
| Route groups           | `(auth)` without app chrome; `(protected)` with shell                                    | Login pages stay focused                                           |

## Phase 3 (data model + rules engine)

| Topic | Choice | Why |
| --- | --- | --- |
| Money unit | Integer **cents** (`$350` → `35000`, `$10` → `1000`) | Brief; half-dollar dead cap (e.g. `$7.50` = `750`) |
| No taxi | Omitted from schema / roster counts | Locked preference: 28 active + 6 IR only |
| Cap settings | `league_settings` singleton row (unique on `(true)`) | Never hardcode rules inputs; seed/local override safe |
| IR on contracts | `contracts.on_ir` boolean | Cap math needs IR until Phase 4 owns live roster state from Sleeper |
| Sync idempotency | Unique `(source_transaction_id, player_id)` on **active** contracts + `transactions_processed` | Supports Section 12 tests 17–18; sync wires this in Phase 4 |
| Baseline | `league_settings.baseline_timestamp` | Spreadsheet import (Phase 5) sets it; rules gate ignores older txns |
| Rookie scale | Rows for 1.01–2.12 + rounds 3–5 flat; `salary_cents` nullable | Placeholders until commissioner enters values |
| Rules module | Pure functions in `src/lib/rules/` + Vitest | Brief §5 / §12; no DB I/O in the engine |
| FAAB | Bid helper max = empty **cap space** (min `$1` when bidding possible) | Locked: no separate FAAB budget |
| Seed | `supabase/seed/phase3_local.sql` only — fake teams/players/contracts | Never points at a real `SLEEPER_LEAGUE_ID` |
| Trade UI limit | Schema allows multi-team; UI still 2–3 later | Matches locked design decision |

## Phase 4 (Sleeper sync)

| Topic | Choice | Why |
| --- | --- | --- |
| API client | Shared `sleeperFetch` with retries/backoff; field names matched to docs.sleeper.com | Brief §6; avoid brittle ad-hoc fetches |
| Player DB | Daily refresh of QB/RB/WR/TE via filtered `/players/nfl?position=`; stubs for missing IDs | Large file; at most once/day; only positions we use |
| Taxi | Present on Sleeper rosters for **presence reconcile only**; never counted toward 28/6 | Locked: no taxi squad |
| Baseline gate | Until `league_settings.baseline_timestamp` is set, complete transactions are stored as `ignored_reason=awaiting_baseline` and do **not** create/modify contracts | Prevents duplicate contracts before spreadsheet import (Phase 5) |
| Transaction legs | Fetch rounds `0..max(18, currentWeek+1)`, de-dupe by `transaction_id` | Covers offseason + in-season without missing legs |
| FAAB bid | Sleeper `settings.waiver_bid` is dollars → `* 100` cents | Matches integer-cent money model |
| Commissioner txns | Applied like FA add/drop **and** queued as discrepancy `commissioner_transaction` | Brief Review Queue without a separate table |
| Trade FAAB | `waiver_budget` moves open `trade_faab_review` discrepancies | Commissioner awareness; no separate FAAB budget |
| Rookie drafts | `source_transaction_id = draft:{draft_id}:{pick_no}`; skip if scale unset → discrepancy | Idempotent; scale editable in Phase 5 |
| Cron auth | `Authorization: Bearer CRON_SECRET` or `x-cron-secret`; `/api/cron/*` public in proxy | GitHub Actions + Vercel cron cannot use user cookies |
| Schedulers | GitHub Actions every 15 min → `/api/cron/sync`; Vercel daily cron → `/api/cron/players` | Brief §2 / §6.4 (Hobby daily limit) |
| Violations | Recomputed after sync into `violations` rows; emails + bell in Phase 9 | Open/resolve once each |
| Sync UI | Commissioner `/commissioner/sync` + header “Last synced” | Brief Sync now + history |

## Phase 5 (commissioner tools part 1)

| Topic | Choice | Why |
| --- | --- | --- |
| CSV parsing | Papa Parse (client parse → server dry-run/confirm) | Brief §2; keeps column-mapping UX snappy |
| Spreadsheet columns | Mapping UI with alias guesses; no hardcoded headers | Columns still TBD from Andrew — preference: ask only when import UI ready |
| Import dry run | Pure `buildContractImportDryRun` + optional live Sleeper roster cross-check | Brief §10.2; safe preview before writes |
| Baseline | Set on import confirm (`league_settings.baseline_timestamp`) | Brief §6.2; unlocks transaction→contract sync |
| AAV upload | Same map → match → confirm flow; history via `aav_uploads` | Brief §7; no FantasyPros scrape |
| Audit | Every commissioner write calls `writeAuditLog` with required reason | Brief §9.8 / §3.3 |
| Contract editor | Manual player ID + team select (search polish later) | Enough for adjustments; import covers bulk |
| Role transfer | Still deferred | Brief lists it under commissioner tools; not required for part 1 |

## Phase 6 (core pages)

| Topic | Choice | Why |
| --- | --- | --- |
| Cap status | Compliant / Near (< $15 space) / Over; badge + money color | Brief §8; never color alone |
| Mobile tables | Sticky first column + horizontal scroll | Locked preference over card walls |
| Bid helper | Reuses `freeAgentBidHelper`; FAAB = empty cap space | Locked preference / rules engine |
| Outlook chart | CSS bars for committed + projected rookies (midpoint when range) | Simple, no chart library |
| Transactions | `transactions_processed` log with team/type/season filters | Brief §9.6; ignored/baseline rows hidden |
| Draft picks | Team×season grid + read-only rookie scale; commissioner edit link | Brief §9.7 |
| Trade-review alerts | Deferred to Phase 7 (typed table not wired in client types yet) | Avoid half-built queue UI |

## Phase 7 (trade tool)

| Topic | Choice | Why |
| --- | --- | --- |
| UI team count | **2–3 teams** hard-capped in planner; schema `team_ids` still open-ended | Locked decisions: ship 2–3 day one |
| Cap projection | Reuse `projectTradeCaps` on client with serialized contract/dead-cap inputs | Same pure rules as Section 12 tests |
| Draft picks | Saved as `trade_scenario_assets.draft_pick_id`; show rookie salary/range; ownership move helper in rules | Brief §9.3; picks do not change current cap until drafted |
| Save / share | `trade_scenarios.share_token` → `/trades/s/[token]` for any approved member | Brief save/share |
| Submit / review | One pending `trade_reviews` row per scenario; commissioner Approve/Flag with note | Brief §9.3 / §9.9 |
| Notifications | Deliver via shared `deliverNotifications` (in-app + email) | Phase 9 owns transport |
| Does not execute | Planner never writes Sleeper; copy reminds owners to complete in Sleeper after approval | Brief §5.7 / out of scope |

## Phase 8 (expiring contracts + league year)

| Topic | Choice | Why |
| --- | --- | --- |
| Decision default | Create `expiring_decisions` as **resign** on Start New League Year | Brief §5.8: re-sign is the default |
| Priority UI | Drag-and-drop + up/down buttons; explicit Save | Mobile-friendly; no new DnD dependency |
| Projected cap | Treat pending as re-sign at AAV (or $1); releases omitted | Matches Aug 15 auto path owners see coming |
| New league year writes | Service-role admin after commissioner check | Multi-table transaction-like sequence + RLS insert limits on decisions |
| Sleeper rollover | Auto-find via `previous_league_id` on owner leagues; manual override required field | Brief §6.3; local seed may leave ID blank |
| August 15 | Commissioner Preview + Run (type RUN); deliverNotifications for results | Email dry-run until Gmail set |
| Old contracts | Re-sign → `expired` + new `aav_resign`; release → `released` | Keeps history; unique source id `aav_resign:{oldId}:{season}` |

## Phase 9 (notifications + violations)

| Topic | Choice | Why |
| --- | --- | --- |
| Email transport | `sendEmail()` via Nodemailer + Gmail App Password; **dry-run** when creds missing or `EMAIL_DRY_RUN=true` | Brief §2 / §11; test without real Gmail |
| Delivery helper | `deliverNotifications` inserts row then optionally emails; sets `email_sent_at` | One path for sync, trades, expiring, violations |
| Prefs | `profiles.email_trades` / `email_expiring` / `email_discrepancies` (default true) | Brief: non-essential opt-out; violations always on |
| Violations | Notify owner + commissioner once on open and once on resolve; recompute after commissioner contract/dead-cap edits | Brief §5.9 |
| Discrepancies | At most one commissioner email per sync when `created > 0` | Brief §11 batching |
| Reminders | 7-day and 1-day August 15 reminders from the 15-min sync; de-dupe by kind + `deadline_year` | Brief §11; no extra cron |
| Bell UI | Header bell + sheet; mark read / mark all | Brief §11 |
| Violations page | `/commissioner/violations` open + recent resolved | Brief §9.9 |

## Phase 10 (rules page, polish, a11y, mobile)

| Topic | Choice | Why |
| --- | --- | --- |
| Rules copy | Pure `buildRulesDocument(settings)` → `/rules` page | Brief §9.10; commissioner setting edits update the page automatically |
| Starting lineup | Constant in rules copy (not a `league_settings` column) | Lineup is fixed in the brief; avoiding a schema change this late |
| Mobile tables | Shared `StickyTable` on core + commissioner lists (contracts, rookie scale, violations) | Locked preference: sticky first column + horizontal scroll |
| Bottom tabs | 14px labels, taller bar, safe-area padding + content offset | Brief: nothing below 14px on mobile; thumb reach |
| A11y | Skip link, `#main-content` landmarks, stronger muted contrast, sort/focus labels | WCAG AA pass for Phase 10 |

## Phase 11 (deployment + go-live docs)

| Topic | Choice | Why |
| --- | --- | --- |
| Hosting | Vercel Hobby + private GitHub `adgarganese/ksm-dynasty` | Matches PlayRate pattern / locked preferences |
| Docs home | `docs/DEPLOY.md` + `docs/GO_LIVE.md`; README points here | Brief §14.11 click-by-click; keep README from growing endlessly |
| 15-min sync | GitHub Actions `.github/workflows/sync.yml` → `POST /api/cron/sync` with Bearer `CRON_SECRET` | Brief §2 / §6.4; Hobby cron cannot run every 15 min |
| Daily players | Existing `vercel.json` cron `/api/cron/players` at `0 8 * * *` UTC | Brief daily player DB; Vercel injects Bearer when `CRON_SECRET` set |
| Workflow hardening | Concurrency group, 5m job timeout, HTTP status + body in logs | Easier commissioner debugging without new infra |
| Email cutover | Document `EMAIL_DRY_RUN` flip in go-live checklist | Phase 9 dry-run stays default until Andrew is ready |
| Commissioner email | Checklist: swap `COMMISSIONER_EMAIL` to Andrew before go-live; local may override to tester email | Locked preference; `mrossi4099` was temporary bootstrap; comma list OK for local only |
| Domain | Document optional custom domain; `*.vercel.app` OK until name chosen | Decisions: domain still TBD |
| Prod DB | Dedicated Supabase; never run `phase3_local` seed | Avoid mixing fake seed with live contracts |

## Roster / salary local fill (post Phase 11)

| Topic | Choice | Why |
| --- | --- | --- |
| Spreadsheet file | Ship `data/ksm-salaries-long.csv` (373 rows) | Andrew’s normalized export; columns owner, team_name, player, salary, contract_year, acquisition_type |
| Local team map | Garganese/K.YARD → `@ownerone` (was Midnight Express); other 11 owners → `@ownertwo`…`@ownertwelve` arbitrarily | Keeps Andrew’s existing Midnight Express claim working after rename; owner numbers fine for testing |
| Import UX | Extra **team map** step + “Import ready + queue rest” | Spreadsheet nicknames ≠ seed/Sleeper names; unmatched players become `import_unresolved_player` discrepancies |
| Seed script | `npm run seed:salaries` (refuses non-local DBs unless `FORCE_SALARY_SEED=1`) | One-command local fill; never invent production secrets |
| Claim fix | Commissioner **Unlink team** on `/commissioner/claims` | Leave Midnight Express and re-claim `@ownerone` / K.YARD when rename alone is not enough |
| Column guess | Prefer `team_name` over `owner` | Long CSV has both; owner is last name only |

## Deferred (after Phase 11)

- Commissioner role transfer UI
- Richer player search picker in contract editor
- Trade UI beyond 3 teams
- Automated cron for August 15 (manual Run is enough for v1); reminders already ride the 15-min sync
- Optional: persist starting lineup in `league_settings` if the league ever changes it
- Custom league domain + optional Resend swap when DNS is ready
