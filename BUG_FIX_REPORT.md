# Bug Fix Report

## Issues found and fixed during PWA implementation
- Push API route import paths corrected (`../../../../lib/...`) so production build resolves modules.
- Removed invalid `favicon.ico` (sharp cannot write ICO); PNG favicons used instead.
- Manifest `lang` set to `en-IN` per spec.
- Service worker registration gated to production to avoid interfering with Next.js dev HMR.

No existing business logic or financial calculations were changed.
