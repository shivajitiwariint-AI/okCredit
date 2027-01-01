# Database Migration

## File
`database/access_management.sql`

## Tables
- `user_access` — per-user access state (trial/access start & expiry, type, suspension, last extension/login).
- `access_requests` — user access requests (pending/approved/rejected/cancelled).
- `access_history` — immutable audit log of all access changes.
- `access_settings` — global access configuration (singleton row id=1).

## Apply
Run `database/access_management.sql` against your MySQL/TiDB database.

## Existing users
Migration does not auto-grant or expire existing users. Existing users without a `user_access` row are treated as expired by `getUserAccessStatus` (returns null → fail closed). Run a separate backfill if needed.
