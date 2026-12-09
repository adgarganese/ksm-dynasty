# Kon Su Ming Dynasty

Salary-cap companion site for our 12-team Sleeper dynasty league. Sleeper stays the source of truth for rosters and trades; this site adds contracts, the $350 hard cap, dead cap, and commissioner tools.

**Phase 1 status:** app scaffold only (Next.js, theme, navigation). No login, sync, or cap math yet.

---

## What you need on your computer

- **Node.js 20+** (LTS is fine) — [nodejs.org](https://nodejs.org)
- **Git**
- A free **Supabase** account (we create the project below; the app does not talk to it until Phase 2)
- Optional: **Cursor** or VS Code to edit the repo

---

## 1. Clone and run locally

1. Open a terminal.
2. Clone the repo (use HTTPS or SSH — whichever you already use with GitHub):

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

5. You can leave Supabase keys blank for Phase 1. The site runs without them.
6. Start the dev server:

   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000) in your browser.
8. Check:
   - Sidebar on a wide window; bottom tabs on a narrow/phone-sized window
   - Theme toggle (sun/moon) switches light and dark
   - Dashboard / Teams / Players / Trades / More all open placeholder pages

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

## 2. Create a Supabase project (click-by-click)

You only need this so the keys are ready for Phase 2 (auth). Phase 1 does not call Supabase yet.

1. Go to [https://supabase.com](https://supabase.com) and sign in (GitHub login is fine).
2. Click **New project**.
3. Pick your organization (or create one).
4. Fill in:
   - **Name:** something like `ksm-dynasty`
   - **Database password:** generate a strong password and **save it in a password manager** (you need it for DB tools later; it is not the same as the API keys)
   - **Region:** closest to most owners (e.g. East US if everyone is Eastern Time)
5. Click **Create new project** and wait until it finishes provisioning.
6. In the left sidebar open **Project Settings** (gear), then **API**.
7. Copy into `.env.local`:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`  
     Treat service_role like a root password. Never paste it into client code or commit it.
8. Leave `COMMISSIONER_EMAIL` as `mrossi4099@gmail.com` unless that changes.
9. Generate a long random string for `CRON_SECRET` (you can use a password generator). Save it for later sync jobs.
10. `SLEEPER_LEAGUE_ID`, Gmail, and `SITE_URL` can wait until those phases.

Auth, tables, and Row Level Security are **not** set up in Phase 1. Do not enable anything special yet beyond creating the project and copying keys.

---

## 3. Folder map (for later phases)

```
src/
  app/                 # Routes (Dashboard, Teams, Players, Trades, More)
  components/          # UI shell + shadcn components
  lib/
    rules/             # Cap / contract pure functions (Phase 3)
    supabase/          # Client stubs (wired in Phase 2)
    format.ts          # Money display helpers
    nav.ts             # Primary navigation
```

---

## 4. Deploy

Not in Phase 1. When we get there: Vercel + the same env vars, GitHub Actions for the 15-minute sync, and Gmail App Password for email. See `DECISIONS.md` for choices already locked.

---

## Questions?

If something fails while running locally, note the exact command and error text. Phase 2 will add signup/login once this shell looks good.
