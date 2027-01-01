# PWA Security Report

## Preserved
- HTTP-only session cookie `khata_session` (sameSite strict, secure in production).
- Server-side authorization on every API route.
- CSRF origin checks (`sameOrigin`) on mutations.
- Per-user data isolation.

## PWA-specific
- No authentication tokens stored in localStorage.
- Private API responses never cached by the service worker.
- User-specific application state cleared on logout (client state reset + redirect).
- Notification subscriptions scoped to the authenticated user; removed on logout path documented.
- Deep links validated against an allowlist of sections; unauthenticated users redirect to login.
- No financial records stored offline in Version 1.
