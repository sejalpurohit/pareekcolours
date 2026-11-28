# Alerts and Excel exports

New orders are committed before alerts start. In-app notifications are derived from saved orders. Push and WhatsApp are best-effort background delivery; a delivery failure never removes or rejects an order.

## Local checks

Use local Supabase with the migrations and seed applied, and `.env.local` populated. Keep `WHATSAPP_DRY_RUN=true`. The seeded accounts and passwords are for local development only.

1. Sign in as an admin, open Settings, save the receiving Indian mobile number and opt-in.
2. Keep WhatsApp mode set to Free only. Place an order as a dealer; Settings shows a waiting alert while the window is closed.
3. Run `npm run simulate:hi`. The script refuses remote URLs and requires dry-run mode. It signs a fake inbound event and posts it to the local webhook. The server logs the message instead of contacting Meta.
4. For push, generate a VAPID pair and set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. Enable notifications in Settings on the target browser. Never share the private key with the browser.
5. `npm run test:unit` exercises message decisions, signatures, timeouts, exports and screen behavior. `npm run test:int` needs the running seeded local database and also tests concurrent sends, permissions and callbacks. These integration tests inject fake delivery clients and send no WhatsApp or push messages.

## Production connection

Configure a Meta business sending number, an access token, app secret and webhook verify token. The webhook is `/api/whatsapp/webhook`; subscribe it to messages. Set `WHATSAPP_DRY_RUN=false` only when the account and receiving admin number are ready.

`WHATSAPP_API_VERSION` defaults to the supported `v25.0`. Review the [official version schedule](https://developers.facebook.com/docs/graph-api/changelog/versions) before upgrading. The API version is configurable without changing code. Meta account setup, template approval, live delivery and billing are external setup checks, not proven by local tests.

Free only never sends a paid template. It requires consent, the configured receiving number, an incoming message within 23 hours 50 minutes, and room in the configured 1,000-message monthly allowance. Always (paid) is an explicit setting with a visible cost warning. It additionally requires the approved `new_order_alert` template and a payment method. The app cannot verify Meta's current account pricing or free-tier eligibility; verify those in Meta before going live.

A transaction reserves allowance and claims an alert before any send. Two simultaneous orders cannot consume the same last free slot, and a repeated webhook cannot claim the same alert twice. The allowance is conservative: failed or ambiguous send attempts retain their reserved slot to avoid undercounting. Changing the receiving number clears the previous number's window and consent. Delayed inbound events use Meta's original timestamp, so replaying an old message cannot reopen an expired window.

The five-table design stores only the current WhatsApp result. Migration 6 adds one nullable `whatsapp_attempted_at` column so a newly failed alert for an older order still shows the recent-failure banner. Notification read markers use the database clock to avoid clock skew between the app host and database. Webhook requests are acknowledged only after durable processing, so Meta can retry failures. Process termination between claiming and recording a result may require an operator to inspect the corresponding `claim:` message ID; automatic blind retries are intentionally avoided because they could send duplicates or incur charges. Orders remain intact.

Push subscriptions are stored per admin device and deduplicated by endpoint. Updates are atomic, expired 404/410 subscriptions are removed, and outbound destinations are limited to supported browser push providers. Logging out removes the browser subscription and existing alerts; signing in as a dealer clears any stale subscription. The service worker also verifies an active admin session before showing an alert. A real browser permission and delivery check is still needed on each target phone.

## Exports

A single order can be downloaded by its owner or an admin. All-data export is admin-only and produces exactly three worksheets: Orders, Salesmen & Dealers, and Catalogue. Dates use IST; an end date includes its entire IST day. The export reads every page of records rather than stopping at the database API's default row limit. Catalogue names on historical orders are copied values, so deleting a catalogue item does not rewrite old orders.

Only display fields are exported. Formula-looking text is escaped, passwords and secret fields are excluded, and download responses use private/no-store caching. Keep exported files as business records; export is manual and does not constitute an automated database backup.
