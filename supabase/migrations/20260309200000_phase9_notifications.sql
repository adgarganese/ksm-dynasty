-- Phase 9: email preference columns on profiles.
-- Violation emails are always on (no toggle column).

alter table public.profiles
  add column if not exists email_trades boolean not null default true,
  add column if not exists email_expiring boolean not null default true,
  add column if not exists email_discrepancies boolean not null default true;

comment on column public.profiles.email_trades is
  'Opt-in for trade review submitted / approved / flagged emails.';
comment on column public.profiles.email_expiring is
  'Opt-in for expiring-contract, AAV-ready, reminder, and August 15 emails.';
comment on column public.profiles.email_discrepancies is
  'Opt-in for batched sync discrepancy emails (commissioner).';
