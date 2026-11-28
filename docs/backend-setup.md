# Database and account setup

The backend uses Supabase Auth and Postgres. There is no production demo-login fallback. All browser access is through the application API; Supabase keys remain server-side. Dealer isolation is also enforced by database row-level security.

## Local development

1. Install Docker and start its engine.
2. Run `npm ci`, `npm run db:start`, then `npm run db:reset`.
3. Copy `.env.example` to `.env.local`. Fill `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` using `npx supabase status`. On older CLI versions the latter keys are called `anon key` and `service_role key`.
4. Generate local push keys with `npx web-push generate-vapid-keys` and fill both VAPID values and a `mailto:` contact. Set `APP_BASE_URL=http://localhost:3000` and `WHATSAPP_DRY_RUN=true`.
5. Run `npm run dev`.

Local seed accounts are `admin1@example.com`, `admin2@example.com`, `dealer1@example.com`, `dealer2@example.com`, `sales1@example.com`, and `sales2@example.com`. Their local-only password is `localpass123`. `dealer3@example.com` is deliberately deleted for access tests. Never apply `supabase/seed.sql` in production.

`npm run test:unit` runs without a database. With the local database and environment ready, run `npm run test:int` and `npm run test:security`. Integration tests create uniquely named accounts and orders in the local database. `npm run db:reset` restores the original sample dataset.

## Production

Create a Supabase project in Mumbai. Keep public signup disabled. Configure the site's URL under Auth. Apply only migrations using `npx supabase link --project-ref <ref>` and `npx supabase db push`.

Prepare `data/catalog.csv` with headers `type,name,sort_order`; use the example file for the format. Add production Supabase URL and secret key to `.env.production.local`, then run `npm run seed:prod`. The script validates the CSV, creates missing admin accounts through interactive prompts, and loads catalogue rows. Password entry is hidden and passwords are never written to files. Existing accounts and live catalogue names are preserved when rerun.

Manage admins using `npm run admin -- add`, `npm run admin -- reset-password`, or `npm run admin -- delete`. Add `--production` to select `.env.production.local`; otherwise the tool uses `.env.local`. Admin deletion preserves historical orders and refuses the last active admin. Dealer/salesman API endpoints cannot create, edit, reset, or delete admins.

The application does not provide an account-restoration flow. A deleted account is blocked on every API request, and a Supabase Auth ban is also applied. Old orders retain the user's identity and the product/shade/size names captured on submission.

The order ID generator uses the length of its alphabet rather than the specification's hard-coded random bound, avoiding short or invalid IDs. Database order creation validates whole-number quantities and creates the order and all items in one transaction. New-order notification delivery occurs only after the order has been saved.
