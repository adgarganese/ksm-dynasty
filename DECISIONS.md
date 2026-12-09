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
| Supabase      | Env vars documented; client stubs only under `src/lib/supabase/`                           | No auth/sync wiring until Phase 2                                                                          |
| Lint / format | ESLint (next) + Prettier (+ `prettier-plugin-tailwindcss`)                                 | Brief quality bar                                                                                          |
| Hosting       | Not deployed in Phase 1                                                                    | Stop after local scaffold; Vercel later                                                                    |

## Deferred (later phases)

- Auth, team claims, RLS
- Rules engine + Vitest
- Sleeper sync + cron
- Cap UI, trade tool, commissioner tools, notifications, Vercel deploy
