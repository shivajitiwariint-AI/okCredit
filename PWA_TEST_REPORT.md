# PWA Test Report

## Build verification
- `npm run build`: PASS (Next.js 16.5.3, Turbopack).

## Manifest
- `/manifest.json` publicly accessible (200, application/json): PASS.
- Manifest fields (name, short_name, description, start_url, scope, display, orientation, background_color, theme_color, lang, categories, icons, shortcuts): PASS (verified content).

## Icons
- All required sizes generated (48,72,96,128,144,152,180,192,256,384,512): PASS.
- Maskable variants (192, 512): PASS.
- Apple touch icon, favicons: PASS.

## Service worker
- `/sw.js` served at root scope with no-store cache headers and a deployment-specific `BUILD_VERSION`: PASS (production + live).
- Registration gated to production, `updateViaCache: "none"` and periodic update checks: PASS (code review).
- Obsolete cache cleanup on activate (current cache `dk-v3-*`): PASS (automated test + code review).
- Update prompt after a new worker activates: PASS (code review).

## Install
- beforeinstallprompt capture + deferred prompt: PASS (code review).
- Standalone detection: PASS (code review).
- iOS manual instructions modal: PASS (code review).

## Offline
- Offline fallback page (`/offline.html`): PASS (200).
- Online/offline indicator: PASS (code review).

## Deep linking
- `/?section=...` supported for Parties/Transactions/Reminders/Reports: PASS (code review).

## Physical device tests
- Android/iPhone physical installation: NOT RUN (no physical device available). Marked pending.

## Lighthouse
- Not run in this environment (no Chrome/Lighthouse CLI). Pending.
