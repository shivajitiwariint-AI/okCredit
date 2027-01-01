# Access Business Rules

## Trial
- New registration → 7-day free trial (168 hours).
- Trial starts at registration (server UTC).
- No duplicate trial on login/password reset/profile update.
- Trial expiry not reset on retry (idempotent insert).

## Extension
- Active user: append days to existing expiry.
- Expired user: new expiry from current server time.
- Trial user: preserve remaining trial + append.
- Suspended: suspension stays; grant doesn't silently remove.
- Custom expiry: exact future timestamp; shortening requires confirmation.

## Status priority
1. Suspended
2. Valid granted access
3. Valid trial
4. Expired

## Super admin
- Exempt from trial expiration.

## Enforcement
- Server-side, database-backed, trusted timestamps.
- 403 ACCESS_EXPIRED / ACCOUNT_SUSPENDED responses.
- Fail closed on validation errors.
