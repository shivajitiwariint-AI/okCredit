# PWA Implementation – Digital Khata

## Summary
Digital Khata has been converted into an installable Progressive Web App using the existing Next.js App Router backend and database. No separate native app was created.

## Changed/Added Files
- `public/manifest.json` — Web App Manifest (name, short_name, description, start_url, scope, display, orientation, background_color, theme_color, lang, categories, icons, shortcuts).
- `public/icons/*` — Generated brand icons (48..512, maskable 192/512) plus favicon and apple-touch-icon.
- `app/sw.js/route.js` + `lib/serviceWorker.js` — Deployment-versioned `/sw.js` with cache-first for content-hashed JS/CSS, stale-while-revalidate for public icons/fonts/manifest, network-first (public navigation), network-only (APIs, mutations, RSC).
- `public/offline.html` — Offline fallback page with Retry.
- `app/layout.js` — Metadata configured via App Router metadata system (manifest, appleWebApp, icons, viewport themeColor).
- `app/components/PwaClient.js` — PWA provider: SW registration (prod only), install prompt capture, install banner, update notice, offline indicator.
- `app/components/InstallAppButton.js` — Install App button with iOS manual instructions.
- `app/components/PushNotifications.js` — Optional Web Push enable/disable.
- `app/components/PwaClient.js` wiring added to root layout.
- `app/page.js` — Deep-link section support, mobile bottom nav, install button, push notifications in profile.
- `app/login/page.js`, `app/register/page.js` — Install App button.
- `app/api/push/subscribe/route.js`, `app/api/push/unsubscribe/route.js` — Push subscription storage.
- `database/push_subscriptions.sql` — Push subscriptions table.
- `scripts/generate-pwa-icons.mjs` — Icon generation script (sharp).

## Caching Strategy
See `PWA_CACHE_STRATEGY.md`.

## Security
See `PWA_SECURITY_REPORT.md`. HTTP-only session cookie preserved; no tokens in localStorage; private APIs never cached.
