# Kon Su Ming Dynasty

Salary-cap companion site for our 12-team Sleeper dynasty league. Sleeper stays the source of truth for rosters and trades; this site adds contracts, the $350 hard cap, dead cap, and commissioner tools.

**Phase 11 status:** Production deploy docs, GitHub Actions 15-minute sync cron, Vercel daily player-DB cron notes, and go-live checklist. Phases 1–10 remain in place.

---

## What you need on your computer

- **Node.js 20+** (LTS is fine) — [nodejs.org](https://nodejs.org)
- **Git**
- A free **Supabase** account
- Optional: **Cursor** or VS Code
- For live sync: your Sleeper league ID and a long random `CRON_SECRET`

---

## 1. Clone and run locally

1. Open a terminal.
2. Clone the repo:

   ```bash
   git clone https://github.com/adgarganese/ksm-dynasty.git
   cd ksm-dynasty
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy the example env file:

   ```bash
   cp .env.example .env.local
   ```

5. Fill in Supabase values (sections 2–3 below). For local testing without the bootstrap inbox, set `COMMISSIONER_EMAIL=garganese187@gmail.com` (or a comma list with the bootstrap email). Production go-live still switches to Andrew’s real commissioner email later.
6. Set `CRON_SECRET` to a long random string (password manager is fine).
7. Optionally set `SLEEPER_LEAGUE_ID` when you are ready to hit the real league.
8. Start the dev server:

   ```bash
   npm run dev
   ```

9. Open [http://localhost:3000](http://localhost:3000) — you should land on **Sign in** (the app is private).

Useful scripts:

| Command                | What it does                         |
| ---------------------- | ------------------------------------ |
| `npm run dev`          | Local development server             |
| `npm test`             | Vitest (rules engine + sync helpers) |
| `npm run test:watch`   | Vitest in watch mode                 |
| `npm run build`        | Production build                     |
| `npm run start`        | Serve the production build           |
| `npm run lint`         | ESLint                               |
| `npm run format`       | Prettier write                       |
| `npm run format:check` | Prettier check                       |
| `npm run seed:salaries` | Local: map teams + import `data/ksm-salaries-long.csv` |

---

## 2. Create a Supabase project (if you have not already)

1. Go to [https://supabase.com](https://supabase.com) and sign in (GitHub login is fine).
2. Click **New project**.
3. Pick your organization (or create one).
4. Fill in:
   - **Name:** something like `ksm-dynasty`
   - **Database password:** generate a strong password and **save it in a password manager**
   - **Region:** closest to most owners (e.g. East US)
5. Click **Create new project** and wait until it finishes.
6. In the left sidebar open **Project Settings** (gear), then **API**.
7. Copy into `.env.local`:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`  
     Treat service_role like a root password. Never paste it into client code or commit it.
8. Set `COMMISSIONER_EMAIL` to the account you will sign in with for local commissioner testing (e.g. `garganese187@gmail.com`). Restart the dev server and sign in again so the profile promotes. Leave `EMAIL_DRY_RUN=true` unless you are intentionally sending mail.
9. Set `SITE_URL=http://localhost:3000` for local testing.
10. `SLEEPER_LEAGUE_ID` can stay blank for local demo claims. Add it when you are ready to sync the live league.

---

## 3. Enable Supabase Auth (click-by-click)

### 3.1 Turn on Email / Password

1. In the Supabase dashboard, open your project.
2. Left sidebar → **Authentication**.
3. Open **Providers**.
4. Click **Email**.
5. Make sure **Email** is **Enabled**.
6. For local testing, turn **Confirm email** **OFF** so signup goes straight to a session.  
   For production / real owners, turn **Confirm email** **ON**.
7. Click **Save**.

### 3.2 URL configuration (password reset + email links)

1. Still under **Authentication**, open **URL Configuration**.
2. **Site URL:** `http://localhost:3000` (change later for Vercel).
3. **Redirect URLs** — add each of these on its own line / entry:
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000/auth/callback?next=/claim`
   - `http://localhost:3000/auth/callback?next=/update-password`
4. Click **Save**.

### 3.3 Apply database migrations (Phase 2 + Phase 3)

In the Supabase dashboard, run **both** migration files in order (New query → paste → **Run**):

1. `supabase/migrations/20251209200000_auth_roles.sql` — teams, profiles, claims, RLS  
2. `supabase/migrations/20251209210000_data_model.sql` — league settings, seasons, players, contracts, dead cap, rookie scale, draft picks, AAV, trades, sync, violations, notifications, audit log (+ RLS)
3. `supabase/migrations/20260309200000_phase9_notifications.sql` — email preference columns on `profiles`

If you already ran the Phase 2–3 files, only run any newer migrations you have not applied yet (Phase 9 adds #3).

### 3.4 Seed local fake data (never the real league)

**Only on a local / throwaway Supabase project.**

1. SQL Editor → **New query**.
2. Paste all of `supabase/seed/phase3_local.sql`.
3. Click **Run**.

`SLEEPER_LEAGUE_ID` stays null in the seed on purpose.

---

## 4. How Andrew tests Phase 4 (Sync now / cron)

### A. Unit tests (no Supabase / Sleeper required)

```bash
npm test
```

Includes Phase 3 rules tests plus sync helpers (reconcile, last-synced labels, cron auth).

### B. Sync now (commissioner UI)

1. Put a real `SLEEPER_LEAGUE_ID` in `.env.local` **or** set `league_settings.sleeper_league_id` in Supabase.
2. Ensure `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are set.
3. `npm run dev`
4. Sign in as the commissioner (`COMMISSIONER_EMAIL`).
5. Open **More → Sleeper sync** (or Dashboard → **Sleeper sync**).
6. Click **Sync now**.
7. Expect a success alert and a new row under **Sync history**.
8. In Supabase Table Editor, spot-check:
   - `teams` have `sleeper_roster_id` / names / avatars from Sleeper
   - `sync_runs` has a `success` row with counts
   - `transactions_processed` may list IDs with `ignored_reason = awaiting_baseline` until the contracts import sets the baseline
   - `discrepancies` may list rostered players without contracts (expected before import)
9. Optional: click **Refresh player DB** and confirm `players` fills with NFL QB/RB/WR/TE rows.

**Important:** Until the contracts spreadsheet import sets `baseline_timestamp`, sync **does not** invent salaries from old Sleeper transactions. That keeps the import as the source of truth.

### C. Cron route locally (same job as GitHub Actions)

```bash
curl -X POST http://localhost:3000/api/cron/sync \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

You should get JSON with `"status":"success"` (or a clear error if the league ID / Supabase keys are missing).

Player DB only:

```bash
curl -X POST http://localhost:3000/api/cron/players \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

### D. GitHub Actions (every 15 minutes) — after the site is on Vercel

Full steps: [docs/DEPLOY.md](docs/DEPLOY.md) §3.

1. Deploy to Vercel with the same env vars (`CRON_SECRET`, `SUPABASE_*`, `SLEEPER_LEAGUE_ID`, `SITE_URL=https://your-app.vercel.app`).
2. In the GitHub repo → **Settings → Secrets and variables → Actions**, add:
   - `SITE_URL` = your Vercel URL (no trailing slash)
   - `CRON_SECRET` = same value as in Vercel env
3. Open **Actions → Sleeper league sync → Run workflow** to test once.
4. The scheduled job in `.github/workflows/sync.yml` calls `POST /api/cron/sync` every 15 minutes.

### E. Vercel daily player cron

Full steps: [docs/DEPLOY.md](docs/DEPLOY.md) §4.

`vercel.json` schedules `GET/POST /api/cron/players` at `0 8 * * *` UTC (3:00 AM America/New_York during EST; 4:00 AM during EDT). Vercel sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set in the project env.

---

## 5. How Andrew tests Phase 5 (commissioner tools)

### A. Unit tests

```bash
npm test
```

Includes rules, sync helpers, and import/AAV matching + dry-run cases.

### B. Commissioner screens (local)

1. Finish Phase 2–4 setup (migrations, seed optional, env, sign in as commissioner).
2. Prefer running **Refresh player DB** once so player matching has real Sleeper names (seed names work for local-only demos).
3. `npm run dev` → sign in as commissioner → **More**.

| Tool | Path | What to try |
| --- | --- | --- |
| League settings | `/commissioner/settings` | Change a value, add an audit note, save. Confirm `league_settings` + `audit_log` rows. |
| Rookie scale | `/commissioner/rookie-scale` | Enter a few pick salaries (leave others blank). Warning stays until all slots are filled. |
| Contract editor | `/commissioner/contracts` | Click a row to edit, or add a contract with a known player id. Add/remove a dead-cap entry. Every write needs a note. |
| Import contracts | `/commissioner/import` | See section C below. |
| AAV upload | `/commissioner/aav` | Upload a small FantasyPros-style CSV; map columns; confirm. |
| Audit log | `/audit` | Any member can read; confirm your notes appear. |

### C. Local roster + salary fill (Andrew — exact steps)

Goal: your account (`garganese187@gmail.com`) owns **K.YARD** (spreadsheet Garganese) with real salaries from `data/ksm-salaries-long.csv`. Other 11 spreadsheet teams map to the remaining local teams.

**0. Env (local only)**

```bash
# .env.local
COMMISSIONER_EMAIL=garganese187@gmail.com
```

Restart `npm run dev` after changing env. Sign out → sign in so commissioner role applies.

**1. Migrations + local seed (if not already)**

Run in Supabase SQL Editor, in order:

1. `supabase/migrations/20251209200000_auth_roles.sql`
2. `supabase/migrations/20251209210000_data_model.sql`
3. `supabase/migrations/20260309200000_phase9_notifications.sql` (if not applied)
4. `supabase/seed/phase3_local.sql` (**throwaway / local project only**)

**2. Fix Midnight Express claim (only if needed)**

You previously claimed **Midnight Express** as `@ownerone`. That demo slot is now mapped to **K.YARD**.

- **Preferred:** skip unlink. After rename (step 3 or 4), Midnight Express becomes K.YARD and your `@ownerone` link stays valid — salaries land on your account.
- **If you are stuck on the wrong team or need a clean re-claim:**
  1. Sign in as commissioner → **More → Team claims**.
  2. Under **Linked accounts**, click **Unlink team** on your row.
  3. After teams are renamed (step 3/4), open **Claim team** and enter Sleeper username `ownerone`.
  4. Approve the claim on **Team claims** (you are commissioner, so approve yourself).

**3. Refresh player DB (so names match Sleeper IDs)**

1. `npm run dev`
2. **More → Sleeper sync → Refresh player DB**  
   (Works without a live league ID for the NFL player catalog.)

**4A. One-command import (fastest)**

```bash
npm run seed:salaries -- --dry-run
npm run seed:salaries -- --link-email=garganese187@gmail.com
```

This renames seed teams to spreadsheet nicknames, replaces active contracts, imports ready rows from `data/ksm-salaries-long.csv`, queues unmatched players as discrepancies, sets the sync baseline, and links your email to K.YARD when the profile exists.

**4B. Commissioner Import UI (same data, more control)**

1. **More → Import contracts**.
2. Click **Rename site teams to spreadsheet names**.
3. Upload `data/ksm-salaries-long.csv` from the repo.
4. Confirm columns: `player`, `team_name`, `salary`, `contract_year`, `acquisition_type`.
5. On **map teams**, keep defaults (K.YARD → `@ownerone`, etc.).
6. **Dry run**. Prefer **Import ready + queue rest** if a few players are unmatched.
7. Spot-check Dashboard / your team page for K.YARD salaries.

**5. Mapping reference (local)**

| Spreadsheet | Site team after rename | Demo Sleeper username |
| --- | --- | --- |
| Garganese → K.YARD | K.YARD | `ownerone` (Andrew) |
| Beye → JSN Vorhees | JSN Vorhees | `ownertwo` |
| Bessette → Laces Out | Laces Out | `ownerthree` |
| Boudreau → Average Joe's | Average Joe's | `ownerfour` |
| Cote → Boutte-tang | Boutte-tang | `ownerfive` |
| Delmonico → Bad Bowers Movement | Bad Bowers Movement | `ownersix` |
| McShane → Deport the Competition | Deport the Competition | `ownerseven` |
| Moore → Empire In the Making | Empire In the Making | `ownereight` |
| Murphy → PMQ2x | PMQ2x | `ownernine` |
| Rossi → Your Sisters Azz | Your Sisters Azz | `ownerten` |
| Wilson → Wadd Sqaud | Wadd Sqaud | `ownereleven` |
| Winpenny → Team Fantasyfatigue | Team Fantasyfatigue | `ownertwelve` |

Do **not** run `seed:salaries` against a production Supabase project.

### D. Contracts spreadsheet import (general)

Column headers can vary — the mapping screen handles that. For the league go-live file, use the same Import UI; unresolved players queue as discrepancies.

### E. AAV CSV

1. Download/export FantasyPros average auction values for a **$350** budget (do not scrape).
2. **More → AAV upload** → map Player + Value (Position/Team help matching).
3. Review matches → confirm. History appears at the top of the page.

---

## 6. How Andrew tests Phase 6 (core pages)

### A. Unit tests

```bash
npm test
```

Includes rules, sync, import, and Phase 6 helpers (cap status, deadline, rookie pick display).

### B. Core pages (local, with Phase 3 seed)

1. Finish Phase 2–3 setup (migrations + `supabase/seed/phase3_local.sql`).
2. Sign up / sign in, claim a seed team (`ownerone`…`ownertwelve`), get commissioner approval if needed.
3. `npm run dev` → open [http://localhost:3000](http://localhost:3000).

| Page | Path | What to check |
| --- | --- | --- |
| Dashboard | `/` | Sortable league cap table; status badges; last synced; recent txns (may be empty until sync) |
| Teams | `/teams` | All 12 teams with cap bars → open one |
| Team detail | `/teams/[id]` | Cap bar, roster table (sticky player col), 3-year outlook, picks, dead cap |
| Players | `/players` | Search/filters; FA show AAV; bid helper shows max bid = your empty cap space |
| Transactions | `/transactions` | Filters by team / type / season (empty until baseline + sync) |
| Draft picks | `/draft-picks` | Team×season grid; rookie scale read-only (commissioner can edit via link) |

Also under **More**: Transactions, Draft picks, Audit log.

### C. Optional with live sync

After Phase 5 import sets baseline and you run **Sync now**, confirm dashboard recent transactions and `/transactions` fill in, and team pages show live roster salaries.

---

## 7. How Andrew tests Phase 7 (trade tool)

### A. Unit tests

```bash
npm test
```

Includes the existing three-team cap projection tests plus draft-pick move / outcome helpers.

### B. Trade planner (local, with Phase 3 seed)

1. Sign in as an approved owner (or commissioner).
2. Open **Trades** → **New trade** (`/trades/new`).
3. Confirm you can pick **2 teams** and optionally **Add team** for a third (no fourth).
4. Tap players / draft picks on each team; set the receiver for each asset.
5. Check **Before → after**: current + next two seasons, roster/IR counts, over-cap / over-roster warnings.
6. **Save trade** → copy the share link → open it while signed in as another approved member (`/trades/s/...`).
7. Confirm it appears under **My Trades**.
8. **Submit for commissioner review** (your team must be in the trade, unless you are commissioner).
9. As commissioner: **More → Trade review** (`/commissioner/trades`) → **Approve** or **Flag** with an optional note.
10. Confirm the dashboard alert for pending reviews (commissioner) and that the scenario shows the review status.

Remember: after approval, owners still complete the trade **in Sleeper**. This site only plans and reviews cap impact.

---

## 8. How Andrew tests Phase 8 (expiring + league year)

### A. Unit tests

```bash
npm test
```

Includes August 15 priority/cap cases plus projected-cap / rollover helpers.

### B. Local flow (Phase 3 seed)

1. Finish Phase 2–3 setup (migrations + `supabase/seed/phase3_local.sql`). Seed includes sample **2027 AAV** rows for players whose contracts end after 2026.
2. Sign in as commissioner → **More → Start new league year** (`/commissioner/league-year`).
3. Read the preview (expiring counts, dead cap clear, draft-pick window). Leave Sleeper ID blank for local seed, or paste a rollover ID.
4. Type **START** and confirm. Expect: season advances to 2027 offseason, ending-2026 contracts become `pending_expiring`, dead cap for 2026 cleared.
5. Open **Expiring contracts** (`/expiring` or dashboard alert/link).
6. As an owner of a team with expirings (or as commissioner on any team): choose **Re-sign** / **Release**, drag or use arrows for priority, **Save priority order**. Confirm projected cap updates.
7. Commissioner: **More → August 15 processing** → review the preview (who re-signs vs releases if nothing changes) → type **RUN**.
8. Confirm released players show as released and owners see the Sleeper drop reminder; re-signed players get a new 3-year `aav_resign` contract. Check `/audit` for both commissioner actions.

Optional: set the current season phase to `OFFSEASON` in Supabase before step 2 so the dashboard “Start the new league year?” alert appears.

### C. With a real Sleeper league

After the championship, the wizard tries to find the new league ID via `previous_league_id`. Always confirm the ID before START. Then run Sync now so rosters match the new season.

---

## 9. How Andrew tests Phase 9 (notifications + violations)

### A. Unit tests (no Gmail required)

```bash
npm test
```

Includes preference gating (violations always email), dry-run vs Gmail transport mode, and reminder day math.

### B. Dry-run email (recommended — no real Gmail)

1. Apply migration `20260309200000_phase9_notifications.sql` in Supabase if you have not already.
2. In `.env.local`, either leave `GMAIL_USER` / `GMAIL_APP_PASSWORD` blank **or** set `EMAIL_DRY_RUN=true`.
3. `npm run dev` and sign in.
4. Trigger any of these and watch the **terminal** for `[email:dry-run]` logs (subject, to, body):
   - Commissioner: edit a contract/dead cap so a team goes over / under the cap → violation open/resolve
   - Owner: submit a trade for review → commissioner notified
   - Commissioner: approve/flag a trade → teams notified
   - Commissioner: Start New League Year / upload AAV / Run August 15 → expiring emails
   - Sync now with new discrepancies → one batched commissioner email
5. Open the **bell** in the header → unread badge, mark one / mark all read.
6. **More → Email notifications** → toggle non-essential prefs; confirm violation note says they cannot be turned off.
7. **More → Violations** (commissioner) → open + resolved list. Team pages also show a banner when that team has open violations.

### C. Real Gmail (optional)

1. Create a Google App Password for the league Gmail account.
2. Set `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `SITE_URL`, and `EMAIL_DRY_RUN=false` (or remove it).
3. Repeat a trigger from section B and confirm the message arrives in the inbox (and spam folder once).

---

## 10. How Andrew tests Phase 10 (rules, polish, a11y, mobile)

### A. Unit tests

```bash
npm test
```

Includes `buildRulesDocument` cases (live settings values + defaults when settings are missing).

### B. League rules page

1. Finish earlier setup (migrations + optional seed). `npm run dev` → sign in as an approved member.
2. Open **More → League rules** (`/rules`), or **League rules** in the desktop sidebar.
3. Confirm the page explains cap, contracts, dead cap, rookie scale, expiring contracts, trades, and compliance in plain English, with amounts matching your settings (default seed: **$350** cap, **August 15**, etc.).
4. As commissioner: **More → League settings** → change something obvious (e.g. salary cap to `$360`, or deadline day) → save with an audit note → reload `/rules` and confirm the copy updated.
5. Jump links at the top of the rules page should scroll to each section.

### C. Polish / accessibility / mobile

1. On a phone or narrow browser window: bottom tabs show **Dashboard / Teams / Players / Trades / More** with readable labels; content clears the tab bar (including safe-area).
2. Wide tables (dashboard cap table, team roster, players, draft picks, commissioner contracts / rookie scale / violations) scroll horizontally with a **sticky first column**.
3. Keyboard: Tab to **Skip to main content**, then into nav and tables; focus rings should stay visible. Cap table sort buttons announce sort state.
4. Toggle light/dark and spot-check money colors still have icons/labels (not color alone).

---

## 11. Folder map

```
src/
  app/
    api/cron/                    # Protected sync + players routes
    actions/                     # Auth, claims, sync, settings, contracts, import, AAV, trades, expiring, notifications
    (protected)/                 # Dashboard, teams, players, trades, expiring, transactions, draft picks, rules
    (protected)/commissioner/    # Settings, contracts, import, AAV, violations, league-year, august-15, sync, claims, trades
    (protected)/audit/           # Read-only audit log
  components/league/             # Cap table, sticky tables, rules document, bid helper UI, outlook
  components/expiring/           # Deadline banner, team panel, year wizard, August 15
  components/trades/             # Planner, projection, My Trades, review queue
  components/notifications/      # Bell + email preference form
  lib/
    email/                       # sendEmail() + dry-run transport
    notifications/               # deliverNotifications, kinds, reminders
    league/                      # Cap status, loaders, labels, rules copy
    expiring/                    # Expiring loaders, Start New Year, August 15 runners
    trades/                      # Trade loaders + planner props
    sleeper/                     # Typed Sleeper client
    sync/                        # League sync engine
    rules/                       # Pure salary-cap rules engine
    import/                      # CSV parse, player/team match, dry-run builders
    audit/                       # Audit log writer
supabase/
  migrations/                    # SQL migrations (run in order)
  seed/phase3_local.sql          # Local/fake only — never on production
docs/
  DEPLOY.md                      # Vercel + env + crons + Gmail
  GO_LIVE.md                     # Real-league cutover checklist
.github/workflows/sync.yml       # Every 15 min → /api/cron/sync
vercel.json                      # Daily → /api/cron/players
```

---

## 12. Deploy and go-live (Phase 11)

Full click-by-click guides live under `docs/`:

| Doc | What’s in it |
| --- | --- |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Vercel import, production env vars, Supabase prod + migrations, GitHub Actions sync, Vercel daily player cron, Gmail App Password, domain notes |
| [docs/GO_LIVE.md](docs/GO_LIVE.md) | Checklist: commissioner email swap, secrets, first import, rookie scale, `EMAIL_DRY_RUN` off, invite owners, smoke tests |

### Quick pointers

1. Deploy `main` to Vercel; set every variable from `.env.example` (use Andrew’s email for `COMMISSIONER_EMAIL` in production).
2. Run the three SQL migrations on the **production** Supabase project (never the local seed).
3. GitHub Actions secrets: `SITE_URL` + `CRON_SECRET` (same secret as Vercel). Workflow: `.github/workflows/sync.yml` → `POST /api/cron/sync` every 15 minutes.
4. `vercel.json` schedules `/api/cron/players` daily at `0 8 * * *` UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` when that env var is set.
5. Keep `EMAIL_DRY_RUN=true` until the go-live checklist says to flip it off.

### How Andrew tests Phase 11

1. Merge this PR (or deploy the branch preview if you prefer a dry run).
2. Follow **docs/DEPLOY.md** through first deploy + one manual Actions sync.
3. Walk **docs/GO_LIVE.md** when ready for the real league (import → verify → invite). You do **not** need to finish go-live the same day as the merge.

---

## 13. Common commissioner tasks

| Task | Where |
| --- | --- |
| Sync Sleeper now / see history | More → Sleeper sync |
| Approve team claims | More → Team claims |
| Edit a salary / dead cap | More → Contract editor (note required) |
| Import existing contracts CSV | More → Import contracts (dry run → confirm + baseline) |
| Upload FantasyPros AAV CSV | More → AAV upload |
| Edit rookie scale | More → Rookie scale |
| League settings (cap, deadline, Sleeper ID) | More → League settings |
| Review planned trades | More → Trade review |
| Open / resolved violations | More → Violations |
| Start new league year | More → Start new league year |
| August 15 preview / run | More → August 15 processing |
| Read-only audit trail | Audit log |
| Plain-English rules (auto from settings) | League rules |

Owners complete adds, drops, and trades **in Sleeper**. This site tracks money and never writes to Sleeper.

---

## Questions?

If something fails, note the exact page, the command (if any), and the error text. After Phase 11, open a new request for anything beyond deploy/go-live (for example commissioner role-transfer UI).
