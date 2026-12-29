# Regression results

29 December 2026 · Next.js 16.5.3 production build `e6BTBP4uNVtlesv8IuaH9` · Windows · Node.js 24.21.0 · MariaDB 10.4.32

**22 passed, 0 failed, 0 skipped, 0 flaky** in 41.6 seconds. Single Chromium worker, no retries. The separate recorded walkthrough also passed. [Playwright HTML](qa-artifacts/report/index.html) · [JSON results](qa-artifacts/results.json) · [MP4 walkthrough](qa-artifacts/Digital-Khata-walkthrough.mp4)

| Suite | Cases passed | Coverage |
|---|---:|---|
| auth | 2 | Registration, login, logout, reset, expired sessions, origin validation |
| backup | 1 | Export, restore, invalid input, cancellation, rollback, legacy JSON |
| due-dates | 1 | Dashboard, reports, reminder states and SQL |
| parties | 2 | Add, edit, search, type tabs, field validation |
| performance | 1 | 100 parties, 1,000 posted entries |
| persistence | 1 | Browser reload and migration fixture |
| reminder-print | 3 | Call, WhatsApp, exports, search, time ranges, navigation |
| security | 4 | Concurrent updates, independent accounts, text rendering, deletion |
| transactions | 5 | Paise, running balances, payment modes, edits, overpayment, files, duplicate names |
| ux | 2 | Four viewport widths and keyboard operation |

The final performance case measured 504 ms to restore the synthetic ledger, 121 ms to reload and show all 100 parties, and 222 ms to display 1,000 transaction rows. These are local observations from one run.

## Reproduction

The original single-password tests used obsolete selectors and one helper targeted the main schema. The revised suite uses unique signed-in test owners and does not truncate tables. The dedicated server refuses to reuse an existing process. The [database instructions](DATABASE_MIGRATION.md) cover initial setup of the pre-migration fixture.

```powershell
npm run build
npm test
node node_modules/@playwright/test/cli.js test --config playwright.demo.config.js
```

The production build generated nine static pages. The suite started it locally with DB_NAME set to ok_credit_v1_test and stopped that test server after completion. The extra demo configuration only records the paced walkthrough. Re-running tests replaces previous QA artifacts in their output directories and adds fresh synthetic users.

## Evidence and limits

- [Video inventory](qa-artifacts/videos.json) records 23 WebM clips from the 22 tests, including a second tab during concurrency testing. All returned nonzero durations from ffprobe.
- [Walkthrough](qa-artifacts/Digital-Khata-walkthrough.mp4) was separately captured at 1440 × 900, converted to H.264 and checked with ffprobe. It contains 1,098 frames over 43.92 seconds. [Sample frames](qa-artifacts/walkthrough-sheet.png)
- [Desktop](qa-artifacts/ledger.png), [tablet](qa-artifacts/ledger-768.png), [mobile](qa-artifacts/ledger-390.png), [mobile form](qa-artifacts/modal-360.png), [filtered history](qa-artifacts/filtered-history.png), [PDF preview](qa-artifacts/statement-preview.png)
- The initial runs exposed the timezone defect, ambiguous test selectors and PDF reader cleanup error. The mobile form was adjusted after visual inspection. All fixes were included in the final run.
- Browser coverage was Chromium with resized viewports. Physical mobile devices, other browser engines, database server restarts, outage recovery and live messaging were outside this run.
