# Functional test results

29 December 2026 · Chromium against a production build on 127.0.0.1:3001 · MariaDB schema `ok_credit_v1_test`

The 28 requested checks are grouped below by evidence. The suite contains 22 automated cases across 10 specification files. Some cases verify several related requirements. [Machine results](qa-artifacts/results.json) and [Playwright report](qa-artifacts/report/index.html) include individual timings and videos.

| Requested checks | Result | Observed evidence |
|---|---|---|
| 1–2 Registration, login and logout | PASS | S02 registered two independent users. A01 checked invalid and valid credentials, sign-out, session revocation and password recovery. |
| 3 Customer and supplier | PASS | C01–C03 created and edited both kinds, confirmed tabs, phone and name search, and validated input. T08 tested matching names. |
| 4–6 Given, Received and projected balance | PASS | T01 and T06 checked the preview before submitting, including crossing zero. [Entry form](qa-artifacts/entry-modal.png) |
| 7–9 Edit, delete, running balance | PASS | T02 and T07 checked original and updated audit amounts, cancel and confirm deletion, and subsequent running totals. T09 compared the untouched row before and after editing. |
| 10–12 Decimals, overpayment and settlement | PASS | T03–T06 verified 10 + 20 = 30 paise, then −101 paise and settlement. T08 ended at −200,000 paise. |
| 13 Backdated entries | PASS | T07 moved a payment three days back and inserted an earlier Given. Newest-first running balances were ₹700 receivable, ₹300 payable and ₹200 receivable. A Received-only filter retained the ₹300 payable row. |
| 14 Payment modes | PASS | Cash, UPI, Bank Transfer, Cheque and Other were saved. T05 rejected an unknown mode. |
| 15 Attachment upload and preview | PASS | The browser decoded a 160px PNG thumbnail. R02 verified the PDF preview link returned exactly the uploaded PDF bytes and MIME type. T09 removed the file. Browser-native PDF viewer controls were not exercised. |
| 16 Search and filters | PASS | R03 exercised search, type, role, individual party, mode, today, calendar week, month and custom bounds. T07 checked filtered running balances. |
| 17–18 Read-only history and navigation | PASS | R03 found no editor, add, edit or delete controls. Clicking a matching row highlighted Cinnamon in its ledger and Back preserved the search. |
| 19 Dashboard and reports | PASS | D01–D02 reconciled ₹10,700 receivable, ₹4,000 payable and ₹6,700 net. Due today, overdue, upcoming and settled views reflected changes. [Dashboard](qa-artifacts/dashboard.png) |
| 20 PDF and Excel | PASS | R02 parsed the statement and checked the ₹1,000.25 balance. R03 checked a one-row filtered workbook and PDF containing ₹456.78 received, excluding unrelated entries. |
| 21 Backup and restore | PASS | B01–B02 verified JSON round trip, receipt recovery, legacy format, cancel, malformed input and rollback on invalid content. |
| 22 User isolation | PASS | S02 checked separate accounts, foreign reads, writes, receipt, history, backup collisions and exports. [Security results](SECURITY_TEST_REPORT.md) |
| 23 Responsive UI | PASS | U01 checked 360, 390, 768 and 1440 CSS pixels. U02 used keyboard controls. [Mobile](qa-artifacts/modal-360.png) · [Tablet](qa-artifacts/history-768.png) · [Desktop](qa-artifacts/history-1440.png) |
| 24 Persistence after refresh | PASS | P01 reloaded the page, reopened the party and compared all ledger data. Balance remained ₹750. |
| 25 Duplicate prevention | PASS | T01 submitted twice in one browser event. S01 sent concurrent requests at one revision. Each produced one entry. |
| 26 Existing record migration | PASS | P01 queried the pre-migration fixture. [Migration checksums and limits](DATABASE_MIGRATION.md) |
| 27 Regression suite | PASS | 22 passed, zero skipped, failed or flaky. [Details](REGRESSION_TEST_REPORT.md) |
| 28 Production build | PASS | npm run build completed and generated nine static pages. Playwright started the resulting Next.js production server locally. |

## Download samples

[Statement PDF](qa-artifacts/statement.pdf) · [Statement Excel](qa-artifacts/statement.xlsx) · [Filtered PDF](qa-artifacts/filtered.pdf) · [Filtered Excel](qa-artifacts/filtered.xlsx) · [SQL results](qa-artifacts/sql-verification.json)

All business records used for browser tests were synthetic. R01 intercepted the WhatsApp composition URL and checked the telephone link. No message was sent or call placed.
