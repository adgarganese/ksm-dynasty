# Go-live checklist — Kon Su Ming Dynasty

Use this when cutting over from local/demo to the **real** 12-team league. Complete [DEPLOY.md](./DEPLOY.md) first (Vercel up, Supabase migrations applied, `SITE_URL` + `CRON_SECRET` wired).

Check items in order. Do not invent secret values — only use ones you created.

---

## A. Accounts and commissioner bootstrap

- [ ] Production Supabase has **Confirm email ON**.
- [ ] Vercel `COMMISSIONER_EMAIL` is set to **Andrew’s real email** (not `mrossi4099@gmail.com` — that address was for early local testing only).
- [ ] Redeploy after changing `COMMISSIONER_EMAIL` so the new value is live.
- [ ] Andrew signs up / signs in with that email → profile is **commissioner**.
- [ ] Password reset email works (Supabase redirect URLs include `/auth/callback?next=/update-password`).

---

## B. Secrets and environment (production)

Confirm in **Vercel → Settings → Environment Variables** (Production):

- [ ] `NEXT_PUBLIC_SUPABASE_URL`
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY`
- [ ] `COMMISSIONER_EMAIL` (Andrew)
- [ ] `SITE_URL` (no trailing slash; matches the live hostname)
- [ ] `CRON_SECRET` (long random; matches GitHub Actions secret)
- [ ] `SLEEPER_LEAGUE_ID` (live league) **or** set the same ID under **More → League settings**
- [ ] `GMAIL_USER` / `GMAIL_APP_PASSWORD` when ready to send mail
- [ ] `EMAIL_DRY_RUN=true` until section F

Confirm in **GitHub → Settings → Secrets → Actions**:

- [ ] `SITE_URL`
- [ ] `CRON_SECRET` (identical to Vercel)

---

## C. Sync and player database

- [ ] Actions → **Sleeper league sync** → **Run workflow** succeeds.
- [ ] Wait for (or trigger) a scheduled run; commissioner **More → Sleeper sync** shows history.
- [ ] **Refresh player DB** once (or wait for Vercel daily cron at 08:00 UTC) so player matching works for import/AAV.
- [ ] Vercel **Cron Jobs** lists `/api/cron/players`.
- [ ] Spot-check Supabase: `teams` / `players` / `sync_runs` look sane. Until contracts import, discrepancies for “rostered without contract” are expected.

---

## D. First contracts import (real spreadsheet)

Converted long CSV lives in the project store for mapping reference (`owner`, `team_name`, `player`, `salary`, `contract_year`, `acquisition_type`). Export/upload whatever CSV Andrew uses; headers are mapped in the UI.

- [ ] Commissioner: **More → Import contracts**.
- [ ] Upload CSV → map columns (Player, Team/Owner, Salary, Contract year **or** Final season; optional acquisition type).
- [ ] **Dry run** → fix blocked rows (player/team overrides).
- [ ] Review Sleeper cross-check warnings (rostered with no salary / import not on roster).
- [ ] Set **baseline timestamp** (defaults to now) + audit note.
- [ ] **Confirm import + set baseline**.
- [ ] Spot-check: `contracts` rows, `league_settings.baseline_timestamp` set, `audit_log` entry.
- [ ] **Sync now** again — only transactions **after** the baseline create/modify contracts; older ones stay ignored.

---

## E. Rookie scale, settings, rules

- [ ] **More → Rookie scale** — enter all pick salaries (1.01–2.12 + rounds 3–5). Warning clears when complete.
- [ ] **More → League settings** — confirm league name, cap ($350), deadline (Aug 15), timezone `America/New_York`, Sleeper league ID.
- [ ] Open **League rules** (`/rules`) and spot-check that copy matches those settings.
- [ ] Dashboard cap table: all 12 teams, roster counts, compliant / near / over badges.

---

## F. Email: turn off dry-run

- [ ] Gmail App Password created and set on Vercel (`GMAIL_USER`, `GMAIL_APP_PASSWORD`).
- [ ] Set `EMAIL_DRY_RUN=false` **or** delete the variable → **Redeploy**.
- [ ] Trigger one safe notification (e.g. submit a test trade for review, or a commissioner’s own test path) and confirm the message arrives (check spam once).
- [ ] If anything looks wrong, set `EMAIL_DRY_RUN=true` again and redeploy immediately.

---

## G. Invite owners and claims

- [ ] Share the production URL with the 12 owners.
- [ ] Each owner: sign up → confirm email → **Claim team** with their Sleeper username.
- [ ] Commissioner: **More → Team claims** → approve each match (one account per team).
- [ ] Owners can open Dashboard, their Team page, Players (bid helper), Trades, Expiring (when applicable), Rules.

---

## H. Smoke tests (real league)

- [ ] Cap used / space matches expectations for 2–3 teams vs the spreadsheet.
- [ ] Dead-cap rules still only for in-season `free_agent` cuts ≥ $10 (no need to force a cut — spot-check settings + rules page).
- [ ] Trade planner: 2–3 teams, before/after, save/share, submit → commissioner approve/flag.
- [ ] Notification bell shows in-app items; email prefs under **More → Email notifications** (violations cannot be turned off).
- [ ] Mobile: bottom tabs + sticky first column on wide tables.
- [ ] Light/dark toggle.

---

## I. Ongoing ops (after go-live)

| Task | Where |
| --- | --- |
| Sync now / history | More → Sleeper sync |
| Approve claims | More → Team claims |
| Edit contracts / dead cap | More → Contract editor (note required) |
| Import / re-import caution | Prefer editor for one-offs; import sets baseline |
| AAV CSV each offseason | More → AAV upload |
| Start new league year | More → Start new league year (after championship) |
| August 15 processing | More → August 15 processing (Preview → RUN) |
| Trade review | More → Trade review |
| Violations | More → Violations |
| Audit trail | Audit log |

August 15 **reminders** (7-day / 1-day) ride the 15-minute GitHub Actions sync; the deadline **run** itself is commissioner-triggered for v1.

---

## J. Still deferred / Andrew inputs

- [ ] Final **custom domain** name (optional; update DNS + `SITE_URL` + Supabase Auth URLs when ready).
- [ ] Optional later: swap Gmail → Resend on the league domain.
- [ ] Commissioner **role transfer** UI (not built yet — change `COMMISSIONER_EMAIL` + DB role carefully if needed before that ships).

Target ready date from preferences: **May 1, 2027** (before rookie draft). Early deploy + import can happen well before that.
