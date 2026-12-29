# Digital Khata local readiness

**Ready for the requested local workflow as of 29 December 2026.** The production build succeeded. The recorded Chromium regression suite passed 22 of 22 cases without retries, and the separate walkthrough passed. No requested local implementation task remains blocked. No deployment or GitHub push occurred.

[Watch the 44-second walkthrough](qa-artifacts/Digital-Khata-walkthrough.mp4) · [Browse test results](qa-artifacts/report/index.html) · [Review SQL balances](qa-artifacts/sql-verification.json)

## Business workflow

1. Open Parties and select a customer or supplier. Use Given or Received in that ledger. The party is locked and the projected balance reflects the change before saving.
2. Review the date-grouped history, including receipts, running balances and edit history. Editing and confirmed deletion are available in this ledger.
3. Open Transactions for read-only history. Filters update the cards and downloads. Selecting a row opens the party and highlights that transaction.
4. Use Backup & restore for a private JSON copy with attachments. A confirmed full restore replaces the current owner's ledger. Ordinary edits change only the target rows.

The supplied ₹10,000 + ₹2,000 − ₹5,000 − ₹9,000 example ended at ₹2,000 payable. SQL independently confirmed −200,000 paise. The dashboard reconciliation case showed ₹10,700 to receive and ₹4,000 to pay, leaving ₹6,700 net.

## Operating notes

- Both local databases were backed up before additive migration. The main database had two users and no financial entries. Preservation testing used a synthetic pre-migration transaction in the test database. No original row digest changed during migration.
- The time of a historical entry with no stored timestamp remains unknown. Today, month and Monday–Sunday week filters follow the device calendar. Reports use actual transaction dates, including backdated entries.
- Each receipt may be up to 768 KiB, with 16 MiB per account. The local MariaDB packet limit is 1 MiB. Supported files are PNG, JPEG, WebP and PDF. PDF statements used Windows Nirmala UI for rupee rendering.
- All screenshots and videos used synthetic records. Browser tests used Chromium at desktop, tablet and mobile widths. Calls and WhatsApp links were checked without sending anything. No public deployment, live messaging, physical-device certification or private SQL dump recovery was attempted.
- Run `npm run dev` for normal local use when the usual port is available. The test server was temporary.

## Reports

[Implementation](IMPLEMENTATION_PROGRESS.md) · [Migration](DATABASE_MIGRATION.md) · [Fixes](BUG_FIX_REPORT.md) · [Functional coverage](FUNCTIONAL_TEST_REPORT.md) · [Security](SECURITY_TEST_REPORT.md) · [Regression](REGRESSION_TEST_REPORT.md)
