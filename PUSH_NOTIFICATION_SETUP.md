# Push Notification Setup

## Overview
Optional Web Push for payment reminders. Push is separate from core PWA installation.

## Configuration
1. Generate VAPID keys: `npx web-push generate-vapid-keys`
2. Set environment variables:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (e.g. `mailto:admin@example.com`)
3. Import `database/push_subscriptions.sql` into the database.
4. Deploy.

## Scheduled delivery
Vercel Cron can call a protected `/api/cron/reminders` endpoint that queries due payments and sends push via the `web-push` library. Cron schedules require a Vercel plan that supports them; configure in `vercel.json` if available. Without credentials, push remains disabled and the app functions normally.

## Privacy
Notifications avoid exposing financial amounts or customer details by default ("You have payment reminders due today.").
