# PWA Performance Report

## Notes
Performance was optimized by:
- Caching content-hashed static assets (cache-first).
- Avoiding caching of authenticated/private responses.
- Lazy registration of the service worker (production only).
- Lightweight offline page and install banner (CSS-only animations, reduced-motion respected).

## Lighthouse
- Lighthouse audit not run in this environment (no Chrome/Chromium available). Pending physical/browser audit.
- Target: Performance 90+, Accessibility 95+, Best Practices 95+.
