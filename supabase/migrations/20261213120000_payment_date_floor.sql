-- ══════════════════════════════════════════════════════════════════════════
-- Migration: payment dates start in 2020 (decision 2026-12-05)
--
--   record_payment refused future dates but accepted any past one, so a typo such as 2006 for
--   2026 was saved and pushed the payment out of every report period. The table now refuses
--   payment dates before 1 January 2020, whatever writes them (no existing payment is that
--   early; the earliest is 2026). The API and the payment form apply the same floor first.
-- ══════════════════════════════════════════════════════════════════════════

alter table public.payments
  add constraint payments_payment_date_from_2020 check (payment_date >= date '2020-01-01');
