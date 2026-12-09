# Kon Su Ming Dynasty

Salary-cap companion site for our 12-team Sleeper dynasty league. Sleeper stays the source of truth for rosters and trades; this site adds contracts, the $350 hard cap, dead cap, and commissioner tools.

**Phase 2 status:** signup / login / password reset, private app gate, team claims with commissioner approval, commissioner bootstrap, and RLS on auth tables.

---

## What you need on your computer

- **Node.js 20+** (LTS is fine) — [nodejs.org](https://nodejs.org)
- **Git**
- A free **Supabase** account
- Optional: **Cursor** or VS Code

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
6. Start the dev server:

   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000) — you should land on **Sign in** (the app is private).

Useful scripts:

| Command                | What it does               |
| ---------------------- | -------------------------- |
| `npm run dev`          | Local development server   |
| `npm run build`        | Production build           |
| `npm run start`        | Serve the production build |
| `npm run lint`         | ESLint                     |
| `npm run format`       | Prettier write             |
| `npm run format:check` | Prettier check             |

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
10. `SLEEPER_LEAGUE_ID` can stay blank for Phase 2 demo claims (seeded usernames). Add it when you are ready to match live Sleeper league members.

---

## 3. Enable Supabase Auth (click-by-click)

### 3.1 Turn on Email / Password

1. In the Supabase dashboard, open your project.
2. Left sidebar → **Authentication**.
3. Open **Providers** (under Configuration / Sign In / Providers, depending on the UI).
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

### 3.3 Run the database migration

In the Supabase dashboard:

1. Left sidebar → **SQL Editor**.
2. Click **New query**.
3. Open this file from the repo and paste its full contents into the editor:  
   `supabase/migrations/20251209200000_auth_roles.sql`
4. Click **Run**. You should see success (no error).
5. (Local demo teams) New query → paste `supabase/seed/local_teams.sql` → **Run**.  
   This creates 12 fake teams with Sleeper usernames `ownerone` … `ownertwelve`.

Optional later: install the Supabase CLI and use `supabase db push` instead of paste-and-run.

---

## 4. How Andrew tests Phase 2 (click-by-click)

### A. Commissioner bootstrap

1. Start the app (`npm run dev`) with `.env.local` filled in.
2. Open [http://localhost:3000/signup](http://localhost:3000/signup).
3. Create an account with email **`mrossi4099@gmail.com`** and any password ≥ 8 characters.
4. After signup/sign-in you should be able to open **Team claims** (sidebar or More). Your role badge should say **commissioner**.
5. Claim a demo team if you want (e.g. username `ownertwelve`) so the commissioner also owns a team.

### B. Owner signup + claim

1. Open a private/incognito window (or sign out).
2. Go to **Sign up** and create a second account with a normal email (not the commissioner email).
3. You should be sent to **Claim your team**.
4. Enter a seeded username, e.g. `ownerone` → **Submit claim**.
5. You should land on **Waiting for approval**.

### C. Commissioner approves

1. Back in the commissioner browser session, open **Team claims**.
2. Find the pending claim → click **Approve**.
3. In the owner session, refresh or go to `/` — the dashboard should load (approved member).

### D. Password reset

1. Sign out → **Forgot password**.
2. Enter the account email → **Send reset link**.
3. In Supabase → **Authentication** → **Users**, open the user if needed; or check the inbox if Confirm/reset emails are enabled.
4. Open the reset link → choose a new password on **Update password**.

### E. One account per team

1. Try claiming `ownerone` again from a third account (after it is already approved).  
   The claim should fail with a clear error that the team is already linked.

---

## 5. Folder map

```
src/
  app/
    (auth)/            # login, signup, forgot/update password
    (protected)/       # private app pages + claim / commissioner
    auth/callback/     # Supabase email/code redirect handler
    actions/           # Server Actions (auth + claims)
  components/
    auth/              # Forms and claim review UI
    layout/            # Shell, sidebar, mobile tabs
  lib/
    auth/              # Permissions + profile bootstrap
    sleeper/           # Username / league membership lookup
    supabase/          # Browser, server, admin, proxy session helpers
supabase/
  migrations/          # SQL migrations (run in Supabase SQL editor)
  seed/                # Local demo teams
```

---

## 6. Deploy

Not in Phase 2. Later: Vercel + the same env vars, Auth redirect URLs updated to the production domain, GitHub Actions for the 15-minute sync, and Gmail App Password for email.

---

## Questions?

If something fails, note the exact page, the command (if any), and the error text. Phase 3 adds the data model, rules engine, and tests.
