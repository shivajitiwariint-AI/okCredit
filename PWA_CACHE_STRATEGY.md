# PWA Cache Strategy

## Cache-first
- Content-hashed static JS (`/_next/static/chunks/*`)
- Content-hashed CSS (`/_next/static/css/*`)
- Application icons (`/icons/*`, favicons)
- Static fonts

## Stale-while-revalidate
- Approved public static assets (icons, manifest) — served from cache, refreshed in background.

## Network-first
- Public navigation routes (`/login`, `/register`, `/reset-password`) where safe.

## Network-only (never cached)
- All `/api/*` routes (auth, ledger, export, admin)
- All mutation requests (POST/PUT/DELETE)
- Authenticated HTML and React Server Component responses
- Private attachments
- Reports containing financial information
- Backup/restore endpoints

## Versioning and updates
- Cache names prefixed with `dk-v3`. On activate, obsolete caches (not prefixed with current version) are deleted.
- Service worker calls `skipWaiting` on install and `clients.claim` on activate.
- `/sw.js` is served dynamically with the current deployment ID (`BUILD_VERSION`) and `Cache-Control: no-cache, no-store, must-revalidate`; registration uses `updateViaCache: "none"`. Every deployment changes the worker bytes so update detection works reliably.
- The client checks for updates on load, when returning to the tab/PWA, when coming back online, and every 15 minutes.
- When a newer worker activates, the app shows **Update Now** to reload fresh HTML and hashed assets safely.
