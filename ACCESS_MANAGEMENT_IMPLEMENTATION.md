# Access Management Implementation

## Summary
Implemented 7-day free trial + super admin access management.

## Database
- `database/access_management.sql` — additive migration: user_access, access_requests, access_history, access_settings tables.

## Backend
- `lib/access.js` — getUserAccessStatus, requireActiveAccess, ensureUserAccess, extendUserAccess, suspendUser, reactivateUser, formatRemaining.
- Registration in `app/api/auth/route.js` now inserts a 7-day trial row (trial_start, trial_expiry, access_start, access_expiry) + history.
- `/api/access/status` — returns current access status.
- `/api/access/request` — submit/list access requests (prevents duplicate pending).
- Access enforcement added to `/api/ledger` and `/api/export` (403 ACCESS_EXPIRED / ACCOUNT_SUSPENDED).

## Frontend
- `/access-expired` page — branded expired screen with Request Access / Check Status / Logout.

## Remaining / Future
- Super admin user management UI (manage access modal, dashboard cards, request approval) — scaffolded via API/lib, UI to be extended.
- Access request approval flow for super admin.
- Global access settings UI.
- Frontend trial banner + access info in My Profile.
