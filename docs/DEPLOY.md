# Production deploy — Kon Su Ming Dynasty

Plain-English, click-by-click guide to put the site on **Vercel**, wire **Supabase** production, schedule sync jobs, and prepare email. Secrets stay in dashboards — never paste real keys into chat or commit them.

For the ordered go-live checklist (import, smoke tests, invite owners), see [GO_LIVE.md](./GO_LIVE.md).

---

## What you will end up with

| Piece | Where it lives |
| --- | --- |
| Next.js app | Vercel (Hobby/free is fine) |
| Database + Auth | Supabase project (production) |
| League sync every 15 minutes | GitHub Actions → `POST /api/cron/sync` |
| Player DB once per day | Vercel Cron → `/api/cron/players` (`vercel.json`) |
| Outbound email | Gmail App Password via `sendEmail()` (or dry-run until ready) |

Repo: `adgarganese/ksm-dynasty` (private). Pattern matches PlayRate: GitHub + Vercel.

---

## 0. Before you start (gather these)

You need values you control. Do **not** invent placeholders as real secrets.

1. **Supabase** project URL, anon key, service role key (or create a new production project in §1).
2. A long random **`CRON_SECRET`** (password manager → generate 32+ characters). Use the **same** value in Vercel and GitHub Actions.
3. **`SLEEPER_LEAGUE_ID`** when you are ready for the live league (also editable later under commissioner settings).
4. **`COMMISSIONER_EMAIL`** — for go-live this should be **Andrew’s real email** (see [GO_LIVE.md](./GO_LIVE.md)). Local/dev may override to the tester account (e.g. `garganese187@gmail.com`) or a comma-separated list; never leave a tester email in Vercel Production.
5. Optional until emails matter: league **Gmail** address + **App Password**.
6. Optional: custom **domain** name (still TBD — Vercel `*.vercel.app` URL works until then).

---

## 1. Supabase production project

Use a **dedicated** project for production (do not reuse a throwaway local seed project if it still has fake teams/contracts you care about mixing up).

### 1.1 Create the project

