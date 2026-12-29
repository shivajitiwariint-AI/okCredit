# Defects corrected and retested

29 December 2026

| Finding | Correction | Verification |
|---|---|---|
| Entry creation accepted typed party names and could pick the wrong party or create another. | Use the selected party ID and show a read-only name. Validate ownership on the server. | T08 used a customer and supplier with the same name. Only the supplier changed. |
| Every save replaced all records for an owner and shared one version across accounts. | Target individual rows using a per-owner lock and revision. Reserve replacement for a confirmed restore. | S01, S02, T09 and B01–B02 |
| Decimal conversion used a floating-point multiplication. | Parse whole rupees and fractional digits separately. Validate integer paise on the server. | T04–T06 and direct SQL |
| Equal-day ordering and backdated edits could change running balances. | Sort by transaction date, recorded timestamp and ID before applying filters. Subtract the original signed entry for edit previews. | T01–T02, T07, R03 |
| The party list omitted phones and an overdue tab. | Added contact details and separated current, overdue and settled states. | C01–C02 and D01–D02 |
| The old QA reset helper deleted from the main database. | Removed reset SQL. The server and database assertions target only the test database and each case registers a fresh account. | Main database counts rechecked after the run |
| Session identifiers depended only on the expiry millisecond. Reset links could be returned to the requesting browser. | Added a random nonce, retained validation of older signed sessions, and restricted reset links to the local console. | A01–A03 and S02 |
| A fresh reset token expired immediately on this host. | Write and compare session and reset expiry using MariaDB's clock. Consume the token conditionally and invalidate prior sessions. | A01 failed initially and passed after the fix, including rejection on reuse |
| Mobile Save and Cancel were partly below the initial dialog viewport. | Compact the fields and keep the action row visible while scrolling. | U01 checks full button visibility. [360px capture](qa-artifacts/modal-360.png) |
| Initial browser assertions matched the framework alert, and the PDF test called cleanup on the wrong object. | Scoped validation checks and closed the PDF loading task. | C03, B02, R02 and R03 passed on rerun |
| npm reported vulnerable ExcelJS transitive versions. | Locked patched unzipper and uuid versions through scoped overrides. | npm audit reported zero findings. Both XLSX exports were read back. |

[Final regression evidence](qa-artifacts/results.json) covers the fixes. No open failure remained in that run.
