# Digital Khata V1 — Next.js + local MySQL (Multi-User)

Single-user legacy / multi-user local ledger. No cloud services. Requires Node.js 24 (tested) and XAMPP MySQL/MariaDB.

## Authentication

V1 now supports **multi-user authentication**. Each user has an independent ledger with full data isolation.

### Legacy (existing) data

If you have existing data from the single-user version, run the migration script:

```bash
node scripts/migrate.mjs
```

This creates a **legacy owner account** and assigns all existing parties and transactions to it.

Legacy login credentials:
- Email: `legacy@okcredit.local`
- Password: Check `.env.local` `LEGACY_PASSWORD` (set during migration)

### New user registration

1. Run `npm install` then `npm run setup` (generates `.env.local`)
2. Start XAMPP MySQL and Apache
3. Import `database/schema.sql` into MySQL via phpMyAdmin or CLI
4. Run `node scripts/migrate.mjs` to migrate existing data (optional)
5. Run `npm run dev`
6. Open http://localhost:3000 and register at /register or log in at /login

## Windows setup

1. Extract ZIP. Start Apache (for phpMyAdmin) and MySQL in XAMPP.
2. Open http://localhost/phpmyadmin, choose Import, select `database/schema.sql`, click Import/Go.
   - This creates `ok_credit_v1` with users, sessions, parties, transactions tables.
3. Open a terminal in the extracted project directory. Run `npm install` then `npm run setup`.
4. Open `.env.local`. Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME.
   - XAMPP commonly uses root with an empty password locally.
   - The setup script generates a random SESSION_SECRET.
   - Migration creates a LEGACY_PASSWORD for the legacy owner account.
5. Run `node scripts/migrate.mjs` if you have existing single-user data to migrate.
6. Run `node scripts/workflow.mjs ok_credit_v1` before starting Next.js.
7. Run `npm run dev`. Open http://localhost:3000 and sign up or sign in.
7. For a production build locally: `npm run build` then `npm start`.

## Superadmin dashboard

A superadmin account signs in through the normal `/login` page and is taken to `/admin`. The admin area is dashboard-only: it shows platform totals, every registered user, their parties, transaction counts and balances. The superadmin can add and edit users, reset another user's password (which signs that user out everywhere), delete regular users with their ledgers, and change their own password. Regular ledger and export APIs reject the superadmin role.

Create or promote a superadmin locally:

```powershell
node scripts/superadmin.mjs admin@example.com 'YourPassword123!' "Full Name" 9876543210
```

If the email already exists, its password and role are updated and its existing sessions are revoked. The `users.role` column is added automatically if missing ([database/admin.sql](database/admin.sql)); fresh imports of `database/schema.sql` already include it. Passwords are never stored in this script.

## Features

- Multi-user registration and login (email or mobile + password)
- Password hashing with bcrypt
- HTTP-only session cookies with expiration
- Rate limiting on login attempts
- Password change and forgot/reset password (secure single-use tokens)
- Customer/supplier add/edit, search, due/overdue filter
- Create, edit and delete transactions inside each party ledger, with private receipts, edit history and chronological running balances
- Read-only Transactions history with filters, totals, and links to individual ledger entries
- Call and WhatsApp links, downloadable PDF statements and Excel workbooks
- JSON backup/restore (per-user data isolation)
- All amounts stored as integer paise
- Given increases the signed receivable; Received decreases it
- Positive balance means you receive; negative means you pay

## Design and limitations

- Mobile-first customer list and date-grouped ledger design
- Per-user data isolation: users cannot access each other's customers, suppliers, transactions, or dashboard; only the superadmin dashboard aggregates account/party summaries across users
- Audit events are stored in MariaDB. Administrators can change them. No automated reminder delivery or public deployment hardening
- Server binds to loopback only (127.0.0.1)
- Backups contain private financial information; keep them secure
- No cloud deployment, no multi-tenancy beyond per-user isolation, no payment gateway

## Test database

Use a local test database only. On a new installation import `database/schema_test.sql` and run `node scripts/workflow.mjs ok_credit_v1_test --fixture` once before testing. For an already migrated test database with the preservation fixture, skip this step. Run `npm run build`, then `npm test`. Playwright starts a dedicated server with the test database on port 3001. Each run creates new synthetic accounts without resetting any tables.

See [migration notes](DATABASE_MIGRATION.md) and [verification results](FINAL_READINESS_REPORT.md). Password reset links are available to the local server administrator in the console. Attachments are limited to 768 KiB each and 16 MiB total per user.

## Pages

- `/` — Dashboard / ledger (requires login)
- `/admin` — Superadmin dashboard only (requires a superadmin session)
- `/login` — Sign in
- `/register` — Create account
- `/reset-password` — Forgot/reset password

## Troubleshooting

- If port 3306 is occupied, use the actual XAMPP MySQL port in `.env.local`.
- If access denied, verify MySQL credentials.
- If tables are missing, import schema.sql.
- Restart Next.js after changing environment variables.
- Never expose this local-only app directly to the internet.

## Progressive Web App (PWA)

Digital Khata is installable as a PWA on Android, iOS, tablets, Windows and supported desktop browsers. See PWA_IMPLEMENTATION.md and PWA_INSTALLATION_GUIDE.md.

- Manifest: /manifest.json
- Service worker: /sw.js (production only)
- Offline fallback: /offline.html
