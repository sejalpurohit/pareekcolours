# Pareek Colours — app and developer handover

Last reviewed: **28 November 2026**. This describes the implemented app, the owner's decisions, and how to continue safely. Update it whenever an approved change alters behavior, data, setup or operations.

## Contents

- [Preservation rules](#1-read-this-before-changing-anything) and [resume checklist](#2-quick-resume-checklist)
- [Features, roles and screens](#3-what-the-app-does)
- [Product catalog and import](#4-catalog-product-options-and-spreadsheet-import)
- [Ordering and quantities](#5-ordering-quantities-and-status) and [delivery addresses](#6-delivery-and-india-only-address)
- [Data storage, database and migrations](#7-what-is-stored-where)
- [Architecture, files and APIs](#8-architecture-and-file-map)
- [Notifications, PWA and exports](#9-notifications-whatsapp-pwa-and-excel)
- [Approved branding](#10-branding-and-approved-appearance)
- [Setup, environment and local logins](#11-local-setup-environment-and-account-tools)
- [Tests and verification](#12-verification-and-test-safety)
- [Recent work and cleanup](#13-recent-work-and-cleanup-to-preserve)
- [Deployment and limits](#14-deployment-status-known-limits-and-next-launch-work)
- [Maintaining this handover](#15-keeping-the-handover-useful)

## 1. Read this before changing anything

1. **Preserve the approved admin and dealer/salesman interiors:** layout, cards, tabs, navigation, status displays and existing behavior. The owner likes them. Ask before a material design, navigation or workflow change, and establish whether it affects **admin, dealer/salesman, or both**. Routine fixes within the requested scope do not require a new approval flow.
2. The owner subsequently approved refreshing the login page and redesigning **both admin and dealer interiors for mobile**, while explicitly preserving functionality. The current refresh retains the official purple/pink logo palette, practical labels with no slogans/quotes, and desktop support. The earlier branding refresh updated the **login page and shared colors** to match the official logo. The owner later requested a separate admin **Production Data** tab and the original Orders screen/export restored. These changes do not authorize a broader interior redesign.
3. Preserve existing data. Do not reset the database, reload sample data, overwrite environment files, or replace working files merely to resume development.
4. Read [AGENTS.md](AGENTS.md), this document, and the relevant current source. Before writing Next.js code, read the applicable installed guide under `node_modules/next/dist/docs/`, as required by AGENTS.md.
5. Confirm the actual checkout and environment. On the current workstation the maintained app is **`/Users/aditew01/Documents/ChatGPT/testing/order-app`**, package name `pareek-colours`. Another folder, `/Users/aditew01/Desktop/github/order-app`, is an older prototype; do not assume that similarly named folder is this app.
6. At this handover, substantial completed work is **uncommitted** on `main` (base HEAD `075d89b`). The current working tree, including new files and migrations, contains the completed features. Do not reset to HEAD, clean untracked files, or discard changes to obtain a supposed baseline. Inspect `git status --short` and `git diff` first.

**Source priority:** current owner instructions → current implementation and applied migrations → this maintained handover/README → historical design/setup documents. If code and this handover disagree, investigate; do not silently change the app to match an old document. The [original design](docs/specs/2026-11-13-order-app-design.md) explains the starting intent but predates the catalog, delivery and branding changes below.

## 2. Quick resume checklist

- Verify the checkout, dirty changes, running services and target database before editing.
- Establish the requested feature and affected role; retain the approved interior and unrelated work.
- Reuse the existing private `.env.local` when restarting. It is not a document to copy into chat or version control.
- Inspect the feature's screen, shared schema, API route, backend service and relevant SQL together.
- For a schema change, add a new migration; update database types, shared contracts, reads, exports and meaningful regression coverage as applicable.
- Use a separate disposable database for integration/security/browser tests. The owner's current local database is not a test fixture to reset.
- Run relevant checks, inspect the affected screen at desktop and mobile widths for UI changes, and update this file when behavior changes.

For an already configured local checkout, start missing services with `npm run db:start` and `npm run dev`. Open [the local app](http://localhost:3000). Do not rerun reset or production seeding as a restart procedure.

## 3. What the app does

A phone-friendly ordering app for Pareek Colours. Dealers and salesmen use the same ordering workflow and shared admin-managed catalog. They place orders and follow their own progress. Admins manage orders, dealer/salesman accounts, products, option masters, notifications and alert settings, and use a separate Production Data report to consolidate ordered pack requirements.

| Capability | Admin | Dealer / salesman |
| --- | --- | --- |
| Log in, change own password, log out | Yes | Yes |
| See orders | All orders | Own orders only |
| Place an order | No | Yes |
| Change saved order status | Yes | No |
| Edit submitted items/address | No | No |
| Download an individual order | Any accessible order | Own order |
| Export all business records | Yes | No |
| View/export consolidated Production Data | Yes | No |
| Manage dealer/salesman accounts | Yes | No |
| Manage products and option masters | Yes | No |
| Configure WhatsApp / device push | Yes | No |
| Create/delete admin accounts | Owner's terminal tool | No |

There is no separate end-customer module, price list, billing/payment flow, stock system, address book, per-account catalog assignment, dealer notification system, offline ordering or persistent order draft. New dealer/salesperson orders do not collect a delivery address; saved historical address snapshots remain available.

### Routes and current screens

`src/app` contains thin page wrappers. Screens live under `src/frontend/screens`.

| Route | Screen / behavior |
| --- | --- |
| `/` | `auth/HomeScreen.tsx`; redirects admin to `/admin/orders`, dealer/salesman to `/orders` |
| `/login` | `auth/LoginScreen.tsx`; public landing/login, email/password, show/hide password, validation and admin-contact help |
| `/change-password` | `auth/ChangePasswordScreen.tsx`; current password, new password, confirmation |
| `/admin/orders` | `admin/AdminOrdersScreen.tsx`; original status pipeline, new-order alert, search, account/status filters, pagination and full-data Excel export; list filters in URL |
| `/admin/production` | `admin/ProductionDataScreen.tsx`; separate admin report, product/dependent-quality/status/search/IST placed-date filters, consolidated ordered packs, readonly contributing orders and production Excel export |
| `/admin/orders/[orderId]` | `admin/AdminOrderDetailScreen.tsx`; shared order detail with admin status controls |
| `/admin/notifications` | `admin/NotificationsScreen.tsx`; recent new orders and other admins' latest status updates; marks seen on entry, also has mark-all button |
| `/admin/salesmen`, `/admin/dealers` | `admin/UsersScreen.tsx` with role prop; ordered profile forms, dealer assignments, account status filters/toggles, add/search/edit/reset password/delete and account order counts |
| `/admin/transports` | `admin/TransportsScreen.tsx`; admin-only transport directory with name/contact/phone, add/edit/search, Active/Inactive filters/toggles and confirmed soft deletion |
| `/admin/products` | `admin/ProductsScreen.tsx`; add, search, configure/rename and soft-delete products |
| `/admin/product-options` | `admin/ProductOptionsScreen.tsx`; quality, shade and pack-size master sections |
| `/admin/settings` | `admin/SettingsScreen.tsx`; WhatsApp settings/health, current-device push, all-data export and order date filters |
| `/orders` | `dealer/MyOrdersScreen.tsx`; own orders, monthly/in-transit counts, search/status filter, load more, refresh/pull-down and New order |
| `/orders/new` | `dealer/NewOrderScreen.tsx`; product/options/quantity, delivery/transport, review and submit/success |
| `/orders/[orderId]` | `dealer/OrderDetailScreen.tsx`; own saved order, status/progress, selections/address/remark and Excel download |

The current admin navigation is **Orders, Production Data, Notifications, Salesmen, Dealers, Transport, Products, Product Options, Settings**. Product Options currently groups all three masters on one page. The owner previously objected to this regrouping happening without asking; the standing instruction is to ask before future navigation changes, not to silently redesign it again.

Legacy routes are intentionally retained: `/admin/qualities` → `/admin/product-options#qualities`, `/admin/shades` → `#shades`, `/admin/pack-sizes` → `#pack-sizes`.

Shared shell/account behavior is in [AppShell.tsx](src/frontend/components/layout/AppShell.tsx): role navigation, account menu, change password, installation action, logout, IST date, unread badge, admin WhatsApp banner and service-worker registration. Admin mobile navigation includes keyboard/focus handling.

### Admin creation pattern

All admin management pages open with their lists and an **Add** button. Creating Products, Dealers, Salesmen and Transport opens the corresponding form in the existing management dialog; create forms are not displayed inline on initial load. Each quality/shade/pack-size master section also uses its own Add button and dialog. Successful save closes the dialog and refreshes/updates the list. Cancel, Escape and the close button dismiss an unsaved draft and return focus to Add; closing is disabled while a save is pending. Edit/reset/delete dialogs and underlying validation, saving, permissions and order behavior retain their existing rules.

### Dealer and salesperson profiles

Admin manages these accounts through the existing **Dealers** and **Salesmen** pages. Dealer form order is **Name → Company name → GST number → Email address → Mobile number → Address → Password → Active/Inactive**. Salesperson form order is **Name → Employee code → Email address → Mobile number → Address → Joining date → Assigned dealers → Password → Active/Inactive**.

Name, email and an initial password are required. New structured business/contact fields are optional so existing accounts can be edited without inventing missing details. A profile address can be empty; once entered it must be a complete valid India address. Both profiles reuse `DeliveryAddressForm` and its state/UT list and PIN lookup. Profile addresses remain optional admin-managed account data; they are not required or automatically copied into new orders.

**Assigned dealers** is a searchable multi-select dropdown with checkboxes, backed by dealer IDs. It lists every nondeleted admin-created dealer, including inactive dealers identified as such. A salesperson can have zero or many assigned dealers; a dealer may be assigned to more than one salesperson. Assignments are management data in this release: order ownership, order visibility and the shared catalog remain as described above. Deleted dealers are unavailable for new assignment.

Both account types default **Active**. Admin can change status during creation, in the edit form or using the toggle beside an account on desktop/mobile lists. **Salesmen defaults to active accounts** and supports inactive/all views. Deactivation immediately prevents app access, including existing sessions and direct database order creation; reactivation restores access using the existing credentials. It preserves orders, profile and dealer assignments. `deleted_at` remains a separate permanent-removal flag; do not implement deactivation by deleting/banning the Auth identity. Historical orders remain available to admin reports and account filters regardless of the owner's status.

Editing leaves the password unchanged when the password field is blank; the existing reset-password action is also available. Passwords remain exclusively in Supabase Auth. Profile and assignment changes save together in one DB transaction. Auth email/password changes cross the Auth/DB boundary: email failures use compensation; a password failure after a saved profile is reported explicitly so the admin can retry/reset without losing valid profile changes. Legacy `details` is retained for existing order/account displays; it is not discarded or silently parsed into new fields.

### Admin Transport directory

Admin → **Transport** maintains transport name (required, normalized whitespace, maximum 100), optional contact person (maximum 100), optional phone and Active/Inactive status (default Active). Phone accepts 7–15 digits within a maximum 30-character formatted value, including an optional leading `+`, spaces, parentheses and hyphens; mobile and landline contacts are supported. Call links remove formatting while preserving a leading plus.

The existing management pattern supports add, edit, search by name/contact/phone, All/Active/Inactive filters, status toggles and confirmed soft deletion. Live names are case-insensitively unique. Full directory management/contact data remains private to active admins. Active dealers/salespeople receive only active, nondeleted transport **IDs and names** for order entry. All accounts share the available list; there is no per-account transport assignment. Choosing Transport delivery requires selecting one admin-added transport. Neither delivery method asks the dealer/salesperson to enter an address.

## 4. Catalog: product options and spreadsheet import

### Owner-approved rules

- Admin controls the catalog. **All dealers and salesmen see the same available products**; no account-specific assignment.
- Quality, shade and pack size belong to a product's options. Do not make quality a separate product hierarchy.
- A product has three independent assigned lists: **qualities, shades and pack sizes**. Quality and shades are optional; at least one pack size is required for the product.
- The owner clarified that these lists belong to the **product**, superseding the earlier per-quality grouping. Every selected quality uses the same product shades and packs. Choosing/changing quality must not add nested configuration or reset a valid shade/pack selection.
- Admin first adds master values through the matching Add button in Product Options, then opens **Add product** and selects one or more of them in the product dialog. New products do not automatically receive every master value.
- Dealer/salesman first selects a product; only applicable assigned options then appear, followed by the pack quantity input.

The product row retains `variants` JSON for API/storage compatibility. Each selected quality is encoded as an entry with **identical product-level shade/pack arrays**; it is not a separate configuration hierarchy:

```json
[
  { "quality": "Economy", "shades": ["White", "Ivory"], "packSizes": ["1 L", "4 L"] },
  { "quality": "Premium", "shades": ["White", "Ivory"], "packSizes": ["1 L", "4 L"] }
]
```

A product with neither quality nor shade uses one null-quality entry, for example:

```json
[{ "quality": null, "shades": [], "packSizes": ["200ltr Barrel"] }]
```

These are shape examples, not requests to add catalog entries. Shared helpers convert between the three independent lists and this compatibility encoding. Existing differing lists are combined by exact label in first-occurrence order; no assigned choice is dropped. Past order snapshots keep their original selections.

### Editing, availability and validation

- Product **Add product** opens an initially hidden create dialog. **Configure** opens the same form for editing; supports product name and option changes. Quality, Shade and Pack size are peer selectors in one Product options section; there are no quality-specific subforms. Changing qualities preserves the product's shade/pack selections.
- Master lists support add/search/confirmed soft-delete. There is currently no master rename or drag-to-reorder UI. Lists sort by stored `sort_order`, then name. New pack sizes append to that order; other newly added types currently use `0`.
- Names trim/collapse whitespace, length 1–100; active names are case-insensitively unique within a catalog type.
- A product may have up to 100 selected qualities, distinct ignoring case. No-quality uses one null-quality compatibility entry. The shared shade/pack lists each allow up to 500 exact choices; packs cannot be empty. Validation checks limits again after combining any legacy input.
- Assignments contain **name strings**, not master row IDs. Deleting/recreating the same master spelling can make an old assignment available again.
- Deleted/missing master choices are excluded from new ordering. If all required qualities, shades or packs disappear, the product stays unavailable; it must not silently become quality-free or shade-free. Remaining active product choices are shared across its available qualities. Historical orders keep their submitted names and counts.
- Legacy `variants:null` products remain configurable by admin but are excluded from dealer ordering until configured. The edit form may initially show active shared choices for a legacy product; saving makes them explicit.
- `getProductOptions` retains an internal legacy fallback. **Do not expose this as all masters for a new order**: `getOrderingCatalog` and the DB RPC intentionally exclude unconfigured products.
- Server and transactional SQL revalidate availability; client checks alone are not authoritative.

### Imported source and correction

Original workbook on this workstation: `/Users/aditew01/Documents/pareekproduct list.xlsx`. The checked-in normalized source is [data/product-catalog.json](data/product-catalog.json). Runtime screens read the **database**, not the workbook/JSON on each request.

The normalized import contains **50 products, 60 option groups, 11 distinct non-null qualities, 194 shades and 34 pack sizes** after typo corrections. These describe the import, not the current DB count: admins may change the catalog, and pre-existing local entries were preserved.

Owner instruction: when a workbook quality exactly repeats its product name, that is a worksheet typo and the product has **no quality**. Corrections were applied to **NC THINNER, TARPIN and Plaster Coat Gyp. Mix.** in the source JSON and migration 11. This is an import-cleanup rule, not a new runtime restriction forbidding all same-name quality labels.

Migration 7 is the historical import; migration 11 corrects it while preserving shade/pack selections and existing orders. Do not rewrite old migrations to reproduce the corrected JSON. Add a new migration for future corrections to an already used database.

Key files: [ProductForm.tsx](src/frontend/components/admin/ProductForm.tsx), [ProductConfigurationDialog.tsx](src/frontend/components/admin/ProductConfigurationDialog.tsx), [MasterMultiSelect.tsx](src/frontend/components/admin/MasterMultiSelect.tsx), [product-options.ts](src/shared/product-options.ts), [catalog schema](src/shared/schemas/catalog.ts), [catalog.service.ts](src/backend/catalog/catalog.service.ts).

## 5. Ordering, quantities and status

1. Dealer/salesman selects a product in one reusable entry card, chooses its applicable quality/shade, pack size and number of packs, then clicks **Add**. Add validates that selection independently of delivery details and adds a committed item to the order.
2. After Add, **the product dropdown returns to Choose a product**; quality, shade and pack size clear and quantity resets to **1**. Saving an edited item also resets the entry. Select any product again to add another pack or variant. Added items remain intact. There is no Add another item/product step. Selecting another product resets only the entry choices and preserves every added item. Quality, shade and pack size remain independent product choices; changing quality retains the current shade/pack.
3. **Added items** are grouped into product tiles above the entry card, with Edit/Remove per item. Edit loads the entry card; **Save item** replaces that item, and **Cancel edit** preserves the original. Clear selection discards an unadded draft. Repeated identical combinations stay separate item lines, as supported by the existing API and Production Data aggregation.
4. Choose one delivery method, select an active transport for Transport delivery, and optionally add a remark. No address entry is required for either delivery method. Only added items contribute to counts, totals, review and submission. A fresh entry after Add does not block Review; an unadded changed selection or open edit must be added/saved or cleared/cancelled before reviewing, so entered quantities are not silently omitted.
5. Review shows the added products/options, delivery/transport and remark. Edit returns to entry with order and delivery state retained. Stale catalog choices are revalidated; unavailable entries can be edited, removed or cancelled. When a product no longer uses quality/shade, explicit No quality/Clear shade controls repair the entry without changing the committed item until Save.
6. Submit validates again and creates order + items atomically. Success links to the saved order. Starting a new order clears the form. Tile placement does not change item behavior. Optional order addresses require migration 20; the original repeat-add change did not need a migration.

Limits: **1–200 item lines**, whole-number **1–100000 packs per line**, optional remark up to **1000 characters**. Quantity is the number of packs, not volume, price or `packs × pack size` stored as a number. The 200-line cap counts added items only; editing remains available at the cap, and removing an item frees a slot.

**Review order:** the **Packs** column shows only the numeric count because Pack size has its own column. Saved order detail still uses `formatQuantity(quantity, packSize)` in its Quantity cell (for example `2 × 1 L`); the owner's numeric-only request applied to review. Do not unintentionally change either screen while editing the other.

When catalog selections become unavailable between editing and submission, `item_unavailable` returns the user to the form and refreshes the catalog. No available products shows admin-contact guidance and prevents review.

Order IDs use `ORD-` followed by six characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`; SQL retries collisions. Status values are:

`created`, `confirmed`, `in_production`, `in_transit`, `delivered`, `completed`, `cancelled`.

Admin can choose **any** valid status, including moving backward; there is no enforced transition graph. The DB keeps only the latest status-change time and actor, **not** a complete status history. Dealers/salesmen cannot update status or edit submitted orders; admins cannot edit submitted items/address either.

All displayed dates, month counts and export day boundaries use **Asia/Kolkata (IST)**. Order search is an ID prefix for dealers; admin also searches account name substrings. Default page size is 20, maximum 200.

### Admin Orders and separate Production Data

**Orders remains as before:** the status pipeline, new-order alert, search, dealer/salesman filter, status filter, order list and pagination retain their original behavior and layout. Its **Export Excel** button downloads the full three-sheet business export; it does not pass the order-list filters. Settings retains the same full export with optional date boundaries. Product and quality controls belong to the separate **Production Data** tab.

**Admin → Production Data** consolidates submitted item snapshots by the exact **product + quality + shade + pack-size label**. It sums numeric ordered pack counts, merges repeated lines for the same option in an order, and counts distinct contributing orders and accounts. Summary totals count distinct orders/accounts across all matching groups; do not add group order counts to obtain a unique order total. Pack labels stay separate: there is no conversion to litres/kilograms or multiplication of pack size into the pack count. Products with no quality or shade remain valid groups.

Filters are **Product**, dependent **Quality**, **Order status**, **Search**, **From date (IST)** and **To date (IST)**. **All qualities** includes every quality; **No quality** matches actual null-quality lines. Quality and `noQuality=true` require a product, are mutually exclusive, and apply to the same item line as the selected product. Changing/clearing product clears the previous quality choice. Search is a literal, case-insensitive substring of product, quality, shade, pack label, order ID or account name, capped at 100 characters. Dates are inclusive IST boundaries on the order's **placed date**, not its latest status-change date. Reversed/invalid date ranges show an error and prevent report/export requests. Filters stay in the URL.

The default **Pending production** scope includes **Created, Confirmed and In production**. Admins can also select **All statuses** or any one of the seven statuses. These are **ordered pack requirements for the selected statuses**. There is no produced quantity, remaining quantity, stock ledger or production-completion action. Opening **Details** is readonly and shows the option, total packs, and each contributing order's own pack count, account, current status, placed date and link to its admin order detail.

Product choices come from distinct **submitted order-item snapshots**, not only today's catalog. Renamed/deleted historical names remain selectable; a catalog product with no submitted order does not appear yet. The admin-only `/api/orders/products` endpoint returns sorted product names through an array RPC so more than 1000 distinct names are not silently truncated. Supplying `?product=...` also returns `qualities: (string | null)[]` saved for that product. The report and choices refresh every 60 seconds. The report also refetches on every mount, so returning after a status change refreshes the totals. Rapid filter changes retain pending selections; export and refresh wait for filter navigation to settle.

`/api/production` returns summary counts and all matching consolidated groups with their contributing orders. `/api/production/export` applies the same report filters and creates **Production Data** and **Contributing Orders** worksheets. Export is disabled while the current report is loading/refreshing or its filters are invalid. Both APIs and their database helpers require an active admin. Dealer/salesman screens are unchanged.

## 6. Delivery and India-only address

Exactly one of **Direct delivery** (`direct_delivery`) or **Transport** (`transport`) is selected. Dealers/salespeople do **not** enter address line 1/2, PIN, city or state for either method. New-order review omits the destination block and the UI submits `deliveryAddress:null`. No profile-address lookup or automatic address copy is added.

For **Transport**, the **Transport company** dropdown loads the admin's active/nondeleted names on demand and refreshes on focus. A selection is required and revalidated before review/submission; loading, errors/retry, an empty list and stale choices are explicit. Direct delivery hides/clears the transport selection. A server `transport_unavailable` response returns to entry, refreshes choices and retains all items/delivery/remark state.

New order input includes `transportId` (UUID for Transport, null for Direct). The five-argument transaction verifies/locks the active transport and stores `orders.transport_id` plus the **server-read `transport_name` snapshot** atomically. Later renames/deactivation/deletion never change submitted names. Existing orders with null transport snapshots remain valid. Callers cannot forge the transport name.

Migration **20** makes the existing address RPC argument optional in value (SQL NULL); its five-argument signature stays intact. The shared schema accepts an omitted/null `deliveryAddress` and normalizes it to null. A supplied non-null address still passes the same complete India-address validation and normalization, preserving API compatibility. Authorization, transport rules, product options, item limits and transaction atomicity remain unchanged. No column/backfill/delete is needed.

Old saved order addresses remain immutable and still appear in saved detail for both roles and individual/all-data Excel exports. Orders without an address omit that display and export blank address cells. Admin dealer/salesperson profile address fields and PIN lookup remain available and unchanged. Never invent a historical address.

The reusable address form/validator still applies to admin profiles and any supplied API address:

| Field | Rule |
| --- | --- |
| `line1` | Required when an address is supplied, trimmed, at most 200 characters |
| `line2` | Optional, trimmed, at most 200; default empty string |
| `pincode` | Six Indian digits, first digit 1–9: `^[1-9][0-9]{5}$` |
| `city` | Explicit city/town input, required, trimmed, at most 100 |
| `state` | Required canonical selection from 36 Indian states/union territories |
| `country` | Fixed `IN`; no country selector |

### PIN lookup behavior and implementation trap

- Authenticated `GET /api/address/pincode?pincode=...` uses the server-bundled `india-pincode@2.5.9` dataset. No entered address goes to an external postal service.
- Lookup suggests **state only** when unambiguous. City stays explicit/editable. District or post-office locality must not be substituted for city.
- Response is `{ pincode, state, district, localities }`; ambiguous state/district may be null. Localities are limited to 100; office lookup is limited to 1000.
- Stale requests are aborted; manual state choices made during lookup are preserved. Changing PIN clears the old inferred state.
- Invalid PIN →400, unknown →404, unavailable →503. A properly completed manual address can still be submitted. Successful postal lookup is not a prerequisite or proof of city correctness.
- **Keep the CommonJS adapter:** [postal-data.ts](src/backend/address/postal-data.ts) uses `createRequire(import.meta.url)` because this package's ESM entry references an invalid `__dirname`. [next.config.ts](next.config.ts) externalizes `india-pincode`. Replacing this with a normal import previously broke lookup; retain the real adapter regression test.
- The canonical state/UT list and postal aliases live in [india-address.ts](src/shared/india-address.ts). The DB validator in migration 12 mirrors the accepted states. Keep both in sync for an approved reference-data change.

Related files (admin profiles, API compatibility and historical addresses): [DeliveryAddressForm.tsx](src/frontend/components/orders/DeliveryAddressForm.tsx), [order schema](src/shared/schemas/order.ts), [pincode.service.ts](src/backend/address/pincode.service.ts), [migration 12](supabase/migrations/20261128000012_order_delivery_address.sql).

## 7. What is stored where

| Location | Contents / responsibility |
| --- | --- |
| Supabase Auth | Password hashes, authentication identities/sessions; passwords are not in public business tables |
| Database `users` | Structured account profile/role, India address, active and deletion flags, legacy details, admin push devices, notification seen time |
| Database `salesperson_dealers` | Salesperson-to-dealer assignment pairs; separate from order ownership |
| Database `transports` | Admin transport names, contact person, phone and active/deletion status; shared active name/ID choices for order entry, without per-account assignment |
| Database `catalog` | Products and quality/shade/pack masters, three independent product option lists encoded in `variants`, display order, soft-deletion status |
| Database `orders` + `order_items` | Submitted selections/counts, delivery method/transport, optional saved address, remark, owner, status/latest status change and WhatsApp outcome |
| Database `settings` | Singleton WhatsApp mode/recipient/consent/window and application message counters |
| Source code | Validation rules/limits, role/status/delivery enums, India state names, postal adapter, UI, labels, brand/theme, notification policy, export behavior |
| Source assets/data | Official logo/PWA icons; normalized import JSON and SQL migrations; local fixture seed |
| Private environment / host secrets | Supabase credentials, VAPID private key, Meta tokens/secrets, base URL and environment configuration |
| Browser memory | React form draft and React Query cache; lost on refresh/navigation/logout as applicable |
| Browser localStorage | Only `pc-ios-install-dismissed`, the iOS installation-tip preference |
| Browser PushManager + DB | Current-device push subscription and server subscription record |
| Service-worker cache | Public `/offline.html` only; no private orders, catalog response or authenticated pages |

Admin-managed catalog values belong in DB so changes apply to everyone without rebuilding the app. The import JSON is a reproducible reference, not a second live catalog. Static business rules and India reference choices currently belong in source; secret values belong in private environment configuration.

### Database tables: final shape

The application has **seven public business tables**, plus Supabase's Auth/system schemas. See [database.types.ts](src/backend/db/database.types.ts) and migrations for exact types/defaults/grants. `?` below means nullable.

| Table | Columns |
| --- | --- |
| `users` | `id` UUID → Auth user, `email`, `full_name`, `role`, `company_name?`, `gst_number?`, `mobile_number?`, `address?` JSONB, `employee_code?`, `joining_date?` date, `is_active` (default true), legacy `details?`, `deleted_at?`, `push_devices` JSONB, `notifications_seen_at`, `created_at` |
| `salesperson_dealers` | `salesperson_id` → user, `dealer_id` → user, `created_at`; pair primary key and role/deletion validation |
| `transports` | `id` UUID, `name`, `contact_person?`, `phone?`, `is_active` (default true), `created_at`, `deleted_at?` |
| `catalog` | `id` UUID, `type`, `name`, `sort_order`, `deleted_at?`, `created_at`, `variants?` JSONB |
| `orders` | `order_id`, `placed_by` → user, `status`, `created_at`, `delivery_type`, `delivery_address?` JSONB, `transport_id?` UUID → transport, `transport_name?` snapshot, `remark?`, `status_changed_at?`, `status_changed_by?` → user, `whatsapp_status`, `whatsapp_message_id?`, `whatsapp_error?`, `whatsapp_attempted_at?` |
| `order_items` | `id` UUID, `order_id` → order, `product`, `quality?`, `shade?`, `pack_size`, `quantity`, `position` |
| `settings` | Singleton `id` boolean constrained true, `whatsapp_mode`, `admin_whatsapp_number?`, `admin_opted_in_at?`, `last_admin_hi_at?`, `free_messages_month?`, `free_messages_count` |

Enums: roles `admin/dealer/salesman`; catalog types `product/shade/pack_size/quality`; delivery `direct_delivery/transport`; statuses as in section 5; WhatsApp mode `off/free_only/always`; WhatsApp result `not_sent/waiting/sent/failed`.

Product names/options, quantities, optional address and selected transport name are submitted snapshots. The order owner's name/email/details are read from the **current user profile**, not historical profile snapshots. Soft-deleting catalog entries/accounts preserves order history. There is no notification-event table, saved-address table, full audit table or automatic backup job.

Production Data is calculated from existing `orders`, `order_items` and `users`; it has no new business table or stored production-progress state. Report grouping, default status scope, labels and export formatting are defined in source/SQL.

### DB authorization and transactional functions

- All seven tables have row-level security (RLS); anonymous public-table access is revoked.
- Active users can read their profile and allowed active catalog; admins have wider visibility including deleted records. User management writes are privileged backend operations. Assignment rows are admin-readable only and writable only through the privileged profile transaction; an assigned salesperson does not gain dealer-order access.
- Admins see all orders; active dealers/salesmen see only their own. Items inherit parent order visibility. Direct authenticated item writes are revoked.
- `order_transport_options()` is an active-user-guarded, stable security-definer JSONB aggregate exposing only active/nondeleted IDs/names. It avoids the REST 1000-row cap without opening private directory rows.
- Transport rows have admin-only RLS. Authenticated grants cover select and only editable insert/update columns; no hard-delete, ID or creation-date updates. Soft-deleted rows cannot be updated through the normal client.
- Authenticated order updates are limited to the three status fields and admin RLS. Submitted fields cannot be edited through a normal client.
- `create_order(p_delivery_type, p_remark, p_items, p_delivery_address, p_transport_id)` is the authoritative atomic creation boundary: active dealer/salesman, configured active assigned choices, valid supplied address when present, active transport required for Transport (null for Direct), 1–200 lines, valid integer quantities, and one transaction. Admin cannot place an order. Migration 19 removes the older four-argument overload so transport selection cannot be bypassed.
- `save_catalog_product(p_product_id, p_name, p_variants)` requires active admin, normalizes independent product lists, and validates/locks selected active masters. Product saving does not create missing masters implicitly. `normalize_product_variants(jsonb)` is a pure helper; `catalog_product_shared_options_check` enforces canonical shared lists even for direct database writes.
- Authenticated helpers also include `is_active_user`, `is_admin`, `valid_product_variants`, `valid_delivery_address`, `order_status_counts`. `order_product_names()` and `order_product_qualities(p_product)` are callable through the authenticated role but explicitly require an active admin. Both use RLS/security-invoker behavior and return distinct sorted arrays from saved item snapshots; the quality array can contain null.
- `production_data(...)` is an active-admin-guarded, stable, security-invoker JSONB aggregation RPC. It reads saved order/item/account records, returns all matching groups with distinct totals and contributing orders in one snapshot, and does not change records.
- `save_managed_user(p_user_id, p_profile, p_dealer_ids)` is service-role-only and atomically creates/updates a managed profile and optionally replaces its assignment set. Omitted/null dealer IDs preserve assignments; an empty array clears them. Role/deletion checks and locks reject invalid/deleted targets; inactive dealers remain assignable. Only backend code that has verified the active admin may call it.
- Service-role-only helpers: `claim_whatsapp_orders`, `update_push_device`, `record_admin_hi`, `notification_time`, `mark_notifications_seen`, `soft_delete_admin`. They provide atomic claims, counters/device changes, DB time and last-active-admin protection.
- Legacy `ensure_product_option_directory` remains restricted and unused by current product saving. Do not reconnect it to bypass explicit master management.
- Database types are maintained in source, not automatically regenerated by every migration. Update them deliberately.

### Migration map

Apply in order; retain historical files. Migration numbers below are suffixes, not independent commands.

| File | Purpose |
| --- | --- |
| [20261113000001](supabase/migrations/20261113000001_types_and_tables.sql) | Enums, five tables and indexes |
| [20261113000002](supabase/migrations/20261113000002_security_rules.sql) | RLS, role helpers and restricted grants |
| [20261113000003](supabase/migrations/20261113000003_functions.sql) | Initial atomic order creation and status counts |
| [20261113000004](supabase/migrations/20261113000004_notification_helpers.sql) | WhatsApp claims/counters, push device and incoming-message helpers |
| [20261113000005](supabase/migrations/20261113000005_admin_account_helpers.sql) | Admin soft deletion, including last-active-admin/concurrency guard |
| [20261113000006](supabase/migrations/20261113000006_notification_timestamps.sql) | WhatsApp attempted timestamp and DB-clock notification helpers |
| [20261128000007](supabase/migrations/20261128000007_product_options.sql) | Product variants, item quality, optional shade, original 50-product/60-group import |
| [20261128000008](supabase/migrations/20261128000008_catalog_quality_type.sql) | Adds quality catalog enum; separate transaction before using the new value |
| [20261128000009](supabase/migrations/20261128000009_catalog_master_data.sql) | Quality masters and active-master validation for product save/order creation |
| [20261128000010](supabase/migrations/20261128000010_order_configured_products.sql) | Requires configured products; removes global-master ordering fallback |
| [20261128000011](supabase/migrations/20261128000011_correct_duplicate_product_qualities.sql) | Corrects three product-name-as-quality worksheet typos; preserves orders |
| [20261128000012](supabase/migrations/20261128000012_order_delivery_address.sql) | Validated immutable address snapshot; replaces old 3-argument create-order RPC with required-address 4-argument RPC; schema reload |
| [20261128000013](supabase/migrations/20261128000013_order_product_filter.sql) | Retained `(product, order_id)` item index and admin-guarded `order_product_names()` helper, now used for Production Data snapshot choices; no business-record changes |
| [20261128000014](supabase/migrations/20261128000014_order_product_quality_filter.sql) | Retained validated admin-only `order_product_qualities(product)` helper for Production Data dependent quality/null-quality choices; no business-record changes |
| [20261128000015](supabase/migrations/20261128000015_production_data.sql) | Adds active-admin-only `production_data(...)` JSONB aggregation RPC over saved orders/items/accounts; no new tables or business-record writes |
| [20261128000016](supabase/migrations/20261128000016_product_level_options.sql) | Combines existing configured shade/pack assignments into independent product-level lists; normalizes future saves and enforces common lists across compatibility entries; preserves order snapshots |
| [20261128000017](supabase/migrations/20261128000017_managed_profiles.sql) | Structured dealer/salesperson profiles, India profile address, Active/Inactive status and many-to-many dealer assignments; atomic service-only profile save, role/assignment validation, inactive-session and order-RPC enforcement; existing records preserved |
| [20261128000018](supabase/migrations/20261128000018_transports.sql) | Admin-only transport directory, normalized unique live names, contact/phone validation, Active/Inactive status, soft deletion and restricted grants/RLS; no account/order links or seeded transports |
| [20261128000019](supabase/migrations/20261128000019_order_transport.sql) | Required active transport selection for new Transport orders, immutable server-read name/ID snapshots, guarded name-only ordering choices, five-argument order RPC and removal of old overload; historical orders preserved |
| [20261128000020](supabase/migrations/20261128000020_optional_order_address.sql) | Allows null addresses for new Direct/Transport orders; validates supplied addresses as before; preserves RPC signature, security, transport checks and all historical records |

The current local database was advanced through migration **20** without a reset. Migration 20 allows null order addresses without changing any column, existing order, item or saved snapshot. Three active local sample transports (Test Transport 1, Test Transport 2, Test Transport 3) were separately added through the admin API at the owner’s request; they are editable/removable in Admin → Transport and are not seeded by a migration. Migration 19 preserves every original field/record in all seven business tables; existing order transport columns remain null and no directory entries are invented. It was verified first against isolated migrations 1–19, then applied locally with before/after fingerprints. Migration 18 adds an empty, admin-only transport directory and preserves all six existing business tables, including account assignments. Migration 17 added nullable profile fields, default-true `is_active` and an empty assignment table. Fingerprints of every original user column and all catalog/order/item/settings records matched before and after; no profile values or assignments were invented. Migrations 13–14 remain applied and their snapshot-option helpers are still used. Migrations 13–15 preserved all five business-table checksums. Migration 16 intentionally combined the differing shade/pack arrays on one existing product; an exact before/after comparison confirmed every assigned label, quality and catalog metadata field was preserved, with users/orders/items/settings unchanged. Verify migration state on any other environment; do not infer it from source files alone. Existing local DB migration command: `npx supabase migration up --local` after confirming the target. `db:reset` is destructive and is only for an explicitly disposable database.

## 8. Architecture and file map

```text
Browser UI → same-origin /api/* → backend/index.ts → routes → controllers
                                                          → feature services → models → Supabase/Postgres
                                                                             → Supabase Auth / push / Meta
```

| Path | Responsibility |
| --- | --- |
| [src/app](src/app) | Thin App Router pages, role layouts, HTTP route handlers and root metadata |
| [src/frontend/screens](src/frontend/screens) | Complete user-facing screens |
| [src/frontend/components](src/frontend/components) | Shared UI, shell, product/user forms and delivery form |
| [src/frontend/api-client](src/frontend/api-client) | Typed browser HTTP calls; canonical transport is `client.ts` |
| [src/frontend/hooks](src/frontend/hooks) | Session/catalog/notification query hooks |
| [src/frontend/lib](src/frontend/lib) | Browser-side pure helpers, grouped by purpose: error messages, fresh profile-address drafts and order draft conversions/grouping |
| [src/frontend/components/orders](src/frontend/components/orders) | Product entry, committed-item list, review and reusable India address form (used in admin profiles); NewOrderScreen owns state and submission |
| [src/frontend/components/ui](src/frontend/components/ui) | Focused controls/display modules, with the existing index re-exporting their public API |
| [src/frontend/styles](src/frontend/styles) | Shared theme and component/responsive styling |
| [src/backend](src/backend) | Server-only route/controller/model layers, feature services, DB clients, export and alerts |
| [src/backend/index.ts](src/backend/index.ts) | Main backend HTTP entry point; exports the handlers used by all 27 Next.js API adapters |
| [src/backend/routes](src/backend/routes) | Feature route files attach authentication/origin policy through `withApi` to named controllers |
| [src/backend/controllers](src/backend/controllers) | Parse HTTP input, invoke services and return the existing response/status/downloads |
| [src/backend/models](src/backend/models) | Typed Supabase queries and RPC calls for orders, catalog, users, transports, auth profile checks, reports, settings and notifications |
| [src/backend/http/handler.ts](src/backend/http/handler.ts) | `withApi`: origin, session, role, validation errors and no-store handling |
| [src/backend/production](src/backend/production) | Admin report service and separate two-sheet production workbook |
| [src/frontend/screens/admin/ProductionDataScreen.tsx](src/frontend/screens/admin/ProductionDataScreen.tsx) | Separate Production Data filters, totals, groups and readonly order details |
| [src/shared/schemas/production.ts](src/shared/schemas/production.ts) | Shared report/export filter validation and pending-status scope |
| [src/backend/config/env.ts](src/backend/config/env.ts) | Lazy validated/cached server environment |
| [src/backend/db](src/backend/db) | Cookie/RLS client, privileged admin client, DB types and server-only sequential page reader |
| [src/backend/orders/orders.mapper.ts](src/backend/orders/orders.mapper.ts) | Canonical saved order/address/transport and item mappings reused by detail, notifications and exports |
| [src/shared](src/shared) | Client/server-safe types, Zod schemas, status/delivery labels, IST formatting, India/catalog rules |
| [src/shared/validation.ts](src/shared/validation.ts) | Canonical Zod issue-to-field mapping for form and API errors |
| [src/proxy.ts](src/proxy.ts) | Session refresh/page redirects; API authorization remains in API/service layers |
| [supabase](supabase) | Local service configuration, migrations and disposable sample seed |
| [scripts](scripts) | Owner admin tools, deliberate production seed and local setup/simulation |
| [tests](tests) | Unit, DB integration, security and browser regression checks |

The browser never connects directly to Supabase. ESLint rejects backend, database-client and server-runtime imports in frontend code, frontend/route dependencies in backend code, and UI/framework/server dependencies in shared code. Thin `src/app` entry points compose these layers. Server-only markers also protect backend modules. User requests normally use the cookie client/RLS; service-role operations stay private and require explicit role/activity guards.

### Backend file pattern

```text
src/app/api/orders/route.ts           # Next.js GET/POST adapter only
src/backend/index.ts                 # Public route exports; no separate server process
src/backend/routes/orders.routes.ts  # Auth policy + controller registration
src/backend/controllers/orders.controller.ts  # Request/response handling
src/backend/orders/orders.service.ts # Authorization and business workflow
src/backend/models/orders.model.ts   # Database reads, writes and RPC calls
src/backend/orders/orders.mapper.ts  # Saved-row → response conversion
```

Next.js owns server startup and URL dispatch; keep the required `src/app/api/**/route.ts` files as thin exports from `@backend/index`. There is no Express server or additional port. The same route/controller pattern covers address lookup, authentication, catalog, exports, notifications, orders, production, push, settings, transports, users and the WhatsApp webhook. Not every feature needs a new model: PIN lookup uses the bundled postal provider; push database operations share the notifications model.

Models receive the existing request/RLS or explicitly privileged DB client from the service. Preserve which client is used, query filters/order/pagination, transactional RPC calls, and compare-and-swap behavior. DB table types remain canonical in `db/database.types.ts`, and client/server input schemas remain in `shared/schemas`. Do not duplicate schemas or introduce an ORM just to rename the model layer. The former `orders.repo.ts`, `catalog.repo.ts`, `users.repo.ts` and `transports.repo.ts` moved into `models/*.model.ts`; do not recreate compatibility copies.

The dependency direction is `index → routes → controllers → services → models`. Internal layers import their direct dependencies rather than the main index. ESLint enforces frontend/backend/shared boundaries and prevents route/controller/model imports from pointing back up these layers. `ApiAction` in `http/context.ts` is the shared controller function contract; `withApi` retains its existing exception/origin/session/cache handling.

`withApi` requires the request `Origin` to exactly match `new URL(APP_BASE_URL).origin` for unsafe methods, including public login. The signed WhatsApp webhook is the deliberate exception. Auth is `none`, `user` or `admin`; services add resource/role checks. Session cookies are HTTP-only, SameSite=Lax and Secure in production.

Keep one canonical helper per responsibility, grouped with its domain rather than in a single unrelated utilities file. Cross-environment pure rules live in `src/shared`; browser draft/display helpers live in `src/frontend/lib`; database helpers and row mapping stay server-only under `src/backend`. Feature services retain authorization, validation, business rules, error mapping and provider orchestration; model files own table queries and RPC calls. Controllers do not bypass services, and UI components do not query Supabase. Supabase Auth operations stay in their auth/account services; HTTP transport to push/Meta remains in notification integrations. The shared page reader preserves each caller's filters, ordering and page size; it does not broaden the existing single-query catalog limit.

`getOrderItemIssue` in `shared/product-options.ts` returns the first invalid field and message directly; forms must not infer fields by searching error text. `getOrderItemError` remains the message-only adapter for server callers. Both preserve the product → quality → shade → pack size → quantity priority, optional quality/shade behavior and master-data availability checks. `issuesToFieldErrors` preserves dotted paths and last-issue precedence, including nested address and item fields. Form schemas and backend parsing remain in place; moving a helper must not move authorization into the browser.

API JSON errors are `{ "error": { "code", "message", "fields"?: { "field.path": "message" } } }`. Validation uses dotted paths, including `deliveryAddress.line1`. Responses are no-store. `checkedFetch` sends same-origin credentials; 401 and inactive/deleted-account 403 responses navigate to login so private query memory is discarded. Login/logout clear account query context.

### API inventory

“User” means an active authenticated account, with any narrower resource rules below.

| Endpoint | Method | Access / purpose |
| --- | --- | --- |
| `/api/auth/login` | POST | Public, origin-checked login |
| `/api/auth/logout` | POST | Origin-checked cookie logout, also available after account deactivation |
| `/api/auth/change-password` | POST | User; verifies current password and requires a different new one |
| `/api/me` | GET | User profile/session |
| `/api/address/pincode` | GET | User; PIN reference lookup |
| `/api/catalog` | GET | User; dealer assigned-only ordering catalog; admin `all=true` includes deleted |
| `/api/catalog` | POST | Admin create (201) |
| `/api/catalog/[id]` | PATCH / DELETE | Admin; PATCH products only; DELETE soft-deletes |
| `/api/orders` | GET | User's visible orders; filters/search/paging, admin placedBy filter |
| `/api/orders` | POST | Dealer/salesman create (201); `transportId` required for Transport, null for Direct; `deliveryAddress` omitted/null by the UI (supplied addresses still validated); saved detail returns immutable `transport:{id,name}` or legacy null |
| `/api/orders/summary` | GET | User; visible status/month counts |
| `/api/orders/products` | GET | Admin; Production Data snapshot choices: distinct saved product names; optional `product` adds that product's quality choices including null |
| `/api/production` | GET | Admin; consolidated report; optional `product`, `quality` / `noQuality=true`, `status`, `search`, inclusive IST `from` / `to` placed dates; defaults to pending production |
| `/api/production/export` | GET | Admin; same production filters; two-sheet Production Data / Contributing Orders Excel |
| `/api/orders/[orderId]` | GET | Owner or admin |
| `/api/orders/[orderId]/status` | PATCH | Admin |
| `/api/orders/[orderId]/export` | GET | Owner or admin |
| `/api/users` | GET / POST | Admin; managed dealer/salesman list/create; includes role/search/deleted and active/inactive/all status options; default API status is all to preserve historical order filters |
| `/api/users/[id]` | PATCH / DELETE | Admin; managed dealer/salesman only |
| `/api/users/[id]/reset-password` | POST | Admin; managed dealer/salesman only |
| `/api/transports` | GET / POST | Admin; paginated complete directory/search/status list and creation |
| `/api/transports/[id]` | PATCH / DELETE | Admin; edit/status change and soft deletion |
| `/api/transports/options` | GET | Active user; `{transports:[{id,name}]}` for active/nondeleted transports only; no private contact/status fields |
| `/api/notifications` | GET | Admin inbox |
| `/api/notifications/seen` | POST | Admin mark seen |
| `/api/push/subscribe` | POST / DELETE | Admin device subscription |
| `/api/settings` | GET / PATCH | Admin |
| `/api/export` | GET | Admin full business Excel: Orders, Salesmen & Dealers, Catalogue; optional inclusive IST `from` / `to` placed dates only |
| `/api/whatsapp/webhook` | GET | Public Meta verification-token handshake |
| `/api/whatsapp/webhook` | POST | Raw-body HMAC-SHA256 verified Meta events; raw text length capped at 1,048,576 |

### Refresh, browser state and scaling limits

- React Query is memory-only: default stale time 15 seconds, retries disabled, refetch on window focus. New-order catalog always refreshes on focus. Transport choices load when Transport is selected and refresh on focus.
- Admin orders/summary, Production Data/report choices and shell notification/settings queries refresh every 60 seconds. Dealer order list uses manual refresh, pull-down and focus refresh; no 60-second list polling.
- New-order draft is component state only. No saved draft, offline queue or persistent private response cache.
- Orders are paginated; item reads, exports and WhatsApp backlog explicitly page results. User, dealer-assignment and transport-directory reads page results to avoid the API row cap. **Catalog list queries remain single queries subject to the configured Supabase API 1000-row limit.** Do not claim unlimited listing or expand usage past that without adding pagination deliberately.
- Production Data returns one JSONB response containing all matching groups/orders rather than paginating a capped item query. Response size can grow with the selected scope; no report pagination or background export job is implemented.
- No realtime WebSocket subscription or durable background-job service is configured.

## 9. Notifications, WhatsApp, PWA and Excel

### Admin inbox and push

The inbox derives entries from orders, not a separate event table: new orders plus the latest status change by another admin in the last 30 days, maximum 100 merged entries. An admin's own status changes are excluded. Read state is `users.notifications_seen_at`, using DB clock helpers. Repeated changes are not retained as independent history.

Orders save first; Next `after()` initiates best-effort push/WhatsApp afterward. Alert failure does not roll back the order. Outer alert operations have 5-second limits; push/Meta HTTP calls have 4.5-second limits. There is no durable retry scheduler or guaranteed background delivery.

Admin push is per browser/installed device. Subscriptions are atomically maintained in `users.push_devices`; outbound providers are restricted to approved HTTPS push hosts. Expired 404/410 subscriptions are removed. Logout disables the admin device subscription; nonadmin login clears stale admin push/visible notifications. The service worker checks `/api/me` for an active admin before displaying a notification.

### WhatsApp

- One configured receiving admin number; dealer alerts are not implemented.
- Modes: `off`, `free_only`, `always` (paid/template fallback). Number and explicit consent are required. Changing the recipient clears the old consent/window.
- `free_only` uses a **23h50m service-window margin** and an application policy of **1000 messages per IST month**. These are app rules, not promises about current Meta billing or allowances.
- UI says send “hi”; backend accepts **any recent message from the configured number**. Messages at least 24 hours old or more than 60 seconds in the future are ignored; original timestamps prevent replay from extending a window.
- Waiting orders flush when a valid incoming recipient message opens the window. Backlog is paged and combined into an alert; text lists at most 100 IDs plus the remaining count.
- SQL reserves/claims messages atomically before sending, preventing duplicate claims/counter overruns. Failed or ambiguous calls retain the reservation conservatively. A crash with a `claim:<uuid>` marker can require investigation; do not blindly resend and risk duplicates/charges.
- Signed webhooks validate the **raw body** with timing-safe HMAC comparison and persist processing before acknowledging. A status callback arriving before the sender records its ID can receive 503 so Meta retries.
- Latest outcome, ID, error and attempt time are on the order. Settings shows the last failure regardless of age; the shell's recent-failure banner filters to 24 hours.
- `WHATSAPP_DRY_RUN=true` logs a simulation and synthetic ID; no Meta send. `npm run simulate:hi` is a signed local-only helper.
- Real sending, template approval, billing and recipient consent must be deliberately configured and tested before launch.

Primary files: [notifications](src/backend/notifications), [settings.service.ts](src/backend/settings/settings.service.ts), [alerts-and-export.md](docs/alerts-and-export.md) (older operational context; current rules above take precedence).

### Installation and offline behavior

[manifest.webmanifest](public/manifest.webmanifest), [sw.js](public/sw.js) and official icons support PWA installation. iPhone installation uses Safari Share → Add to Home Screen; real push/install checks need HTTPS and suitable device/browser support.

Current SW cache version is `pareek-colours-offline-v2`. It caches **only `/offline.html`**. Authenticated pages, orders and API responses are not cached. Navigation tries the network and can show a public offline explanation; orders require a connection. Push-click links are restricted to same-origin admin order routes.

### Excel export

Individual/full business exports use [src/backend/export/excelExport.ts](src/backend/export/excelExport.ts); the separate production workbook uses [src/backend/production/production.export.ts](src/backend/production/production.export.ts). Both use ExcelJS in memory.

- Individual order export is owner/admin only; optional Quality column appears when needed.
- The restored full admin export always has **Orders**, **Salesmen & Dealers**, **Catalogue** sheets. Orders' Export Excel requests this complete workbook without applying its list filters. Settings can supply inclusive `from` / `to` IST placed-date boundaries; `/api/export` accepts only these date filters. Dates filter **orders only**; account/catalog sheets remain full. Deleted users/catalog entries are included; admin accounts are excluded from the account sheet.
- Production Data has its own `/api/production/export` workbook: **Production Data** contains exact product/quality/shade/pack-label groups, numeric total packs, distinct order counts and account counts; **Contributing Orders** contains each group/order contribution and its account, role, current status, placed date and numeric packs. Both sheets record the selected report filters/status scope. It is separate from the full business export.
- Individual/full business exports include delivery method and six address fields; historical null addresses are blank. An individual order with a transport snapshot includes a Transport name row; the full Orders sheet appends a Transport name column, leaving previous columns in place. Names use the saved snapshot; legacy/direct rows are blank. Country displays India. Production Data is a pack-requirement report and does not include delivery addresses.
- Full business exports page records (500-row pages; item queries in batches of 100 order IDs), avoiding the default API row cap. Production exports use the same complete JSONB aggregation as the report.
- Strings that could execute as spreadsheet formulas (`=`, `+`, `-`, `@`, including after whitespace/control characters) are escaped.
- The account sheet retains its original reporting columns; the new structured profile and salesperson-dealer assignment fields are managed in app and are not added to the workbook in this change. Transport directory contact/status rows are managed in app and are not included as a separate export; the chosen transport name is included on order downloads.
- No passwords, private push subscription keys or configuration secrets are exported. Downloads are private/no-store.
- This is business reporting, **not a complete DB/Auth backup or restore format**. No automatic application backup job is configured.

## 10. Branding and approved appearance

Official full logo: [public/icons/pareek-logo.png](public/icons/pareek-logo.png), sourced from [Pareek Colours](https://www.pareekcolours.com/). Keep its white background/mat and aspect ratio. PWA/apple icons are under `public/icons`.

| Token / use | Current color |
| --- | --- |
| Brand purple / `--color-ink` | `#5F3085` |
| Secondary purple / `--color-ink-2` | `#75479A` |
| Main action pink / `--color-accent` | `#C91868` |
| Action hover | `#AC1459` |
| Page background | `#F6F5F8` |
| Surface | White |
| Main text / muted | `#2C2333` / `#6C6075` |

[theme.css](src/frontend/styles/theme.css) owns palette, typography and geometry tokens; [components.css](src/frontend/styles/components.css) owns component/responsive rules. Fonts are Bricolage Grotesque headings and Figtree body through Next font. The earlier recoloring preserved geometry and status palettes. The owner then explicitly approved redesigning both portals for mobile while retaining functionality. The current mobile refresh uses clearer page headers, white cards, larger touch targets, 16px form controls, readable filters, and a refined navigation drawer with focus/scroll handling. Shared theme colors affect both portals; all seven semantic status palettes remain unchanged.

The public landing is `/login`, with the official logo, practical “Order management” label, decorative CSS paint swatches and a white login card. Mobile uses a compact brand panel above the form; desktop uses the two-panel composition. No image generator, new image assets or extra dependencies are needed. There is no additional marketing homepage.

Do not reintroduce decorative wording removed at the owner's request, including “LET'S GET STARTED”, “A few details, a fresh batch of possibilities”, “GOOD TO SEE YOU”, “FROM YOUR COLOUR BOOK”, “Made for the way you work”, or “One last look before we get to work”. Keep plain functional copy.

Existing accessibility includes skip link, labelled fields/actions, validation announcements, dialogs and focus/keyboard behavior. Preserve these; no claim of formal full accessibility certification has been made.

Mobile order review, saved order items and Production Data rows use labelled cards at widths up to 639px; larger screens keep native tables. Their semantic table roles and selected values remain available. Review still shows numeric Packs only; saved order detail still uses its existing quantity format. These mobile appearance changes do not change business behavior. The later repeat-add workflow and transport-order association are separately approved functional changes described in sections 5–6.

## 11. Local setup, environment and account tools

### Runtime and first setup

Current lockfile versions: Next **16.4.6**, React **19.3.1**, TypeScript **6.0.3**, Supabase CLI **3.1.0**, Vitest **5.1.0**, Playwright **1.65.0**. Other core dependencies include React Query, React Hook Form/Zod, React Aria Components, Lucide, ExcelJS, india-pincode and web-push. Read [package.json](package.json) / lockfile for authoritative versions; do not upgrade to solve an unrelated task.

Use npm 10+ and a supported Node version: **24.15+ recommended**, or `^22.22.2` / `>=26` per `engines`. System Node 22.16 on the original workstation is too old for the declared engine range. The bundled Node used in verification was 24.22.3 at `/Users/aditew01/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`; this is machine-specific, not a deployment path.

For a **new disposable development checkout**, with Docker running:

```bash
npm ci
npm run db:start
npm run env:local
npm run dev
```

First Supabase start initializes a fresh database with migrations/local seed. App: `http://localhost:3000`; Supabase API: `http://127.0.0.1:54321`; DB: port `54322`; Studio: `http://127.0.0.1:54323`. Current local project/container identity is `order-app` / `supabase_db_order-app`. Separate disposable environments must not accidentally share the same existing DB/ports/project identity.

`env:local` reads local Supabase status, generates VAPID keys and creates ignored `.env.local`; it refuses a remote target, does not print credentials and does not overwrite an existing file. Keep the existing file on restart. A per-command registry fallback used on this network is `npm ci --registry=https://registry.yarnpkg.com`; no global registry setting was changed.

### Environment variables (names only; keep values private)

| Variable | Purpose |
| --- | --- |
| `APP_BASE_URL` | Exact app origin including scheme/port; mutation origin checks and links |
| `SUPABASE_URL` | Project API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Server-side user/RLS client key (older naming: anon) |
| `SUPABASE_SECRET_KEY` | Server-side privileged key (older naming: service role) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Only public browser environment key |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Private push signing and contact |
| `WHATSAPP_DRY_RUN` | Keep true until real Meta setup is ready |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Meta access token and sending number ID |
| `META_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Signature/verification secrets |
| `WHATSAPP_API_BASE_URL` | Required HTTPS Graph API origin; no credentials, path, query or fragment |
| `WHATSAPP_API_VERSION` | Required Graph version; verify support at setup |
| `WHATSAPP_TEMPLATE_NAME` | Required approved template name |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Required language code matching the approved template |

See [.env.example](.env.example). Environment validation is lazy/cached; base/Supabase/VAPID values are needed, and real WhatsApp mode adds required Meta credentials. Use separate production Supabase/VAPID credentials. `.env.local` and `.env.production.local` are ignored; never expose actual values in docs, chat, logs or browser bundles.

Deployment values have one template in `.env.example`. `env:local` reads it rather than duplicating the website URL, Meta endpoint/version/template/language or push-contact defaults in the setup script. WhatsApp runtime configuration now requires those explicit connection/template values (including during simulation); only `WHATSAPP_DRY_RUN` retains a safety default of true. Existing local credentials were preserved when adding missing nonsecret settings. Restart after editing server variables; public VAPID changes need a rebuild.

Frontend API/navigation paths stay relative to the current origin. The local webhook simulator requires `APP_BASE_URL`. Playwright loads `.env.local` without overriding shell values and derives its base URL, Origin headers and dev-server host/port from `APP_BASE_URL`; its target must be a local HTTP origin. Discovery with `--list` is read-only, but real browser tests still require a disposable database. Fixed security allowlists, internal routes, fixture data and local Supabase infrastructure configuration are not deployment secrets. Catalog/accounts/orders remain in the database.

### Local fixture login accounts

These are **local sample credentials only**, not production accounts. All use password **`localpass123`**.

| Role | Emails |
| --- | --- |
| Admin | `admin1@example.com`, `admin2@example.com` |
| Dealer | `dealer1@example.com`, `dealer2@example.com` |
| Salesman | `sales1@example.com`, `sales2@example.com` |

`dealer3@example.com` is intentionally soft-deleted for security tests. Do not reset the DB just to restore a fixture password or expected count. Never load [supabase/seed.sql](supabase/seed.sql) into production.

### Commands and account management

| Command | Use / caution |
| --- | --- |
| `npm run dev` | Development server on `0.0.0.0:3000` by default |
| `npm run build` / `npm start` | Production build / local production server |
| `npm run db:start` / `npm run db:stop` | Local services start/stop |
| `npx supabase migration up --local` | Apply pending migrations to the confirmed local DB |
| `npm run db:new -- descriptive_name` | New migration; do not rewrite an applied one |
| `npm run db:reset` | **Destructive:** replace DB with migrations + local sample seed; disposable DB only |
| `npm run admin -- add` | Interactive admin creation |
| `npm run admin -- reset-password` | Interactive admin password reset |
| `npm run admin -- delete` | Soft-delete admin; last-active-admin guard |
| `npm run seed:prod` | Deliberate production seed using `.env.production.local`; not a resume command |
| `npm run simulate:hi` | Signed local-only WhatsApp webhook simulation |

UI account management is dealer/salesman only: ordered structured profiles and India address, multiple dealer assignments for salespeople, reversible Active/Inactive status and passwords at creation/edit/reset. See section 3 for field order and optional-field rules. GST accepts 15 uppercase alphanumeric characters; mobile accepts 10 digits; company name is at most 200 characters and employee code 50. Joining date is a valid YYYY-MM-DD date. Passwords are 8–1024 characters; email is normalized lowercase. No self-signup or email recovery flow is implemented. Users can change their password after proving the current one. Admin shares a reset password directly outside this app when needed.

Owner admin CLI defaults to `.env.local`; append `--production` to use `.env.production.local`. It displays the target host, but its default mode does not itself enforce localhost: **check the host before changing accounts**. Password input is hidden. Deletion preserves orders, sets `deleted_at` and bans Auth access; the public deletion flag blocks existing sessions. This permanent owner/admin deletion flow is separate from reversible dealer/salesman deactivation through `is_active`. A failed Auth-ban final step is reported and needs follow-up.

`seed:prod` always selects `.env.production.local`, imports ignored `data/catalog.csv` (`type,name,sort_order`), preserves existing names and creates missing admins until there are two active admins. It does **not** configure variants for imported new product rows; configure them in admin before dealers can order them. It is not a generic spreadsheet re-import/synchronization tool.

## 12. Verification and test safety

Safe baseline checks that do not intentionally write business data:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run build
```

Only in a **separate disposable local database environment**, after checking `.env.local` actually targets it:

```bash
npm run test:int
npm run build
npm run test:security
npm run test:e2e
```

Integration, security and browser suites create/change accounts, products, orders and global settings. Their environment loader does **not** enforce a local/disposable URL. Do not run against production or the owner's retained working database. Existing [backend-setup.md](docs/backend-setup.md) reset instructions apply only to a disposable setup, never a routine resume.

`npm test` chains unit/integration/security but does not build. Build first for the security browser-bundle inspection. Browser tests expect fixture state; reset only their isolated disposable database when required. Locally Playwright uses installed Chrome; CI installs Chromium. CI mode starts its own app server; local mode can reuse the running server. Tests run serially for DB/browser work.

Useful coverage locations:

- `tests/unit/shared`: schemas, optional product options, India states and IST formatting.
- `tests/unit/frontend`: product/master forms, dealer ordering, review quantity, address lookup/races/manual fallback, saved address, account/settings/push privacy, and Production Data dependent filters/totals/details/export/loading/validation/empty states.
- `tests/unit/backend`: configured catalog filtering, RPC payloads, PIN service + actual package adapter, Excel safety/address and notification/webhook behavior, plus production schema/service/access and separate workbook coverage.
- `tests/backend`: transactional/RLS behavior and notification integration.
- `tests/security`: anonymous/dealer isolation, deleted accounts, admin boundaries, immutable fields, webhook verification and no private credentials in browser output.
- `tests/e2e/order-flow.spec.ts`: browser order workflow.

Temporary staging checkouts with symlinked dependencies may need `npm run test:unit -- --no-cache --fsModuleCachePath /private/tmp/UNIQUE_CACHE` to avoid cache permissions. Next/Turbopack builds should run in the real checkout; external dependency symlinks in temporary copies can fail. On this workstation, building while the development server was running left an older export handler loaded until the development server restarted. If source/tests and a live response disagree after a build, refresh the app server before changing correct business logic; restarting the app does not require a DB reset. A later post-build development restart produced repeated Fast Refresh/full page reloads despite successful APIs and no runtime error. Stopping the owned development server, moving generated `.next/dev` aside to a temporary folder and restarting resolved it; the same browser smoke then passed. This repair changes generated development cache only, not source or database records.

### Recorded evidence at this handover

- Historical baseline: branding/cleanup passed lint, typecheck, production build and **190 unit tests across 27 files**. The earlier product/quality-on-Orders implementation subsequently passed those checks and **235 unit tests across 31 files**, including mixed-product exports and a 501-order/1092-line fixture. That Orders UI/export approach was superseded by the owner's request for a separate Production Data tab; these historical counts are not the current suite total.
- Branding verification checked 14 admin/dealer desktop/mobile interior geometry snapshots without layout changes, plus login at widths 320, 375, 701, 768, 1024, 1280 and 1440, validation/password visibility and both role logins.
- Delivery work was checked against an isolated scratch DB applying migrations 1–12, including RLS/immutability, old RPC removal, both delivery methods, optional quality/shade combinations and malformed-address rejection. Existing local business records were preserved when applying migration 12. The scratch database was removed.
- Product-filter migration 13 passed in a separate scratch database after migrations 1–12, including 1007 distinct historical names and admin/dealer/deleted/anonymous boundaries. Migration 14 was separately verified for dependent qualities, null-quality and same-line matching/access. Scratch databases were removed; retained business-table checksums were unchanged after the additive migrations.
- Historical read-only checks of the superseded Orders-filter implementation covered Aluminum Paint/Premium, matching-order counts/pagination, combined filters, null-quality, mixed-product/quality exclusion, its former product-only workbook, access boundaries and desktop/tablet/mobile geometry. Those results do not establish the final separate Production Data page or its two-sheet workbook.
- Latest separate Production Data implementation: **258 unit tests across 35 files** and full ESLint passed. The 11 focused frontend cases include rapid quality/status changes before URL navigation commits and refreshing a fresh cached report on return. The 30 new backend/shared cases cover validation, IST dates, permissions, RPC arguments, formula-safe Excel cells, numeric packs and contributors. Repository TypeScript checking and the final production build passed.
- Migration 15 passed a clean isolated migrations 1–15 bootstrap, exact option grouping, repeated lines, distinct global/order counts, null-versus-named values, separate pack labels, IST date/status/literal-search filters, 1005 groups, and active-admin/dealer/salesman/deleted/anonymous access boundaries. The scratch database was removed. Retained catalog/users/orders/items/settings fingerprints matched before and after the local migration and read-only checks.
- Final read-only live review matched report totals to saved order details, including Aluminum Paint / Aluminum Paint Premium; default, single and all statuses; null-quality filtering; the two-sheet report workbook and actual download button; Details/order links; rapid quality/status changes; invalid filters; admin API/page/navigation boundaries; and desktop 1280, tablet 768 and mobile 375 layouts without page overflow or browser errors. Orders and the full export source match the pre-filter baseline byte-for-byte, and the live full export still contains all three original sheets and all item lines.
- Independent product options: **268 unit tests across 35 files**, full ESLint, TypeScript and production build passed. Focused coverage includes 31 product/order UI cases and 65 shared/schema/catalog cases. Live browser checks verified three peer selectors; changing/removing qualities retains shades/packs; mocked saves encode shared lists without adding records; existing configuration; dealer choices before quality; quality changes retaining selected options; review; optional quality/shade; and desktop/tablet/mobile layouts without overflow or browser errors.
- Migration 16 passed isolated legacy-fixture and clean migrations 1–16 bootstraps: exact-label/first-use unions, extra JSON fields and metadata, all 18 quality/shade/pack combinations, absent quality/shade, active-master and role guards, shared-list constraints, combined-list limits and atomic rollback. Both scratch databases were removed. Retained migration 16 changed only the expected product configuration; exact catalog comparisons and non-catalog checksums passed.
- These are dated verification results, not evidence of a live production deployment or a claim that every mutating integration/browser suite was rerun against retained data. Continue using isolated databases for those suites.

[CI](.github/workflows/ci.yml) uses Node 24, npm ci, lint/types, disposable Supabase, unit/integration, build, security, fixture reset/browser tests and high-severity dependency audit; failure artifacts are uploaded. Hosted execution still needs verification on the actual repository. [Dependabot](.github/dependabot.yml) checks npm weekly/GitHub Actions monthly. Recheck audit results at release; historic moderate findings are not a current security guarantee.

- Structured account profiles and dealer assignments: **314 unit tests across 38 files**, full lint, TypeScript and production build passed. Coverage includes optional-field/India-address validation, multiple/cleared dealer assignments, role guards, pagination beyond 1000 accounts/links, profile/Auth error handling, inactive sessions/logout, status filters/toggles, and delayed-refresh regression cases. Browser checks used intercepted test saves (zero retained-data mutations) to verify dealer/salesperson field order, address reuse, multiple/inactive dealer choices, assignment editing/clearing, default Active, inactive creation, reactivation, desktop/mobile and edit-dialog layouts, and unchanged Orders filters.
- Migration 17 passed clean isolated migrations 1–17 and live PostgREST RPC checks: profile/assignment atomicity, invalid-target rollback, roles/grants, inactive RLS/order-RPC denial, reactivation and admin history access. Disposable DB/API environments were removed. Retained local original business-record fingerprints matched before/after migration and browser checks; new fields retained their defaults and assignments remained empty.

- Transport, mobile refresh and Add-dialog release: **367 unit tests across 41 files**, full lint, TypeScript and production build passed. Transport had 18 focused backend and 18 initial frontend cases; final profile/transport/address coverage includes 58 cases and product/master/order-flow coverage includes 41. Read-only/intercepted-save browser checks covered all admin pages, dealer list/new/detail/review, login and Add dialogs at **320, 375, 768 and 1280px**, with no page overflow or browser errors. Dealer filters remain 16px on phones; mobile drawer resize restores scroll/focus. Product/option/quantity/address/review behavior and original Orders filters remain intact. Final account/transport dialog tests verify initial forms hidden, open/cancel/draft discard, save/close, errors, status/reactivation and focus return.
- Migration 18 passed a clean isolated migrations 1–18 bootstrap, name/default/phone constraints, soft deletion and admin/nonadmin grants/RLS checks. Scratch environments were removed. It was applied locally without a reset; six pre-existing business tables were unchanged, no transports were invented, and final post-browser fingerprints matched. Source comparisons confirmed original Orders/export/product logic and order-entry/production behavior unchanged apart from labelled mobile table presentation.

- Repeat-add order entry: **379 unit tests across 41 files**, full lint, TypeScript and production build passed. The 29 focused product/order-flow cases cover repeated qualities/packs, retained choices, product switching, edit/save/cancel/remove, draft protection, optional quality/shade, stale-catalog recovery and the 200-item cap. Updated E2E discovery passed; mutating E2E was not run against retained data. Live dealer/salesperson checks used intercepted catalog fixtures and order submissions (zero business-data writes), verified actual shade keyboard Enter, exact submitted payloads, delivery/address/review preservation and New order reset, and passed **320, 375, 768 and 1280px** with no overflow or browser errors. Existing delivery/review/action markup and previous shared styles were compared to the pre-change files; only order-entry/added-item behavior and scoped styles changed. No schema/API migration was needed.

- Transport-order linking: **408 unit tests across 43 files**, full lint, TypeScript and production build passed. Focused checks include conditional transport validation, safe active-name choices beyond 1000 entries, RPC/error mapping, immutable stored names, spreadsheet safety, required/empty/error/stale UI states, Direct/reset clearing and preserved repeat-add/address behavior. E2E discovery passed; mutating integration/security/E2E suites were not run against retained data. Isolated clean migrations 1–19 verified mandatory active transport selection, atomic rollback, snapshot preservation after directory changes, legacy nulls, old-overload removal and authenticated/anonymous/account/status/immutability guards; scratch DB removed. Migration 19 was applied locally after hash verification, preserving all seven business-table fingerprints and leaving historical transport fields null. Dealer/salesperson/admin read-only and intercepted-submit browser checks passed at **320, 375, 768 and 1280px**, including retry and unavailable-transport recovery, exact ID-only submission, saved snapshot display and legacy orders, with no page overflow or runtime errors. Final retained-table fingerprints still matched; no transports or orders were invented by verification. The restarted local app also passed a real-API dealer dropdown/empty-directory/Direct-address smoke after refreshing its development cache.

- Product tiles/address-free ordering: **439 unit tests across 47 files**, lint, TypeScript and production build passed. Browser checks cover dealers and salespeople at 320/375/768/1280, added tiles above entry, repeat-add/edit/remove/draft protection, three real local sample transports, no address fields for either delivery mode, null-address submissions and preserved historical/profile addresses. Migration 20 passed isolated full migration/RPC/security/data-preservation checks before local application; all original business records stayed intact, with only three owner-requested test transports added.

- Route/controller/model reorganization: **439 unit tests across 47 files**, lint, TypeScript and production build passed; the postal adapter’s 11 focused cases were rerun after making dataset loading lazy. A before/after route audit confirmed all **37 HTTP handlers across 27 endpoints** preserve request logic, auth/origin policies, parameter types and method wiring. Read-only API/browser checks passed for all three roles, including access boundaries, invalid input, catalog/transport/order data, production, settings, notifications, PIN lookup, webhook rejection and workbook downloads. Frontend/shared files were unchanged. Six business-table fingerprints and migration history matched exactly; user count stayed seven, but the user-table fingerprint changed during the live session (an admin notification-read timestamp advanced). No reset, migration or data restoration was performed for this refactor.
- Environment configuration cleanup: **456 unit tests across 47 files**, lint, TypeScript, production build and the browser-bundle secret check passed. All four E2E cases were discovered without executing their database writes. A temporary setup fixture verified configurable defaults, private file permissions, existing-file preservation and remote-target refusal; browser configuration accepted a custom local port and rejected a remote URL. After restart, 23 read-only/login HTTP checks passed across all three roles. Local record counts remained users 7, orders 15, items 34, catalog 315, settings 1, dealer assignments 0 and transports 3. No business-data writes, migration, live WhatsApp send or deployment was performed.

## 13. Recent work and cleanup to preserve

Changes completed after the original design include:

1. Spreadsheet catalog and assigned quality/shade/pack options, with admin master data. The latest owner clarification makes all three lists independent product options; historical per-quality assignments are combined without dropping choices.
2. Shared configured-only dealer/salesman catalog; optional quality/shade cases and three source typo corrections.
3. Official logo/PWA assets and numeric-only Packs in dealer review.
4. India-only final-destination address for Direct/Transport, immutable snapshots, review/detail/export support and server PIN state suggestion, including the package-loading repair.
5. Removal of decorative interface phrases.
6. Cleanup of obsolete modules/styles/assets and redundant tests while preserving useful regressions and current functionality.
7. Approved login refresh and logo-matching purple/pink shared palette with existing interior geometry/status palettes retained.
8. Separate admin **Production Data** tab with exact product/quality/shade/pack-label consolidation, ordered-pack totals, distinct orders/accounts, dependent product/quality/null-quality filters, status/search/IST placed-date filters, readonly contributing orders and a separate two-sheet Excel export. Defaults to Created/Confirmed/In production; no produced/remaining tracking. Migrations 13–14 remain for snapshot choices and migration 15 adds the aggregation RPC without new tables.
9. Restored original Orders status/account/search interface and full three-sheet export; production controls belong only to the new tab. Production filter dropdowns intentionally list only products/qualities present on orders.
10. Independent product Quality/Shade/Pack size selectors with shared choices across qualities, quality changes retaining other selections, and migration 16 for existing configurations. Existing master navigation, dealer cards and saved orders remain preserved.
11. Ordered dealer/salesperson profiles using the existing India address form, many-to-many dealer assignments and reversible Active/Inactive status in forms/lists. Salesmen defaults to Active. Migration 17 preserves existing records; existing order ownership, navigation, Orders/Production Data and workbook columns remain unchanged.
12. Admin Transport directory (migration 18), initially independent of order/account linking, and owner-authorized mobile-first visual refresh of the login page and both portals. Existing business functions and exports remain unchanged; mobile order/production rows use labelled cards for readability.
13. All admin creation forms are initially hidden and opened through Add buttons in dialogs, including quality/shade/pack-size masters. Existing edit/delete/reset and business behavior remain preserved.
14. Dealer/salesman order entry supports multiple quality/shade/pack combinations through Add, with an added-item list, edit/remove and pending-entry protection. The later owner-approved reset clears the product/options after each Add or Save item; numeric pack/review/delivery/API behavior remains intact. No new migration or business-record changes.
15. Transport delivery now selects from active admin-added transports, shared across dealers/salespeople. Migration 19 stores the server-selected ID/name snapshot without backfilling older orders; review/detail/downloads show it, while Direct/address/repeat-add behavior stays intact.
16. Internal code-quality refactor: focused order-entry/review and UI modules, canonical frontend draft/error/address helpers, shared field-error formatting and structured product issues, server-only saved-order mapping and page loading, and lint-enforced layer boundaries. No new dependencies, schema migration, business behavior or visual changes. Validation: 432 unit cases across 47 files, lint, TypeScript, production build, 18 import-boundary probes, 49 identical before/after UI render comparisons and read-only/intercepted-save mobile/admin/dealer browser checks. Retained business-table and migration fingerprints were checked unchanged.

17. Dealer/salesperson added-product tiles now appear above the entry composer. New Direct and Transport orders no longer collect or review an address; migration 20 permits null while preserving supplied-address validation and historical snapshots. Three active local test transports were added through the admin API, with no other business-data changes.

18. After Add (or Save item), the product dropdown and dependent choices reset for the next entry; quantity starts at 1. This replaces the earlier retained-product behavior. Added tiles, quantities and delivery selections remain intact; no database change is needed.

19. Backend reorganization into `routes`, `controllers`, `models` and main `index.ts`; all 27 API entry files now only re-export the existing 37 handlers. Database queries/RPCs moved from feature services to models. Existing feature services retain business/authorization/provider logic. No URL, HTTP method, response shape, schema, data, UI or workflow change.
20. Deployment configuration cleanup: WhatsApp API origin/version/template/language are explicit environment values; the setup script reads `.env.example`, and local simulator/browser-test URLs use `APP_BASE_URL`. Existing local credentials, business data, UI and ordering/account behavior are preserved. No database migration or live message sending.

Cleanup intentionally removed dead alternate screens/wrappers such as old `DealersScreen`, `SalesmenScreen`, `ShadesScreen`, `MasterDataScreen`, duplicate `WhatsAppBanner`, `userClient`, `backend/exports/excelExport.ts`, `api-client/http.ts`, `frontend/lib/format.ts`, unused roles/helper code, old logo assets and stale `docs/local-verification.md`. Do not recreate them just because the historical spec mentions them. Current shared replacements are `UsersScreen`, `ProductOptionsScreen`, AppShell's banner, `backend/export/excelExport.ts`, `api-client/client.ts` and `shared/format.ts`.

Unused WhatsApp decision-helper tests were removed with the unused helper; real SQL/send/window/message coverage remains. Test consolidation reduced 202 unit cases to 190 without removing the meaningful regression paths. No dependencies were removed: package usage was checked, including React Aria's searchable select implementation.

## 14. Deployment status, known limits and next launch work

The repository currently describes a **local app not deployed to production**. No real production credentials, live WhatsApp send, real-device push verification or hosted CI success is established by this handover. Do not infer readiness from a local dry run.

Intended deployment is Supabase Mumbai (`ap-south-1`) and Vercel Mumbai (`bom1`), with `main` production branch in [vercel.json](vercel.json). Verify the actual service accounts/project settings, current provider terms and limits when deploying; old free-tier/cost assumptions are historical.

For an explicitly authorized launch, follow the detailed [README production setup](README.md#production-setup), with these safeguards:

- Private repository/service ownership, secure owner accounts and passing CI.
- Separate production Supabase project, public signup disabled, correct Auth Site URL, separate VAPID pair and host secrets.
- Apply **migrations only** to production (`supabase db push` after linking/confirming the intended project); never local `seed.sql` or reset.
- Deliberate real admin creation/catalog configuration, correct final `APP_BASE_URL`, HTTPS and access checks using real roles.
- Verify both admin logins, dealer/salesman ordering, status, exports, historical addresses and mobile presentation.
- Verify actual installation/push devices, deployed security headers and launch security checks.
- Keep WhatsApp dry run until Meta sender/recipient consent, webhook, approved template/billing if needed and real delivery are tested.
- Establish an appropriate data backup/recovery procedure with the owner. Manual Excel export does not replace Auth/DB backups.

Known implementation limits to account for in future requests: no persistent drafts/offline entry; no complete status audit history; single-query catalog list cap; no durable alert queue/retry scheduler; one WhatsApp recipient; name-string option assignments; only latest owner profile details; no app-level automatic backup. These are current facts, not authorization to add features or restructure screens.

## 15. Keeping the handover useful

After an approved change, update the affected section, review date, migration/API map, setup notes and verification evidence. Record new owner decisions explicitly and distinguish implemented behavior from planned work. Keep secrets and personal production credentials out.

When handing work to another developer, include the **whole working tree/new files** or a reviewed commit containing them, this document, the relevant environment handoff through a private channel, and the current DB migration status. A copy of the old HEAD or the historical design alone does not contain this finished app.
