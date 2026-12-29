# Multi-user security checks

Local Chromium and API regression, 29 December 2026. The following results are scoped to the tested application paths.

| Control | Result | Evidence |
|---|---|---|
| Authentication | PASS | A01 checked an HTTP-only cookie, invalid credentials, sign-out and successful login. The reset response omitted the link. The test obtained the synthetic token from the test database, reset once, checked replay rejection and confirmed session revocation. |
| Invalid sessions | PASS | A02 checked missing and altered cookies and expired a dedicated synthetic session in MariaDB. Protected requests returned 401. |
| Request origin | PASS | A03 verified that invalid and foreign origins receive 403 on auth and ledger writes. |
| Isolation | PASS | S02 registered two separate browser contexts. The second user started empty. Supplied user_id values did not authorize reads or changes. Attempts against foreign party and transaction IDs returned 404, including attempts using the second user's own party. |
| Private files and exports | PASS | S02 could not read another user's receipt, audit snapshots, PDF or spreadsheet. The history result was empty. The backup contained only the signed-in party. Reusing occupied IDs during restore returned 409 with both ledgers intact. |
| Concurrent writes | PASS | S01 received one 200 and one 409 for simultaneous writes against one revision and confirmed one stored transaction. |
| Input checks | PASS | T05 rejected invalid dates, paise, unknown mode, invalid image and PDF bytes and oversized data. S03 confirmed literal punctuation and markup stayed text. |
| Deletion | PASS | S04 confirmed cancellation leaves the entry intact and deletion removes related attachment data while retaining audit events. |
| Dependency scan | PASS | npm audit returned zero reported vulnerabilities after dependency overrides. |

## Boundaries

The authenticated session supplies the owner. The ledger reads only joined parties and transactions owned by that user. All mutations run inside a database transaction after locking the owner's version. The database independently showed zero unmatched or cross-owner transactions in [SQL verification](qa-artifacts/sql-verification.json).

Files are kept in MariaDB, outside the public web directory. The server decodes PNG, JPEG and WebP with Sharp, limits image pixels, and checks PDF signatures and structural markers. These checks do not scan for malware. PDF previews rely on the browser. Limits are 768 KiB per file and 16 MiB per account. Responses use private no-store caching and attachments disable content sniffing.

This was a local functional security regression. It did not evaluate internet exposure, administrative database access, malware handling or tamper resistance against a database administrator. Console access is trusted for password recovery. Keep SQL and JSON backups private. No session secrets or password values are included in this report.
