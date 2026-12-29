# Digital Khata database migration

Applied on 29 December 2026 to local MariaDB 10.4.32, port 3306. Both schemas were already multi-user. The deployed party and transaction tables lacked creation timestamps. Neither schema contained any parties or transactions at inspection.

| Schema | Backup before DDL | Original users | Original parties | Original transactions |
|---|---|---:|---:|---:|
| ok_credit_v1 | `.private-backups/ok_credit_v1-1798548269407.sql` (6,767 bytes) | 2 | 0 | 0 |
| ok_credit_v1_test | `.private-backups/ok_credit_v1_test-1798548258175.sql` (7,210 bytes) | 3 | 1 | 1 |

The test counts include a synthetic owner, customer and ₹120.05 Given entry inserted before its backup. The main database received no fixtures. The dump uses a consistent snapshot, hex BLOBs and no DROP TABLE statements. The runner verified the dump process, file size, table definitions and nonempty table inserts before DDL. Keep these private dumps offline. They include authentication and session data.

## Applied changes

[Migration SQL](database/workflow.sql) adds `users.ledger_version`, nullable `transactions.payment_mode`, `reference_no` and microsecond `recorded_at`, plus `transaction_files` and `transaction_audit`. The previous global revision table remains intact. Amounts remain unsigned BIGINT paise. Files are private BLOBs with a cascading transaction foreign key. Audit snapshots intentionally survive deletion and contain metadata, not receipt bytes.

[Runner](scripts/workflow.mjs) checks the target and existing columns, takes a fresh backup, skips existing columns and uses CREATE TABLE IF NOT EXISTS. If an older installation has a created_at column, the runner copies it into a newly added recorded_at. This optional branch was not needed on this machine. Unknown historic times stay null and same-day legacy entries use ID ordering. Unrecorded modes display as Unspecified.

For a new database, first import the appropriate base schema from [main](database/schema.sql) or [test](database/schema_test.sql). Then run the relevant command in the project directory with the application idle.

```powershell
node scripts/workflow.mjs ok_credit_v1
node scripts/workflow.mjs ok_credit_v1_test --fixture
```

Use the fixture switch only on an unmigrated test schema. Omit it on reruns. The runner uses local environment settings and XAMPP mysqldump. Set MYSQLDUMP for a different executable path.

## Superadmin role

[database/admin.sql](database/admin.sql) adds `users.role ENUM('user','superadmin') NOT NULL DEFAULT 'user'`. Fresh schemas already include the column. [scripts/superadmin.mjs](scripts/superadmin.mjs) adds the column when missing, creates or promotes the requested account, revokes its existing sessions and never prints the password. A backup before the admin migration was saved as `.private-backups/ok_credit_v1-pre-admin-1798549484097.sql`.

## Verification and recovery

Ordered SHA-256 digests of the original columns of users, sessions, parties, transactions and ledger_revision matched before and after migration on both schemas. The test transaction digest was `cbc034680f630bf62524957f5f92dece71c85d192ae54f31d910ed549e5444a8`. P01 verified that the seeded row remained at 12,005 paise on 2026-01-02 with unknown time and payment mode. [Final SQL checks](qa-artifacts/sql-verification.json) found no owner mismatches. The main database still held two users, zero parties and zero transactions.

MariaDB commits DDL separately. If interrupted, keep the first dump, inspect completed columns and rerun the guarded script. For recovery, stop writes, keep a fresh copy of the current database, import the original dump into a separate empty schema and compare counts before switching. Reconcile later financial entries first. The suite exercised application JSON restore. A full disaster recovery import of the private SQL dumps was not performed.
