# Pareek Colours

A phone-friendly order app for Pareek Colours. Dealers and salesmen place orders and see their own progress. Admins manage orders, people, products, qualities, shades and pack sizes, with a separate Production Data report and in-app, web-push and optional WhatsApp alerts.

This repository contains the app and its local test environment. **It has not been deployed to production.** Real service accounts, production credentials, both admins' names/emails and the sending/receiving WhatsApp numbers still need to be supplied at setup.

**Start with [APP_HANDOVER.md](APP_HANDOVER.md)** for the complete current feature inventory, owner decisions, database/API map, safe resume steps, local logins and verification history. Read it before changing the app. The [original design and build specification](docs/specs/2026-11-13-order-app-design.md) is historical context; subsequent approved catalog, delivery and branding changes are recorded in the handover.

## Run locally

Requirements: Git, npm 10+, a running Docker engine, and **Node 24.15+** (recommended). Node 22.22.2+ or 26+ also meets the dependency requirements. The initial workstation checks ran on Node 22.16 despite dependency engine warnings; use a supported version for new installations and CI.

From this directory:

```bash
npm ci
npm run db:start
npm run env:local
npm run dev
```

Open [localhost:3000](http://localhost:3000). The first database start downloads containers and applies the migrations and local sample data. Supabase Studio is available at [127.0.0.1:54323](http://127.0.0.1:54323).

`env:local` reads `supabase status -o env`, generates a local VAPID key pair with the named `web-push` `generateVAPIDKeys` export, and creates a private, git-ignored `.env.local`. It does not print credentials or overwrite an existing environment file. It accepts only a local database URL. Keep `.env.local` when restarting the app; regenerate it deliberately only when its local credentials need replacing.

Alternatively, copy `.env.example` to `.env.local` and fill its values locally. Never put private keys in a chat, a commit or a browser variable. The only public environment variable is `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.

### Local sample accounts

All these **local-only** accounts use `localpass123`:

| Role | Email |
| --- | --- |
| Admin | `admin1@example.com` |
| Admin | `admin2@example.com` |
| Dealer | `dealer1@example.com` |
| Dealer | `dealer2@example.com` |
| Salesman | `sales1@example.com` |
| Salesman | `sales2@example.com` |

`dealer3@example.com` is deliberately deleted for security tests. Sample orders and catalogue entries are for local testing. **Never apply `supabase/seed.sql` to production.**

## Entering an order

Select a product, choose its applicable quality/shade and pack size, enter the number of packs, and click **Add**. After Add, the product dropdown returns to **Choose a product**, its options clear, and quantity resets to 1. Select a product again to add another item or variant. Saving an edited item also clears the entry form. Added items appear as product tiles above the entry form, with Edit/Remove controls. Only added items enter totals, review and submission; add or clear a pending selection before reviewing. Choose Direct delivery or select an admin-added transport, optionally add a remark, then review/submit. Neither delivery option asks for an address. This flow is shared by dealers and salespeople; apply migration 20 for optional order addresses.

## Adding records

Admin management pages show the list and an **Add** button first. Click Add to open the form in a dialog for products, dealers, salespeople, transports or quality/shade/pack-size masters. Save closes the dialog after updating the list; Cancel closes it without saving. Existing validation and business behavior remain unchanged.

## Dealer and salesperson profiles

Admin → Dealers and Salesmen use ordered structured profile forms and the shared India address form. Salesperson profiles support a searchable dealer dropdown with checkboxes and multiple assignments, including inactive dealers. Name, email and an initial password are required; other profile fields are optional, and a supplied address must be complete. Leaving an edit password blank keeps it unchanged.

New accounts are **Active** by default. Admin can change this in create/edit forms or the toggle beside each account. The Salesmen list defaults to Active and supports Inactive/All views; Dealers has the same status filter with All as its default. Deactivation blocks login and live-session access while preserving profiles, assignments and order history; reactivation restores access with the existing credentials. Dealer assignments are management data and do not change the current own-order workflow.

Apply `20261128000017_managed_profiles.sql` before using these changes. It adds profile fields and reversible status to `users` plus the `salesperson_dealers` assignment table. Existing accounts remain active, existing orders remain intact and no assignments are invented. The original Excel export columns remain unchanged.

## Mobile and desktop appearance

The owner-approved mobile refresh covers the login page and both admin/dealer portals. It keeps the logo's purple/pink colours, with softer surfaces, larger controls, readable cards and mobile order/production item rows. Login uses simple paint swatches and functional labels without quotes or slogans. Existing login, ordering, review, profile management, filtering, statuses and export behaviour are preserved.

## Transport directory

Admin → **Transport** manages transport name, contact person, formatted mobile/landline phone and Active/Inactive status. It supports add/edit, search, status filters, reactivation, call links and confirmed removal. Transport name is required; contact and phone are optional, and new transports default Active.

Migration `20261128000018_transports.sql` creates the admin-only directory with no seeded records. Migration `20261128000019_order_transport.sql` connects it to order entry: selecting **Transport** delivery shows a required **Transport company** dropdown containing active, nondeleted admin-added transports. All dealers/salespeople share this name-only list; directory editing/contact data remains admin-only. Empty/unavailable choices ask the user to contact admin or choose another transport. Direct delivery clears the selection. The selected ID and server-read name are saved with the order, shown on review/detail, and included in individual/full downloads; later directory changes preserve that historical name. There is no per-account transport assignment. Neither delivery method asks for an address. The retained local database is through migration **20**, applied without resetting existing records. Test Transport 1, Test Transport 2 and Test Transport 3 are active local sample entries added through the admin API; admins can edit or remove them. Migrations do not add sample transports.

## Product catalogue

The migration `20261128000007_product_options.sql` adds the 50 products and 60 option groups from `pareekproduct list.xlsx`; its source data is kept in `data/product-catalog.json`. Apply it to an existing local database with `npx supabase migration up --local`. It preserves existing products, deleted entries, accounts and order history; no database reset is needed.

Admins manage qualities, shades and pack sizes together in the **Product Options** tab. In **Products**, click **Add product**, then enter the product name and use the dropdowns inside **Product options** to select one or more master values. Quality, shades and pack sizes are independent product-level lists shown as three peer selectors. Every selected quality uses the same product shades/packs. Quality and shades are optional; each product needs at least one pack size. **Configure** opens the same form for an existing product. Add new master values in **Product Options** first. Older shade, quality and pack-size links redirect to the matching section on this combined page.

Migrations `20261128000008_catalog_quality_type.sql` and `20261128000009_catalog_master_data.sql` create quality master entries from existing product settings and enforce active master choices without changing product configurations or order history. Dealers and salesmen share the same admin-managed catalogue. Their order form shows product options only after a product is selected, and only the quality, shade and pack-size choices assigned to that product. Quality, shade and pack size are available independently after product selection; changing quality preserves selected shade/pack values. They enter the number of packs for each line and can check every selection in the review and saved order.

Products with no configured options, or with no available shade/packing combination, stay visible to admins and are excluded from ordering until configured. The ordering API also excludes unused master choices. Migration `20261128000010_order_configured_products.sql` enforces configured products for new orders without changing existing product settings or order history. Deleting a master shade, size or quality removes it from new-order choices. Submitted orders retain their original product, quality, shade and packing names.

Migration `20261128000011_correct_duplicate_product_qualities.sql` corrects worksheet entries where the quality exactly repeats the product name (NC THINNER, TARPIN and Plaster Coat Gyp. Mix.). These products have no quality. It preserves current shade/pack selections and historical orders, and removes an erroneous master quality only when no product still uses it. The source JSON contains the same corrections.

### Delivery addresses

Dealers and salespeople choose **Direct delivery** or **Transport** without entering an address. Transport still requires an active admin-added transport. New-order review omits the destination and submission sends `deliveryAddress:null`.

Apply `20261128000020_optional_order_address.sql` to an existing database (`npx supabase migration up --local` after confirming a local target). It allows null in the existing order RPC argument without changing tables or historical orders. The API still accepts and validates a complete supplied India address for compatibility; omitted addresses default to null.

Previously saved address snapshots remain visible in order details and downloads; no-address orders omit the display and leave export cells blank. Admin profile addresses, state choices and PIN state suggestions remain available through the shared form. Those profiles do not automatically supply an order address.

Migration `20261128000016_product_level_options.sql` combines existing per-quality shade/pack assignments into shared product-level lists without dropping any assigned labels, and normalizes future product saves. The compatibility `variants` JSON uses identical shade/pack arrays for each quality. Saved order items and addresses remain unchanged. It is applied to the retained local database. Apply it to the confirmed target database before using this version elsewhere; never reset retained data.

### Separate admin Production Data tab

**Admin → Orders** keeps its original status pipeline, search, dealer/salesman and status filters, list/pagination, and **Export Excel** behavior. Its export downloads the complete **Orders**, **Salesmen & Dealers** and **Catalogue** workbook without applying order-list filters. Settings offers the same full export with optional inclusive IST placed-date boundaries. `/api/export` accepts only `from` and `to` date filters.

Use the separate **Admin → Production Data** tab to plan ordered pack requirements. It groups exact **product + quality + shade + pack-size label**, sums numeric packs, and shows distinct contributing order/account counts. Summary order/account counts are distinct across all groups. Pack labels stay separate; the app does not calculate litres/kilograms, track produced/remaining quantities, or mark production complete. **Details** shows readonly contributing orders with their own packs, account, current status, IST placed date and order link. Only admins can access this report.

Filters include **Product**, dependent **Quality** (including **No quality**), **Order status**, **Search**, and inclusive **From/To date (IST)** boundaries on order placement. The default **Pending production** scope includes **Created, Confirmed and In production**; **All statuses** and each single status are also available. Changing product clears quality. Product/quality must match the same saved line; optional quality and shade remain supported. Search matches saved product/options, order ID or account name. Filters stay in the URL and the report refreshes every 60 seconds. Invalid date ranges stop report/export requests.

`/api/production` supplies the consolidated report. Its **Export Excel** button calls `/api/production/export` with the same filters and downloads two sheets: **Production Data** and **Contributing Orders**. This report export is separate from the full business workbook.

Dropdown choices come from actual submitted order-item snapshots, so renamed/deleted historical names remain available; products with no submitted orders do not appear yet. `/api/orders/products` supplies product names and, with `?product=...`, that product's saved qualities including null. Migrations `20261128000013_order_product_filter.sql` and `20261128000014_order_product_quality_filter.sql` remain applied and support these choices. `20261128000015_production_data.sql` adds the admin-only JSONB aggregation RPC without new tables or business-record writes. The retained local database is through migration **19**; confirm migration state before applying pending migrations to another environment, and never reset existing data to enable this feature. Dealer/salesman screens are unchanged.

### Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local app |
| `npm run db:start` / `npm run db:stop` | Start or stop the local database services |
| `npm run db:reset` | **Destructive:** replace data; disposable test database only |
| `npm run db:new -- change_name` | Create a new database migration |
| `npm run build` / `npm start` | Build and run the production version locally |
| `npm run admin -- add` | Create an admin through the terminal |
| `npm run admin -- reset-password` | Reset an admin password |
| `npm run admin -- delete` | Soft-delete an admin; refuses the last active admin |
| `npm run simulate:hi` | Send a signed local-only simulated WhatsApp message |

If the default npm registry times out on this network, `npm ci --registry=https://registry.yarnpkg.com` is a per-command workaround. No global registry change is required.

## Checks

Run database-dependent suites in sequence against a **separate disposable local Supabase environment**. They change accounts, catalog, orders and global settings. Their environment loader does not enforce a local target. Do not run them against production or the owner's retained working database.

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:int
npm run build
npm run test:security
npm audit --audit-level=high
```

Security tests include dealer isolation, blocked/deleted accounts, admin-only operations, immutable orders, spoofed fields, webhook signatures and private-key names in browser bundles. Build before the bundle security test.

For the browser flow in that **disposable test environment only**, restore sample data with `npm run db:reset`, then run `npm run test:e2e`. Never reset the existing working database merely to restart the app or run tests. The local Playwright configuration uses installed Google Chrome. CI installs Chromium using `npx playwright install --with-deps chromium` and runs it with `CI=true`; that mode starts its own server, so stop any existing development server before using it locally.

The [GitHub Actions workflow](.github/workflows/ci.yml) runs lint, types, unit/integration tests, a production build, security tests, browser tests and the dependency audit using Node 24 and a disposable local Supabase database. It requires no production secrets. All database tests run serially, and sample data is reset before browser tests. [Dependabot](.github/dependabot.yml) checks npm weekly and GitHub Actions monthly. The workflow has been written for the repository; a hosted GitHub run is still required after the repository is created.

The initial audit reported moderate advisories in the lint dependency chain (`minimatch`) and ExcelJS's `uuid` dependency, with no high/critical findings. Re-run the audit during release checks; do not apply a forced major-version downgrade without testing it.

## Code boundaries

| Folder | Responsibility |
| --- | --- |
| `src/app` | Thin Next.js pages and API routes |
| `src/frontend` | Screens, shared components, API clients and the common CSS theme |
| `src/backend/index.ts` | Main backend HTTP entry point, used by the thin Next.js API adapters |
| `src/backend/routes` | Authentication policy and controller registration |
| `src/backend/controllers` | Request parsing, service calls and HTTP responses |
| `src/backend/models` | Database queries and transactional RPC calls |
| Other `src/backend` feature folders | Authorization, business services, authentication, exports and alert integrations; server-only |
| `src/shared` | Pure types, schemas, validation, catalog/address rules, labels and IST formatters; no secrets |
| `supabase/migrations` | Database structure, row-level access rules and transactional functions |
| `supabase/seed.sql` | Disposable local sample data only |
| `scripts` | Admin account management, production seeding and local helpers |

Browsers call `/api/*`; they never connect directly to Supabase. Services check session, role and account activity, and database row-level security also limits order visibility. Frontend imports from the backend are blocked by lint/build boundaries. Orders and their items are created atomically; alert delivery happens after the saved order, so failed alerts do not reject an order.

All displayed dates use `Asia/Kolkata`. Order items keep their submitted product/shade/size names. Deleted catalogue entries disappear from new orders while existing orders remain intact. Users cannot edit submitted items; an admin can cancel an order. There are no prices, payments, stock, separate end-customer module/address book, offline ordering or dealer notifications. New orders do store the required final-destination address.

Reusable helpers are grouped by purpose: browser draft/address/error helpers in `src/frontend/lib`, shared validation and catalog rules in `src/shared`, and database paging/order mapping in `src/backend`. The order screen owns its state and delegates product entry, added items and review to focused components. Shared controls retain their existing imports through `components/ui/index.tsx`.

ESLint enforces these boundaries: frontend uses API clients rather than database/server modules; backend does not import frontend screens or route entry points; shared rules do not depend on UI, Next.js or database modules. Validate untrusted input in backend services using the shared schemas, even when a form already validates it.

Backend requests follow `src/app/api → backend/index.ts → routes → controllers → services → models`. For example, orders use `routes/orders.routes.ts`, `controllers/orders.controller.ts`, `orders/orders.service.ts` and `models/orders.model.ts`. Next.js still starts the server and resolves URLs; the main backend index connects the existing handlers without introducing a separate server. The former `*.repo.ts` files have moved to the model layer. Database types stay in `db/database.types.ts` and reusable validation stays in `shared/schemas`.

## Environment values

| Variable | Use |
| --- | --- |
| `APP_BASE_URL` | Exact app origin, including `https://` in production; used for links and origin checks |
| `SUPABASE_URL` | Supabase project API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server-side user client; older projects call this the anon key |
| `SUPABASE_SECRET_KEY` | Server-side privileged client; older projects call this the service-role key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public browser subscription key |
| `VAPID_PRIVATE_KEY` | Private push-signing key |
| `VAPID_SUBJECT` | Company contact, normally `mailto:address@example.com` |
| `WHATSAPP_DRY_RUN` | Keep `true` until real Meta setup is complete |
| `WHATSAPP_TOKEN` | Meta access token; required for real sends |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta sending phone number ID |
| `META_APP_SECRET` | Validates the webhook's HMAC signature |
| `WHATSAPP_VERIFY_TOKEN` | Secret chosen for Meta's webhook verification |
| `WHATSAPP_API_BASE_URL` | HTTPS Graph API origin, configured in the environment |
| `WHATSAPP_API_VERSION` | Graph API version; verify support during Meta setup |
| `WHATSAPP_TEMPLATE_NAME` | Approved template name for paid mode |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Language code matching the approved template |

The backend validates required values when used. Use a separate VAPID pair and separate Supabase project for production. Keep production keys in the host's secret settings and, only when needed for the setup tools, a git-ignored `.env.production.local`.

[.env.example](.env.example) is the single template for deployment values and local setup defaults. The local setup tool reads it before generating database/push credentials. The app requires explicit WhatsApp API origin, version, template name and language; it does not silently choose these in code. The origin must use HTTPS and contain no credentials, path, query or fragment. Missing live-mode credentials fail validation; an omitted dry-run switch still safely means simulation. Restart the server after changing server variables; rebuild when changing `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.

Browser API calls and navigation use relative paths so they follow the website's current origin. `APP_BASE_URL` also supplies the local webhook simulator and Playwright base URL, request Origin headers and dev-server host/port. Browser tests reject non-local targets and still require a disposable database; do not run them against retained data. Test fixtures, fixed push-provider security rules, business validation and local Supabase infrastructure configuration remain in their respective source/configuration files. Admin-managed products, accounts and orders remain database records, not environment values.

## Production setup

The following steps still require the owner's accounts and real business data. No deployment, payment method or Meta message sending is enabled by this repository alone.

1. Create a private GitHub repository and accounts for Supabase and the chosen host. Enable two-step login on these service accounts and their email accounts. Push this project, then require the quality/security workflow for changes to `main`.
2. Create a Supabase project in **Mumbai (`ap-south-1`)**. Enable email/password authentication, disable public signup, and set Auth's Site URL to the final HTTPS app URL.
3. Apply migrations only:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

4. Prepare `data/catalog.csv` from [the example](data/catalog.example.csv), with exactly `type,name,sort_order` columns. Valid types are `product`, `shade`, `pack_size` and `quality`. Put the production `SUPABASE_URL` and `SUPABASE_SECRET_KEY` into `.env.production.local`, then run `npm run seed:prod` in an interactive terminal. It asks for the two admins' real names, emails and hidden passwords and preserves existing accounts/catalogue names when rerun. Sample accounts are never loaded by this command.
5. Import the GitHub repository into Vercel with the Next.js preset and production branch `main`. Select a supported Node runtime, server region **Mumbai (`bom1`)**, and production-only environment variables from the table above. `vercel.json` sets the region and enables only `main`; verify the project's Git settings also prevent preview deployments using production data. Keep `WHATSAPP_DRY_RUN=true` for the initial launch.
6. Deploy, set the final URL consistently in `APP_BASE_URL` and Supabase Auth, then verify both admin accounts, a real dealer account, order submission/status changes and Excel downloads. Test installation and push on both Android and iPhone. Review the deployed security headers and run a baseline security scan such as OWASP ZAP; resolve findings before live use.

The approved specification chose Vercel Hobby and recorded the owner's acceptance of its commercial-use restriction. Recheck the provider's current terms and limits at setup. If upgrading is needed, changing the same project to Vercel Pro keeps the app, URL and database configuration; use the provider's current pricing rather than treating the specification's estimate as a quote.

Future changes: merge only after CI passes. Apply any new production migrations with `npx supabase db push` before the release that uses them. Keep local and production credentials separate.

### Admin account tools

Admin accounts are managed only through the terminal. For production, append `--production`, for example:

```bash
npm run admin -- add --production
npm run admin -- reset-password --production
npm run admin -- delete --production
```

These tools read `.env.production.local`, hide password entry, preserve historical orders and refuse deletion of the last active admin. Dealer/salesman accounts are managed through the app. Deactivation is reversible using Active/Inactive; deletion is separate and permanent in v1. Orders remain visible to admins.

## Push, installation and WhatsApp

On each admin phone, open Settings and enable phone notifications. Install the app from the browser menu or the app's install action; on iPhone use Safari's **Share → Add to Home Screen**, then enable notifications from the installed app. Real phone push/install verification requires HTTPS. There is an offline explanation page, but orders require an internet connection.

WhatsApp is a separate final setup stage:

1. Configure the company's Meta Business/WhatsApp Cloud API account and verify the sending number. Obtain the permanent token, phone number ID and app secret. Verify current Meta requirements and messaging terms during account setup.
2. Configure `https://YOUR_APP_URL/api/whatsapp/webhook`, use the chosen `WHATSAPP_VERIFY_TOKEN`, and subscribe to `messages`. Put the Meta values into the production host's secret settings, set `WHATSAPP_DRY_RUN=false`, and redeploy.
3. In Settings, enter the receiving admin's number and record their consent. Keep **Free only** selected. The admin sends “hi” to the company number to open the service window; the app uses a 23-hour-50-minute margin and a monthly 1,000-message cap from the approved specification. Reconfirm Meta's actual allowances before enabling live sends; the cap is an application policy, not a billing guarantee.
4. Place a test order, confirm delivery, then verify a closed-window order waits and is sent when the admin messages the company again. Failed alerts appear in Settings and on the order. Check that phone push still works independently.

**Always (paid)** must be explicitly selected by an admin and needs an approved template and the required Meta billing setup. It is never enabled automatically. In development, `WHATSAPP_DRY_RUN=true` makes sends local simulations; after saving a receiving number, `npm run simulate:hi` exercises the signed webhook without contacting WhatsApp.

## Keeping a copy of the data

There are **no automatic backups**, as chosen in the approved specification. Orders downloads the full three-sheet business workbook; Settings can apply optional order-date boundaries to that full export. Each order has its own Excel download. The separate Production Data export contains consolidated pack requirements and contributing orders, not all business records. Keep regular exports somewhere safe; a weekly export is a practical habit. Excel files preserve the exported business records but do not restore authentication accounts or passwords.

## Reference documentation

- [Supabase local development](https://supabase.com/docs/guides/local-development)
- [Next.js deployment](https://nextjs.org/docs/app/getting-started/deploying)
- [Vercel project settings](https://vercel.com/docs/projects/project-configuration)
- [Meta WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api/)
- [GitHub Node setup action](https://github.com/actions/setup-node)
- [Playwright in CI](https://playwright.dev/docs/ci)
