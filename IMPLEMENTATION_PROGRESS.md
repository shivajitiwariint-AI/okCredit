# Digital Khata implementation progress

29 December 2026 · Local Next.js and MariaDB

| Stage | Completed work | Evidence |
|---|---|---|
| Review | Checked the existing Next.js conventions, page, API, sessions, schemas, live columns, record counts and QA helpers. | [Migration notes](DATABASE_MIGRATION.md) |
| Data | Backed up both databases, applied additive migrations, compared original row digests and retained legacy records. | [Runner](scripts/workflow.mjs) |
| Accounting | Centralized integer paise parsing, signed movement, totals and chronological balances. Apply filters after accumulation. | [Finance logic](lib/finance.js) |
| API | Added owner-scoped single-record writes, version checks, private files, edit history and atomic restore. | [Ledger service](lib/ledger.js) |
| Interface | Kept the existing shell, account, reminders, reports and theme. Added party-bound forms, live balances, grouped history, sticky actions and a read-only global view. | [Ledger](qa-artifacts/ledger.png) · [History](qa-artifacts/history.png) |
| Reporting | Added server-generated PDF and XLSX with the same filters and signed amounts as the screen. | [Export handler](app/api/export/route.js) |
| Validation | Built with Next.js 16.5.3 and ran Chromium, API, SQL, file content and viewport checks. | [Functional results](FUNCTIONAL_TEST_REPORT.md) · [Regression](REGRESSION_TEST_REPORT.md) |

The party list remains the dashboard. A selected history row opens its party ledger and highlights the entry. Back restores the prior report filters. Reminders exclude settled parties. Current outstanding balances include the full ledger. Filtered totals include matching entries only.

The project remained local. No deployment or GitHub push occurred. The current readiness decision is in [FINAL_READINESS_REPORT.md](FINAL_READINESS_REPORT.md).
