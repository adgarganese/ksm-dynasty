# Kon Su Ming Dynasty

Salary-cap companion site for our 12-team Sleeper dynasty league. Sleeper stays the source of truth for rosters and trades; this site adds contracts, the $350 hard cap, dead cap, and commissioner tools.

**Phase 4 status:** Sleeper sync (player DB, league/users/rosters, idempotent transactions with baseline gate, traded picks, rookie drafts, discrepancy queue, sync history), protected cron routes, GitHub Actions workflow, Vercel daily player cron, and commissioner **Sync now**.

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

5. Fill in Supabase values (sections 2–3 below). Keep `COMMISSIONER_EMAIL=mrossi4099@gmail.com`.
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
8. Leave `COMMISSIONER_EMAIL` as `mrossi4099@gmail.com`.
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

If you already ran the Phase 2 file, only run the Phase 3 file. Phase 4 does **not** add a new migration (it uses the Phase 3 sync tables).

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
   - `transactions_processed` may list IDs with `ignored_reason = awaiting_baseline` until Phase 5 import sets the baseline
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

1. Deploy to Vercel with the same env vars (`CRON_SECRET`, `SUPABASE_*`, `SLEEPER_LEAGUE_ID`, `SITE_URL=https://your-app.vercel.app`).
2. In the GitHub repo → **Settings → Secrets and variables → Actions**, add:
   - `SITE_URL` = your Vercel URL (no trailing slash)
   - `CRON_SECRET` = same value as in Vercel env
3. Open **Actions → Sleeper league sync → Run workflow** to test once.
4. The scheduled job in `.github/workflows/sync.yml` calls `POST /api/cron/sync` every 15 minutes.

### E. Vercel daily player cron

`vercel.json` schedules `GET/POST /api/cron/players` at `0 8 * * *` UTC (3:00 AM America/New_York during EST). Vercel sends `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set in the project env.

---

## 5. Folder map

```
src/
  app/
    api/cron/          # Protected sync + players routes
    actions/sync.ts    # Commissioner Sync now
    (protected)/commissioner/sync/
  lib/
    sleeper/           # Typed Sleeper client (docs-verified fields)
    sync/              # League sync engine, reconcile, violations
    rules/             # Pure salary-cap rules engine
supabase/
  migrations/          # SQL migrations (run in order)
  seed/phase3_local.sql
.github/workflows/sync.yml
vercel.json            # Daily player DB cron
```

---

## 6. Deploy

Partial in Phase 4 (workflow + vercel cron files). Full Vercel go-live checklist stays in the final deployment phase.

---

## Questions?

If something fails, note the exact page, the command (if any), and the error text. Phase 5 adds commissioner settings, contract editor, rookie scale entry, and spreadsheet import (which sets the sync baseline).