1. Open [https://supabase.com](https://supabase.com) and sign in.
2. **New project**.
3. Name e.g. `ksm-dynasty-prod`.
4. Generate a strong database password → save it in a password manager.
5. Pick a region close to most owners (e.g. East US).
6. Create the project and wait until it is ready.

### 1.2 Copy API keys

1. Left sidebar → **Project Settings** (gear) → **API**.
2. Copy and store safely:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** → `SUPABASE_SERVICE_ROLE_KEY` (server only — never in the browser)

### 1.3 Auth settings (production)

1. **Authentication** → **Providers** → **Email** → Enabled.
2. Turn **Confirm email** **ON** for real owners (they must click the confirm link).
3. **Authentication** → **URL Configuration**:
   - **Site URL:** your production site URL (Vercel URL first, e.g. `https://ksm-dynasty.vercel.app`; update again if you add a custom domain).
   - **Redirect URLs** — add (adjust host if yours differs):
     - `https://YOUR-VERCEL-HOST/auth/callback`
     - `https://YOUR-VERCEL-HOST/auth/callback?next=/claim`
     - `https://YOUR-VERCEL-HOST/auth/callback?next=/update-password`
4. Save.

You can finish URL Configuration **after** the first Vercel deploy when you know the exact hostname.

### 1.4 Run SQL migrations (in order)

In Supabase → **SQL Editor** → **New query**, paste and **Run** each file from the repo, in this order:

1. `supabase/migrations/20251209200000_auth_roles.sql`
2. `supabase/migrations/20251209210000_data_model.sql`
3. `supabase/migrations/20260309200000_phase9_notifications.sql`

**Do not** run `supabase/seed/phase3_local.sql` on production. That seed is fake data for local testing only.

---

## 2. Deploy to Vercel

### 2.1 Import the GitHub repo

1. Open [https://vercel.com](https://vercel.com) and sign in with GitHub (same account that can see `adgarganese/ksm-dynasty`).
2. **Add New…** → **Project**.
3. Import **`adgarganese/ksm-dynasty`**.
4. Framework preset should detect **Next.js**. Leave build defaults:
   - Build command: `next build` (or Vercel default)
   - Output: Next.js defaults
   - Root directory: repo root
5. Do **not** deploy yet until env vars are set (or deploy once knowing the first build may fail without keys — then set env and redeploy).

### 2.2 Environment variables (Production)

In the Vercel project → **Settings** → **Environment Variables**, add these for **Production** (and Preview if you want PR previews to work against the same or a staging Supabase):

| Name | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role — Production only if possible |
| `COMMISSIONER_EMAIL` | Andrew’s go-live email (lowercase) |
| `SLEEPER_LEAGUE_ID` | Live Sleeper league ID when ready |
| `SITE_URL` | Public site origin, **no trailing slash** (e.g. `https://ksm-dynasty.vercel.app`) |
| `CRON_SECRET` | Same long random string used in GitHub Actions |
| `GMAIL_USER` | League Gmail (optional until emails go live) |
| `GMAIL_APP_PASSWORD` | 16-char App Password (optional until emails go live) |
| `EMAIL_DRY_RUN` | `true` until you are ready to send real mail; then `false` or delete |

Also listed in repo root `.env.example`.

### 2.3 Deploy

1. **Deployments** → redeploy the latest commit on `main` (or push a commit after merge).
2. Open the deployment URL. You should see **Sign in** (site is private).
3. Copy the final hostname into:
   - Vercel `SITE_URL`
   - Supabase Auth **Site URL** + **Redirect URLs**
   - GitHub Actions secret `SITE_URL` (§3)

### 2.4 Custom domain (optional — name still TBD)

When Andrew picks a domain:

1. Vercel project → **Settings** → **Domains** → add the domain and follow DNS instructions.
2. Update `SITE_URL` to `https://your-domain`.
3. Update Supabase Auth Site URL + Redirect URLs to the new host.
4. Update GitHub Actions `SITE_URL` secret.
5. Redeploy (or wait for the next deploy) so emails and absolute links use the new origin.

Until then, the `*.vercel.app` URL is fine.

---

## 3. GitHub Actions — 15-minute league sync

Workflow file: [`.github/workflows/sync.yml`](../.github/workflows/sync.yml).

It runs on a schedule (`*/15 * * * *` UTC) and on **workflow_dispatch** (manual). It calls:

`POST ${SITE_URL}/api/cron/sync`  
with header `Authorization: Bearer ${CRON_SECRET}`.

That is the same protected route the commissioner **Sync now** button uses (different trigger label).

### 3.1 Repository secrets

1. GitHub → `adgarganese/ksm-dynasty` → **Settings** → **Secrets and variables** → **Actions**.
2. **New repository secret**:
   - `SITE_URL` = production origin, no trailing slash (must match Vercel `SITE_URL`)
   - `CRON_SECRET` = **exactly** the same value as Vercel `CRON_SECRET`

### 3.2 Enable Actions + smoke test

1. **Actions** tab → ensure workflows are allowed for the repo.
2. Open **Sleeper league sync** → **Run workflow** → run on `main`.
3. Expect a green check. If it fails:
   - Missing secrets → fix §3.1
   - `401 Unauthorized` → `CRON_SECRET` mismatch between GitHub and Vercel
   - `500` / curl error → open Vercel function logs; often missing Supabase keys or league ID
4. After it succeeds, in the app as commissioner open **More → Sleeper sync** and confirm a new **Sync history** row (trigger from cron).

Scheduled runs keep the free Supabase project from pausing for inactivity (brief design).

---

## 4. Vercel Cron — daily Sleeper player database

Config file: [`vercel.json`](../vercel.json):

```json
{
  "crons": [
    {
      "path": "/api/cron/players",
      "schedule": "0 8 * * *"
    }
  ]
}
```

- Schedule is **once per day** at `08:00 UTC` (3:00 AM America/New_York during EST; 4:00 AM during EDT).
- Hobby plan only allows daily crons — that is why the **15-minute** job lives in GitHub Actions, not Vercel.
- Route handler: `src/app/api/cron/players/route.ts` (GET and POST). Auth: `CRON_SECRET` via `Authorization: Bearer …` or `x-cron-secret`.
- When `CRON_SECRET` is set in the Vercel project env, Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically.

### Verify

1. After deploy, Vercel → project → **Settings** → **Cron Jobs** — confirm `/api/cron/players` is listed.
2. Optional: commissioner UI **Refresh player DB**, or:

   ```bash
   curl -X POST "https://YOUR-SITE/api/cron/players" \
     -H "Authorization: Bearer YOUR_CRON_SECRET"
   ```

3. Confirm `players` rows in Supabase (QB/RB/WR/TE).

---

## 5. Gmail App Password (outbound email)

Email goes through `src/lib/email/send.ts` (`sendEmail()`). Behavior:

- `EMAIL_DRY_RUN=true` **or** missing Gmail creds → logs `[email:dry-run]` and does **not** send.
- Gmail creds set **and** dry-run off → real send via Nodemailer.

### 5.1 Create an App Password

1. Use a dedicated league Gmail (recommended) that Andrew controls.
2. Turn on 2-Step Verification for that Google account.
3. Google Account → **Security** → **App passwords** → create one labeled e.g. `ksm-dynasty`.
4. Copy the 16-character password into Vercel as `GMAIL_APP_PASSWORD`.
5. Set `GMAIL_USER` to that Gmail address.
6. Keep `EMAIL_DRY_RUN=true` until the go-live checklist says to flip it off.

### 5.2 Later: Resend + custom domain

`sendEmail()` is wrapped so we can swap to Resend when DNS for a league domain is ready. No code change required for initial Gmail go-live.

---

## 6. Production smoke checks (after first deploy)

1. Open the site → **Sign in** / **Sign up** works.
2. Sign up with `COMMISSIONER_EMAIL` → account is commissioner.
3. **More → Sleeper sync** → **Sync now** (needs `SLEEPER_LEAGUE_ID` or settings league ID).
4. Manual GitHub Actions sync (§3.2).
5. Trigger a dry-run email path (e.g. trade submit) and confirm either terminal/Vercel logs show dry-run **or** inbox receives mail if dry-run is off.
6. Light + dark toggle; mobile bottom tabs still usable.

Then follow [GO_LIVE.md](./GO_LIVE.md) for the real-league cutover.

---

## 7. Common failures

| Symptom | Likely fix |
| --- | --- |
| Build fails on missing env | Set public Supabase vars in Vercel; redeploy |
| Login redirect loops / reset broken | Fix Supabase Auth Site URL + Redirect URLs to match `SITE_URL` |
| Cron 401 | Align `CRON_SECRET` in Vercel and GitHub; no extra spaces |
| Sync 500 “No Sleeper league ID” | Set `SLEEPER_LEAGUE_ID` or commissioner settings |
| Emails never arrive | Check `EMAIL_DRY_RUN`, Gmail App Password, spam folder |
| Actions skipped on schedule | Private-repo Actions minutes / workflow enabled; use **Run workflow** to test |
