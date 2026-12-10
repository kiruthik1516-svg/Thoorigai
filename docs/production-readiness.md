# Production readiness and deployment

## Current release decision: NO-GO

v1.0.0 is not cleared for release: there is no isolated staging environment, and the gates below marked OPEN have no attached evidence. Do not tag or promote v1.0.0 while any of them is open.

The evidence ledger was first written on 2026-09-29. Rows revised on 2026-12-10 say so; treat the others as that old until re-checked.

## Evidence ledger

| Gate                | Current evidence                                                                                                                                                                                                                                                                       | Status                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Product flows       | (2026-12-10) Routes, services, tests and per-feature flow docs exist, including certificate revocation. Student CSV import and credit notes are not implemented.                                                                                                                       | OPEN - student import and credit notes are missing                                      |
| Automated quality   | On 2026-09-29, standalone typecheck/lint/unit/build and two consecutive local `pnpm test:ci` runs passed; each run passed 20 pgTAP, 25 integration, and 47 E2E tests with coverage and build budgets met. Evidence is recorded in the [v1.0.0 checklist](release/v1.0.0-checklist.md). | OPEN - local evidence only; clean-checkout and hosted CI are pending                    |
| Database            | Owner-provided CLI output reported successful cloud migrations through `20260929024205`; four newer migrations were added afterward. Live history was not queried during this pass.                                                                                                    | OPEN - staging project ref, access token, and database password are missing             |
| Auth/RLS            | Local pgTAP and role tests are configured; staging role/RLS behavior has not been independently verified. (2026-12-10) Admins and moderators need an authenticator code; see [multi-factor sign-in](operations/mfa.md).                                                                | OPEN - staging verification is missing                                                  |
| Sentry and alerting | `SENTRY_DSN` is empty in the current local environment, so no synthetic event was sent. Protected upload token, project/org, alert destinations, source-map association, and a delivered test alert are not confirmed.                                                                 | OPEN - local DSN is empty; event, source maps, and alert acknowledgement are unverified |
| Backups/restore     | Backup/PITR configuration, marker, scratch-project restore, measured RPO/RTO, and owner sign-off are not attached.                                                                                                                                                                     | OPEN - staging and a scratch restore target are required                                |
| Accessibility       | Axe tests exist; deployed Lighthouse ≥95 and manual WCAG contrast/keyboard review are not measured. The [current demo](https://ttk-lemon.vercel.app) returned 404 for `/login` and `/verify/...` during this check, so it cannot stand in for the release deployment.                  | OPEN - release deployment and manual review are missing                                 |
| Scale               | k6 scripts, synthetic-volume SQL, and indexed query plans are documented; no target-volume data, 100-user run, p95, or LCP result exists.                                                                                                                                              | OPEN - target environment and k6 run are missing                                        |
| Print               | PDF text and A4 dimensions have local coverage; reviewed Chromium visual baselines and font rendering evidence are not attached.                                                                                                                                                       | OPEN - real invoice and certificate A4 review is missing                                |
| CI checks           | (2026-12-10) Run results are in [Actions](https://github.com/kiruthik1516-svg/Thoorigai/actions). The Security workflow's "Security passed" job is meant to be a required check alongside CI; branch protection has not been confirmed.                                                | OPEN - required checks not confirmed                                                    |
| Legal/business      | License holder/terms, GSTIN and tax configuration, invoice/credit-note accounting policy, retention, and customer-facing verification wording need owner approval.                                                                                                                     | OPEN - owner/legal decisions are required                                               |

## Deployment configuration

Set environment values only in the relevant Vercel/GitHub Environment. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only and never expose it in client bundles. Required and optional values are described in `.env.example` and [the local setup guide](database/local-development.md). Use distinct local, staging, and production Supabase projects; configure exact auth site/redirect URLs and ensure a controlled administrator onboarding path.

`vercel.json` targets `bom1` per the requested India deployment region. Confirm that the Supabase project's region matches before performance sign-off. The app uses Supabase Data API for application queries; migrations and any future direct PostgreSQL maintenance should use the appropriate database connection, not a client-side secret.

## Deployment workflow behaviour

The `Deploy` workflow only succeeds when something was really deployed. Staging and production fail immediately, naming the missing values, if their GitHub Environment is not fully configured. Pull-request previews are optional: without `VERCEL_TOKEN` the preview job shows as skipped.

## Required release sequence

1. Resolve the legal/business decisions in `docs/release/v1.0.0-checklist.md`.
2. Review all uncommitted changes, secret-scan the complete repository, and create a clean commit on the release branch.
3. From a clean checkout, run the exact commands in the release checklist twice and retain both outputs.
4. On an isolated staging Supabase project, reconcile migration history, dry-run the pending forward migrations, apply them, and run pgTAP plus the full authenticated smoke/E2E set.
5. Verify that course materials and invoice cache buckets are private and that storage reads/writes are authorized.
6. Verify Sentry delivery and alert routing, perform and time a restore drill, then capture the actual backup/PITR marker.
7. Run the 100-user k6 profile against target-volume synthetic data; retain p95/p99, error rate, `EXPLAIN ANALYZE`, LCP, and client bundle reports.
8. Review accessibility and A4 invoice/certificate print output in Chromium; record actual Lighthouse scores.
9. Obtain required human approval in the production GitHub Environment. Deploy, smoke-test, and follow the rollback/forward-fix procedure if any gate fails.
10. Create the release tag and GitHub release only after all evidence is attached and owners sign off.

## Security incident note

The project owner pasted a Supabase secret-style key into the conversation and local editor context earlier. Treat that credential as exposed: rotate/revoke it in Supabase, update local and Vercel server-only environment settings, redeploy, and verify it is absent from the browser bundle and Git history. This repository does not include or repeat the key value.

- [x] Rotation confirmed (date and who checked, never the key itself): reported done by the project owner on 2026-12-10; `/api/ready` returned 200 that day.

## Release evidence record

For every release, record the commit SHA, lockfile hash, CI run URL, migration history before/after, backup/PITR marker, restore result and measured duration, staging/production deployment URLs, smoke results, Lighthouse and load-test reports, approver identities, and rollback/forward-fix owner. Do not store credentials or student data in the record.
