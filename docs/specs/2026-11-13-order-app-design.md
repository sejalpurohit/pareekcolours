

Markdown

Preview
# Order App — Complete Design & Build Specification (v1)
Date: 13 Nov 2026 · Status: **Approved by owner (13 Nov 2026)**
---
## In plain words (read this first)
*This page is for anyone: owner, admins, a new developer. Technical words are explained in the **Glossary (§21)** at the end.*
**What it is.** A phone-friendly website that works like an app. Salesmen and dealers use it to send orders to the company. The 2 admins use it to see every order and update its progress.
**Who uses it**
- **Salesmen and dealers** (about 18 people): log in with their email address and password, create orders, and see their **own** orders and each order's status. They never see anyone else's orders.
- **Admins** (2 people): see **all** orders, change an order's status, add or remove salesmen, dealers, products, shades and pack sizes, and get alerts for new orders.
**How an order works**
1. A dealer picks a product, then one or more shades, each with a pack size and quantity (for example 10 × 4 L). They can add more products, choose “Direct delivery” or “Transport”, and add a remark.
2. They press Submit. The app gives the order an ID like **ORD-7K3F9Q** and sets the status to **Created**.
3. The admins are told straight away: a **bell** in the app, a **phone notification**, and a **WhatsApp message** to the admin's number. The WhatsApp message is free as long as the admin sends “hi” to the company number once a day.
4. The admin moves the order through **Created → Confirmed → In production → In transit → Delivered → Completed** (or **Cancelled**). The dealer sees the current status in the app.
**What it costs.** **₹0 a month.** Everything runs on free plans, including Vercel's free (Hobby) plan for hosting. WhatsApp's paid mode stays off unless the admin switches it on. One known risk: Vercel's terms say its free plan is for personal or non-commercial use, so Vercel could suspend the app. The owner accepted this risk. Moving to the paid Vercel Pro plan (about $20 a month) takes a few minutes if ever needed (§16.3).
**How it looks.** A clean “paint shop” style: deep Prussian-blue header and menu, white cards on a light grey background, one bright yellow button for the main action on each screen, and a different pigment colour for each order status. Shade colours are never shown, because on-screen colours can't match real paint.
**How it gets onto phones.** Open the link once and choose “Add to Home Screen”. It then has its own icon and opens like an app. There's no app store and no fees.
**How data is kept safe**
- Only people the admin creates can log in.
- Passwords are stored scrambled.
- Everything travelling over the internet is encrypted.
- The database itself refuses to show a dealer anyone else's orders.
- Secret keys never reach phones.
- Admins can download all data as an Excel file at any time.
**What it does not do (yet).** No prices or payments, no customer details, no editing an order after it's sent, and no messages to dealers.
**How to read the rest**
- Sections **1–8** describe what the app does, in everyday terms.
- Sections **9–19** are the technical details a developer needs to build it.
- Section **20** lists what's still open, and **21** explains the technical words.
- **Part 2** (after the glossary) is the step-by-step build plan: 30 tasks, each with the exact files, tests and commands.
---
## 0. How to use this document
This file is the **single source of truth** for building the app. A developer (or an AI coding assistant) should be able to build the complete v1 from this file alone, without asking the owner anything except the items in §20.
- Build in the order given in **§19 Build order**; the detailed, test-first tasks for every phase are in **Part 2: Build plan** at the end of this document (30 tasks).
- Where this document gives exact names (tables, columns, routes, files, env vars), use them.
- Tags show who decided what: **[Owner]** = decided by the business owner, do not change. **[Call]** = designer's default, accepted by the owner, change only with good reason. **[Builder]** = left to the builder's judgement.
- Do **not** add features listed in §4 Non-goals.
---
## 1. Summary
A small company (paint-type products: each product comes in many **shades** and **pack sizes**) needs an order app:
- **Salesmen and dealers** log in, create orders (products → shades → pack size + quantity), and see their own orders and each order's current status.
- **2 admins** see all orders, filter them, change their status, manage salesmen/dealers/products/shades/pack sizes, and are alerted about every new order (in-app notifications, phone push notifications, and WhatsApp to one admin number).
- Max ~20 users, all in **India**. Installable on phones from a link (no app store). Runs on free services. First basic version, used **live** by real users.
**Stack [Call, owner agreed]:** one **Next.js (App Router, TypeScript)** project (frontend + backend in separate folders) · **Supabase** (Postgres + Auth, Mumbai region) · **Web Push** · **Meta WhatsApp Cloud API** · plain **CSS theme** (no Tailwind) · installable **PWA** · code on **GitHub** · production host: **Vercel Hobby (free)**, server code in the **Mumbai (`bom1`)** region (§16.3).
---
## 2. Intent and success
Today there is no system; orders are collected informally. The owner wants a simple, reliable, low-cost app that dealers/salesmen actually use on their phones and that tells the admins immediately when an order arrives. **[Owner]**
Success looks like:
- A dealer places a multi-product, multi-shade order on a phone in a couple of minutes.
- An admin knows about a new order within seconds.
- A dealer can always see the current status of each of their orders.
- Running cost **₹0 per month**: every service on a free plan. **[Owner]**
- Nobody can see another person's orders, and outsiders cannot get in or steal data.
---
## 3. Users and roles
| Role | Count | Can do |
|---|---|---|
| **Admin** | 2 | Everything in §7.3. Both admins have identical rights. Created and managed **only with a command-line tool** (`npm run admin`, §13.5) run by the developer/owner, never through the app's screens, so nobody can make themselves an admin from the app. **[Call]** |
| **Dealer** | some | Create orders; view **own** orders only. |
| **Salesman** | some | Exactly the same as dealer. The type is only a label for display and filtering. |
- Dealers and salesmen are **not related** to each other. An order records only the person who placed it; each person sees only orders they placed. **[Owner]**
- Login = **email address + password**. **[Owner]** No public sign-up; admin creates every dealer/salesman account. **[Owner]**
- The admin sets each user's password. **No forced password change and no login lockout. [Owner]** Users may change their own password from the menu.
- Only **full name** and **email** are required. Every salesman and dealer also has one **optional free-text field “Details”** for anything useful, such as firm/shop name or phone number (e.g. “Sharma Traders, 98765 43210”). No format checks. **[Owner]**
- “Delete” a dealer/salesman sets a **`deleted_at` date** on their account. **[Owner]** A user with a `deleted_at` date is **inactive and deleted**: login blocked immediately (also on already-logged-in phones), removed from the Salesmen/Dealers lists, not restorable in v1. Their past orders and name remain.
---
## 4. Scope
### Goals (v1)
1. Login with email + password (no forced password change, no lockout **[Owner]**).
2. Dealer/salesman: New order, All orders (own), Order details.
3. Admin: Orders dashboard (status counts + list + filters), Order details + change status, Notifications tab, Salesmen tab, Dealers tab, Products tab (incl. pack sizes), Shades tab, Settings.
4. New-order alerts to admins: in-app notifications, web push, WhatsApp (one number).
5. Installable on phones and desktops (“Add to Home Screen”), no app stores. **[Owner]**
6. **Excel export** of all data (orders, salesmen & dealers, products/shades/pack sizes) at any time. **No automatic backups [Owner]**.
### Non-goals (do not build in v1)
- Prices, money totals, invoices, payments, stock. **[Owner]**
- Customer details on orders (no customer name/phone/address). **[Owner]**
- Editing an order's items after submit (by anyone). Admin can set **Cancelled**; dealer places a new order. **[Call]**
- Notifications to dealers/salesmen (they see status in the app). **[Owner]**
- Per-product shade or pack-size lists (every shade and size shows for every product). **[Owner]**
- Editing the status list from the app (fixed in code). Full status-change history (only current status + last change). **[Owner chose the simpler DB]**
- Bulk-upload screen for the catalogue (initial list loaded once by script). **[Call]**
- Reports/analytics beyond status counts; multiple languages (English only **[Call]**); dark mode; offline ordering; native store apps.
- 2-step login for admins — planned for later (see §20). **[Call, owner to confirm]**
### Anti-goals (a failure even if “it works”)
- A dealer/salesman can see or change another person's orders.
- An outsider gets in or copies data.
- An order is lost or rejected because a notification failed.
- A paid service starts charging without the admin explicitly switching it on.
- Unofficial WhatsApp automation (number-ban risk). **[Owner agreed]**
---
## 5. Constraints and external facts
- ~20 users, India. **[Owner]** → Supabase region **Mumbai (`ap-south-1`)**; all times shown in **IST (`Asia/Kolkata`)**; “this month” counted in IST; phone numbers default **+91**.
- **All services free. [Owner]** Hosting is **Vercel Hobby (free)** **[Owner]**. The only optional cost: WhatsApp “Always (paid)” mode, which the admin may switch on later. **[Owner]**
- Frontend and backend code kept in **separate folders**; data stored in the DB and served through an **API**. **[Owner]**
- Production host: **Vercel Hobby (free)** **[Owner, risk accepted]**. Vercel's Terms §4 limit Hobby to “personal or non-commercial use”; this app is for business, so Vercel could suspend it. The owner accepted this risk. Mitigation: the app has no Vercel-specific code, and moving to Vercel Pro (same project, ~$20/month) or Google Cloud Run (§16.3) needs no code changes beyond what §16.3 lists.
- Traffic: low (tens of orders/day, a few thousand requests/day).
### Meta WhatsApp Cloud API (pricing effective 1 Oct 2026, read 13 Nov 2026)
- Per-message pricing. A **24-hour customer service window** opens/refreshes whenever the user (here: the admin) messages or calls the business number.
- Inside the window the business may send **free-form (non-template) “service” messages**; the **first 1,000 service messages per month per business number are free**.
- Outside the window only **template** messages can be sent; utility templates are **charged** (also inside the window since 1 Oct 2026).
- Without a payment method, Meta still delivers service messages within the free tier.
- The sending number must **not** be registered on the WhatsApp app (delete it there first) and must receive one SMS/voice code for verification. “Coexistence” (keeping the WhatsApp Business app on the same number) is only offered via Solution Partners — not used.
- Templates need Meta approval (review up to ~24 h). Recipients must have opted in (record the admin's opt-in).
### Supabase free plan (checked 13 Nov 2026)
- Terms §2(a) allow use for the customer's “internal business purposes”, with no non-commercial limit and no free-plan carve-out. → Business use OK.
- Mumbai (`ap-south-1`) region available.
- Free projects pause after about a week of low database activity (a warning email comes first; a few requests a day prevents it; paused projects can be restored).
- Limits: 2 active projects, 500 MB database, 5 GB egress per month. Plenty for this app.
- No downloadable backups on Free. **The owner chose no backups [Owner]**; the admin's Excel export (§14.2 #24) is the way to keep a copy of the data.
---
## 6. Key decisions and approaches considered
### 6.1 Platform
| Option | Verdict |
|---|---|
| **Next.js (TS) one project + Supabase** | **Chosen** — one deploy, one URL, free; backend = Node.js route handlers; separation enforced by folders + `server-only` + lint rule |
| React + separate Express backend | Rejected — two deploys/URLs, free backends sleep 30–60 s |
| Firebase | Rejected — relational data fits Postgres better |
| Native app | Rejected — app-store fees; owner wants Add to Home Screen |
### 6.2 Admin new-order alerts
Chosen **[Owner]**: in-app notifications + web push (always) + **WhatsApp via Meta Cloud API from the company number**, default mode **Free only** (send only while the 24-h window is open; admin sends “hi” once a day), switchable to **Always (paid)** or **Off**. Rejected: Telegram, SMS via spare Android (owner prefers WhatsApp), unofficial WhatsApp automation (ban risk).
### 6.3 Database
14-table draft simplified to **5 tables [Owner]**; order items kept in their **own table** rather than a list inside the order **[Owner]** (database can check each line; easy reports later).
### 6.4 Styling
**One shared theme [Owner]**: `theme.css` (tokens) + `components.css` (all classes) + shared React components; no CSS anywhere else. Tailwind rejected (puts styling in every file).
**Look: “paint pigment” theme [Owner, approved from mockup 13 Nov 2026]**: Prussian-blue ink, primer-white background, cadmium-yellow for the single main action per screen, pigment colours per status; *Bricolage Grotesque* (headings, order IDs, numbers) + *Figtree* (everything else). **No shade colours or colour swatches anywhere [Owner]** (on-screen colours could mismatch real paint). A first plain blue/white mockup was rejected as “very basic”.
---
## 7. Features and screens
### 7.1 Common to everyone
**Login** (`/login`)
- Fields: Email, Password. Button: Log in. Error (generic): “Wrong email or password.”
- Deleted account: “This account has been deleted. Contact the admin.”
- On success: admin → `/admin/orders`, dealer/salesman → `/orders`.
**Change password** (`/change-password`, optional, opened from the menu)
- Fields: current password, new password, confirm new password. Rules: ≥ 8 chars, not equal to current.
- After success → home for the role.
**Logout**: in the menu (top bar).
**Add to Home Screen (PWA) [Owner]**
- `manifest.webmanifest`: name “<App name>” (owner provides), short name, icons 192/512 + maskable, `theme_color`, `background_color`, `display: "standalone"`, `start_url: "/"`.
- Android/desktop Chrome/Edge: our **“Install app”** button (uses the browser's `beforeinstallprompt`) shown after login, hidden once installed.
- iPhone/iPad: one-time dismissible banner “Tap Share ⬆ → Add to Home Screen” (Safari only, when not already standalone).
- Service worker `public/sw.js`: handles push notifications; shows `offline.html` (“You're offline — connect to the internet to use the app”) when navigation fails. No offline ordering.
- Installed app opens full-screen with its own icon; every deploy updates it automatically.
**Display formats**
- Dates: `13 Nov 2026, 10:15 am` (IST). Lists show `13 Nov`.
- Quantity: `10 × 4 L` (number of packs × pack size). No litre totals. **[Owner]**
- Status labels and colours (fixed list, §13.1):
| Code | Label | Pigment | Strong (dots, bar) | Pill background | Pill text |
|---|---|---|---|---|---|
| `created` | Created | Payne's grey | `#7C8594` | `#ECEEF1` | `#3E4652` |
| `confirmed` | Confirmed | Cobalt | `#2F5DA8` | `#E3EBF7` | `#23467F` |
| `in_production` | In production | Ochre | `#C98A12` | `#FBEFD6` | `#7A520A` |
| `in_transit` | In transit | Ultramarine violet | `#5B4BB7` | `#ECE9F8` | `#43358F` |
| `delivered` | Delivered | Viridian | `#1F7A63` | `#DDF0EA` | `#155846` |
| `completed` | Completed | Sap green | `#4E8A2E` | `#E5F0DC` | `#355F1F` |
| `cancelled` | Cancelled | Vermilion | `#C2412D` | `#F8E3DF` | `#8E2B1D` |
Tokens: `--status-<key>`, `--status-<key>-bg`, `--status-<key>-text` with key = `created`, `confirmed`, `production`, `transit`, `delivered`, `completed`, `cancelled` (§11.1).
- Delivery labels: `direct_delivery` → “Direct delivery”, `transport` → “Transport”.
- Order ID format: `ORD-` + 6 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O, 1/I/L), e.g. `ORD-7K3F9Q`. Generated by the database; never typed or changed. **[Owner]**
### 7.2 Dealer / salesman screens
Navigation: phone → a large yellow **New order** button fixed at the bottom of the All orders screen + a menu (Change password, Install app, Log out) in the header. Desktop → top bar with All orders, New order and the same menu.
**A. All orders** (`/orders`, home)
```
┌──────────────────────────────────────┐  Prussian-blue header
│ Namaste,                         (RP) │  greeting + initials
│ Ramesh Patel                          │  full name (display font)
│ Sharma Traders, 98765 43210           │  the user's Details text (if any)
│ ┌───────────────┐ ┌───────────────┐   │
│ │ 12            │ │ 3             │   │  quick numbers
│ │ orders this   │ │ on the way    │   │
│ │ month         │ │               │   │
│ └───────────────┘ └───────────────┘   │
├──────────────────────────────────────┤
│ [ Search your orders ]  [ All ▾ ]     │
│ ┌──────────────────────────────────┐ │
│ │ ORD-7K3F9Q                13 Nov │ │  order card
│ │ Interior Emulsion and 1 more     │ │  first product + count of others
│ │ ●━●━●━◉─○─○                      │ │  status step track
│ │ In transit                       │ │  label in the status colour
│ └──────────────────────────────────┘ │
│ [        + New order (yellow)      ] │  fixed bottom button
└──────────────────────────────────────┘
```
- Own orders only, newest first, 20 per page with “Load more”. **[Call]**
- Header: “Namaste,” + full name + the user's optional Details text; two quick numbers from `GET /api/orders/summary` (API #10): **orders this month** (IST) and **on the way** (count of `in_transit`).
- Search box (order ID) + Status filter (All + 7 statuses).
- Order card: **Order ID** (display font), date, product summary (“Interior Emulsion and 1 more”, i.e. first product name + number of other distinct products), **status step track** (6 dots for Created → Completed: done steps filled ink, current step in its status colour with a soft ring, later steps grey) and the status label in the status text colour. **Cancelled** orders show no track, only a red “Cancelled” pill.
- Phone: cards. Desktop: the same cards in a 2-column grid.
- Refreshes when the screen regains focus and on pull-to-refresh.
- Empty state: “No orders yet. Place your first order.” + the yellow New order button.
**B. Order details** (`/orders/[orderId]`, read-only)
```
← All orders
ORD-7K3F9Q                                 [ In transit ]
Placed 13 Nov 2026, 10:15 am
Delivery: Transport
Remark: Deliver before Friday
Status last updated 15 Nov, 4:45 pm by Priya (Admin)
Interior Emulsion
  Shade          Pack size   Qty
  Ivory White    4 L         10 × 4 L
  Sky Blue       1 L         24 × 1 L
Exterior Primer
  White          20 L        5 × 20 L
```
- Items grouped by product name in the order they were entered.
- **⬇ Download (Excel)** button: downloads this order as `ORD-7K3F9Q.xlsx` (API #27). Available to the dealer/salesman who placed it and to admins. **[Owner]**
- Another person's order ID → “Order not found”.
**C. New order** (`/orders/new`)
```
┌──────────────────────────────────────┐
│ ← New order                          │
│ ▬▬▬▬▬▬▬▬▬▬▬▬ ▭▭▭▭▭▭▭▭▭▭▭▭             │  2-step progress bar
│ Step 1 of 2: add products            │
│ ┌──────────────────────────────────┐ │
│ │ [tin] Product                    │ │  product card (tin icon)
│ │       Interior Emulsion       ▾  │ │
│ │ ────────────────────────────────  │ │
│ │ Shade  [ Ivory White  (search) ] ✕│ │  searchable shade picker
│ │ Pack size  (1 L)(■4 L)(10 L)(20 L)│ │  tap buttons, selected = ink
│ │ Packs            [ − ][ 10 ][ + ] │ │  stepper, number also typeable
│ │ ────────────────────────────────  │ │
│ │ Shade  Sky Blue        1 L × 24  │ │  collapsed line (tap to edit)
│ │ + Add a shade                    │ │
│ └──────────────────────────────────┘ │
│ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┐ │
│   + Add another product              │  dashed button
│ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┘ │
│ Delivery  (Direct delivery)(Transport)│  tap buttons, required
│ Remark    [ optional instructions ]  │
├──────────────────────────────────────┤
│ 1 product              [ Review ]    │  fixed summary bar; Review = yellow
│ 2 shades, 34 packs                   │
└──────────────────────────────────────┘
Step 2 of 2: review → everything grouped by product → [ Edit ] [ Submit order (yellow) ]
Success → “Order ORD-7K3F9Q placed” → [ View order ] [ New order ]
```
- Dropdown data from `GET /api/catalog` (non-deleted items only): Product (dropdown), Shade (searchable picker, ~100 items, **text only, no colours [Owner]**), Pack size (~10, shown as tap buttons that wrap onto more lines).
- The line being edited is expanded; other lines collapse to one row (“Sky Blue   1 L × 24”) and expand when tapped.
- The bottom summary bar always shows the running totals: number of products, shades (lines) and packs (sum of quantities).
- Starts with 1 product block containing 1 shade line. “Add another shade” adds a line inside that product; “Add another product” adds a product block. Delete icons remove a line/block (cannot delete the last one).
- Validation (same rules on phone and server, `shared/schemas/order.ts`): ≥ 1 product; each product ≥ 1 shade line; every line has shade, pack size and a whole-number quantity 1–100000; total lines ≤ 200; delivery required; remark ≤ 1000 chars. Errors shown under each field.
- The same product may be added twice; screens group by product name. **[Call]**
- If an item was deleted by the admin while the form was open, submit fails with “‘<name>’ is no longer available — please choose again.”
- Double-submit protection: Submit button disabled while sending.
### 7.3 Admin screens
Navigation **[Owner]**: **Orders** (home) · **Notifications** 🔔 (unread count) · **Salesmen** · **Dealers** · **Products** · **Shades** · **Settings**. Desktop → left sidebar. Phone → top bar with menu button opening the same list. Top bar also: Change password, Install app, Log out.
A banner on every admin screen when WhatsApp alerts are paused or failing (§8.3).
**A. Orders — dashboard / home** (`/admin/orders`) — **minimum details [Owner]**
```
Orders                                                       [ ⬇ Excel ]
┌───────────────────────────────────────────────────────────────────┐
│ 4 new orders waiting to be confirmed                [ Review now ] │  yellow band (only if Created > 0)
└───────────────────────────────────────────────────────────────────┘
████▌██▌█████▌███▌█▌████████████████████████▌█   status pipeline bar (width ∝ count, pigment colours)
Created 4  Confirmed 2  In production 5  In transit 3  Delivered 1  Completed 20  Cancelled 1   (tap = filter)
[ Search order ID or name ]  [ Salesman / dealer: All ▾ ]  [ Status: All ▾ ]
 Order        Placed by          Date     Status
 ORD-7K3F9Q   (RP) Ramesh Patel  13 Nov   (Created)
```
- **Pipeline bar + counts** (`GET /api/orders/summary`) replace the earlier count tiles: one segment per status sized by its count, labels with counts below; tapping a label sets the Status filter; “All 36” shown at the start of the labels.
- **Yellow band** “N new orders waiting to be confirmed” appears only when the Created count > 0; **Review now** sets the Status filter to Created. This is the only yellow button on this screen.
- List shows **no shades column [Owner]**.
- Filters: one person (dropdown of all salesmen + dealers, grouped; deleted users included and marked “deleted” so their old orders can still be found), status; search by order ID or placed-by name. Filters kept in the URL (`?status=&placedBy=&search=`).
- List columns: **Order ID** (display font), **placed by** (initials circle + name), **date**, **status pill**; 20 per page + “Load more”. Tap → details.
- Phone: pipeline labels wrap onto 2–3 lines; list as cards.
**B. Order details** (`/admin/orders/[orderId]`)
- Everything in 7.2-B, plus placed-by name + type (Dealer/Salesman) + their Details text, WhatsApp alert status (sent / waiting / failed + error).
- **Change status**: dropdown of all 7 statuses (any status may be chosen, including going back **[Call]**) + **Save**. On save: status, `status_changed_at`, `status_changed_by` updated; toast “Status updated”.
**C. Notifications** (`/admin/notifications`) **[Owner]**
```
Notifications                                       [ Mark all as read ]
 ● 🆕 New order ORD-7K3F9Q from Ramesh Patel (Dealer)        2 min ago
 ● 🔄 ORD-M4X8TB changed to In transit by Priya (Admin)       3 h ago
   🆕 New order ORD-Q8W2HZ from Anita Shah (Salesman)          Yesterday
```
- Two kinds: **new order** (every order) and **status changed** (each order's latest change, made by the *other* admin — an admin never sees their own changes). Last 30 days, max 100 items, newest first.
- The 🔔 bell is **for admins only** and shows a count **only when something new happens: a new order or a status change. [Owner]** Nothing else makes it ring. **Unread** = newer than this admin's `notifications_seen_at`; opening the tab or “Mark all as read” clears the count. (While the app is open it checks for new items every 60 seconds in the background **[Call]**; the count changes only when there is a new order or status change.)
- Tap an item → opens that order.
**D. Salesmen** (`/admin/salesmen`) **[Owner]**
```
┌─ Add salesman ─────────────────────────────────────────┐
│ Full name [        ]  Email [        ]                  │
│ Details (optional) [ firm / phone… ]  Password [      ] │
│                                        [ Add salesman ] │
└────────────────────────────────────────────────────────┘
All salesmen (6)                           [ Search… ]
 Name         Email               Details                  Orders
 Anita Shah   anita@example.com   Shah Paints, 97xxx…      24      [Edit] [Reset password] [Delete]
```
- Add: full name (1–100), email (valid address, unique, stored in lower case; used only to log in, the app sends no emails), details (optional free text, up to 200 characters, e.g. firm/shop name or phone number) **[Owner]**, password (≥ 8).
- List: name, email, details, order count (tap → Orders filtered to this person). Deleted users are not listed.
- Edit: name, email, details. Reset password: admin types a new password and tells the user. Delete → confirm dialog “Delete Anita Shah? They will not be able to log in. Their orders stay.” → sets `deleted_at` (inactive and deleted; removed from the list; not restorable in v1) **[Owner]**.
**E. Dealers** (`/admin/dealers`) — exactly the same as Salesmen (same fields, including the optional Details text).
**F. Products** (`/admin/products`) **[Owner]**
```
┌─ Add product ──────────────────────────────┐
│ Product name [                    ] [ Add ] │
└─────────────────────────────────────────────┘
All products (50)                     [ Search… ]
 Interior Emulsion   [🗑]
Pack sizes:  1 L ✕  4 L ✕  10 L ✕  20 L ✕   [ + Add size ]
```
- Names 1–100 chars, unique among non-deleted items of the same type (case-insensitive). Re-adding a deleted name creates a new item. **[Call]**
- Delete → confirm → sets `deleted_at` (same rule as users **[Call]**): disappears from dealers' dropdowns; old orders unaffected (they store names as text).
- **Pack sizes** (shared by all products **[Owner]**) managed in a section on this tab; shown in the order added.
**G. Shades** (`/admin/shades`) **[Owner]** — add form + searchable list with delete; same rules as products. Shared by all products. If shades have codes, the code is part of the name (e.g. “8123 Ivory”) so search finds both.
**H. Settings** (`/admin/settings`)
- **WhatsApp alerts**: mode (Off / Free only (default) / Always (paid) — “Always” shows a warning that Meta charges per message and needs the approved template + a payment method); admin WhatsApp number (+91); “Admin agreed to receive WhatsApp alerts” tick (sets `admin_opted_in_at`).
- **WhatsApp health**: last “hi” received, window open until, alerts waiting, free messages used this month (of 1,000), last failure + error.
- **Phone notifications**: “Enable on this phone” / “Disable on this phone” (web push for the current device).
- **Export data (Excel)**: one file with three sheets: Orders (one row per item), Salesmen & Dealers, Products/Shades/Pack sizes. Optional date range for orders.
---
## 8. Notifications
### 8.1 What triggers what
| Event | In-app (admins) | Web push (admin devices) | WhatsApp (one admin number) |
|---|---|---|---|
| New order | ✅ both admins | ✅ all subscribed admin devices | ✅ per mode (§8.3) |
| Status changed | ✅ the other admin | ❌ | ❌ |
### 8.2 Web push
- Library `web-push` with VAPID keys. Subscriptions stored in `users.push_devices` (JSON array of `{endpoint, keys:{p256dh, auth}, addedAt}`) of admins.
- Payload: `{"title":"New order ORD-7K3F9Q","body":"From Ramesh Patel (Dealer) · 2 products","url":"/admin/orders/ORD-7K3F9Q"}`. `sw.js` shows it; tap opens `url`.
- On HTTP 404/410 from the push service, remove that subscription.
- iPhone: works only when the app is installed to the Home Screen (iOS 16.4+).
### 8.3 WhatsApp
- **Sender**: the company number **[Owner]** (unused by anyone; WhatsApp app deleted from it), registered with Meta Cloud API. **Receiver**: `settings.admin_whatsapp_number`.
- `window_open` = `now − settings.last_admin_hi_at < 23 h 50 m` (10-min safety margin **[Call]**).
- On new order (after the order is saved and the dealer has been answered):
  1. mode `off` → `whatsapp_status = not_sent`.
  2. admin not opted in or number missing → `not_sent`.
  3. `window_open` and free messages this month < 1000 → send **free-form text** → `sent` (count +1).
  4. not open (or free limit reached) and mode `free_only` → `waiting` (queued); admin banner “WhatsApp paused — send ‘hi’ to the company number”.
  5. not open and mode `always` → send template `new_order_alert` (paid) → `sent`.
  6. Meta error → `failed` + `whatsapp_error`; banner “WhatsApp alerts are failing — see Settings”.
- Free-form text:
  ```
  🆕 New order ORD-7K3F9Q
  From: Ramesh Patel (Dealer)
  2 products · 5 items
  View: https://<app-url>/admin/orders/ORD-7K3F9Q
  ```
- Template `new_order_alert` (category UTILITY, language `en`): “New order {{1}} from {{2}}. View: {{3}}”. Created in Meta only if “Always” mode is ever used.
- **Webhook** `POST /api/whatsapp/webhook`:
  - Verify header `X-Hub-Signature-256` = `sha256=` + HMAC-SHA256(raw body, `META_APP_SECRET`) with a constant-time compare; else 401.
  - Inbound message **from the admin number** → `last_admin_hi_at = now`; then send all `waiting` orders (one message if 1; if several, one combined message “You have 3 new orders: ORD-…, ORD-…, ORD-…. View: https://<app-url>/admin/orders?status=created”) and mark them `sent`. Messages from other numbers are ignored.
  - Status callbacks (`delivered`/`failed`) → update the matching order's `whatsapp_status`/`whatsapp_error`, matched by `orders.whatsapp_message_id` (saved when the message was sent).
  - Always reply 200 quickly after verification.
- `GET /api/whatsapp/webhook`: if `hub.mode=subscribe` and `hub.verify_token = WHATSAPP_VERIFY_TOKEN` → reply `hub.challenge` (200), else 403.
- Graph API: `POST https://graph.facebook.com/<current version>/<WHATSAPP_PHONE_NUMBER_ID>/messages` with bearer `WHATSAPP_TOKEN`. **[Builder: current API version]**
- Free counter: `settings.free_messages_month` (`YYYY-MM`, IST) and `free_messages_count`; reset when the month changes.
- Admin habit for Free only mode: send “hi” (or reply to any alert) once a day, e.g. every morning.
- **Local development**: `WHATSAPP_DRY_RUN=true` → messages are logged to the console instead of sent; `npm run simulate:hi` posts a correctly signed fake “hi” to the local webhook.
### 8.4 Reliability rule
**Creating an order must never fail or wait because push or WhatsApp failed.** Order of work: save the order (one transaction) → respond 201 → then, in Next.js `after()` (supported on Vercel), send push + WhatsApp with `Promise.allSettled` and a **5-second time limit each** → record any failure on the order. **[Call]** (If the app is ever moved to a host that throttles work after the response, e.g. Google Cloud Run's default mode, send the notifications before responding instead.)
---
## 9. Architecture
```
Dealer / salesman phone ─┐                          ┌─► Supabase (Postgres + Auth, Mumbai)
                         ├─HTTPS─► Next.js app ─────┼─► Meta WhatsApp Cloud API ─► admin WhatsApp
Admin phone / desktop  ──┘        (screens + /api)  └─► Web Push services ─► admin phones
                                        ▲
                     Meta webhook ──────┘  (admin's “hi”, delivery statuses)
```
Rules:
1. **Phones never talk to Supabase directly.** Every read/write goes `frontend → /api/* → backend → Supabase`. No Supabase key is sent to browsers. **[Call]**
2. `src/app/` holds **routes only**: page files render a screen from `frontend/screens`; route files call one function in `backend/`. No business logic in `app/`.
3. `src/frontend/` never imports `src/backend/`: every backend file starts with `import "server-only"` (build fails if imported by client code) and ESLint `no-restricted-imports` blocks `@backend/*` inside `src/frontend/**`.
4. `src/shared/` holds only types, constants and zod schemas (no secrets, no server code).
5. Only `NEXT_PUBLIC_*` env vars reach the browser; the only one is `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
6. Screens use client components (`"use client"`) that call typed functions in `frontend/api-client/`. No server actions; no direct DB reads in pages. **[Call]**
Request example (create order):
```
NewOrderScreen → api-client/orders.createOrder() → POST /api/orders
  → app/api/orders/route.ts → backend/http/handler (auth, origin, errors)
  → backend/orders/orders.service.createOrder(user, input)
     → validate (shared/schemas/order) → userClient.rpc('create_order', …)  [one transaction]
  ← 201 { orderId }
  → after(): notifications/notifyNewOrder(orderId)  (push + WhatsApp, 5 s limit each, errors recorded — §8.4)
```
---
## 10. Folder structure
```
order-app/
├── .github/
│   ├── workflows/
│   │   └── ci.yml                         lint, typecheck, unit + security tests (local Supabase)
│   └── dependabot.yml                     library security updates
├── data/
│   └── catalog.example.csv                format of the owner's product/shade/size list
├── docs/specs/2026-11-13-order-app-design.md   this document
├── public/
│   ├── manifest.webmanifest
│   ├── icons/  icon-192.png  icon-512.png  maskable-512.png  apple-touch-icon.png
│   ├── sw.js                              push + offline fallback
│   └── offline.html
├── scripts/
│   ├── seed-production.ts                 creates 2 admins + settings + loads data/catalog.csv
│   ├── admin.ts                           admin accounts: add / reset-password / delete (local or production)
│   └── simulate-whatsapp-hi.ts            LOCAL ONLY: signed fake "hi" to localhost webhook
├── supabase/
│   ├── config.toml                        local Supabase config (signups disabled)
│   ├── migrations/
│   │   ├── 20261113000001_types_and_tables.sql
│   │   ├── 20261113000002_security_rules.sql
│   │   └── 20261113000003_functions.sql
│   └── seed.sql                           LOCAL test data only (never run on production)
├── src/
│   ├── app/                               ROUTES ONLY
│   │   ├── layout.tsx                     imports theme.css + components.css, loads Bricolage Grotesque + Figtree
│   │   │                                  via next/font/google (sets --font-display/--font-body), PWA meta tags
│   │   ├── page.tsx                       redirects by role
│   │   ├── login/page.tsx
│   │   ├── change-password/page.tsx
│   │   ├── (dealer)/
│   │   │   ├── layout.tsx                 DealerShell + guard (dealer/salesman only)
│   │   │   └── orders/
│   │   │       ├── page.tsx               → MyOrdersScreen
│   │   │       ├── new/page.tsx           → NewOrderScreen
│   │   │       └── [orderId]/page.tsx     → OrderDetailScreen
│   │   ├── admin/
│   │   │   ├── layout.tsx                 AdminShell + guard (admin only)
│   │   │   ├── orders/page.tsx            → AdminOrdersScreen
│   │   │   ├── orders/[orderId]/page.tsx  → AdminOrderDetailScreen
│   │   │   ├── notifications/page.tsx
│   │   │   ├── salesmen/page.tsx
│   │   │   ├── dealers/page.tsx
│   │   │   ├── products/page.tsx
│   │   │   ├── shades/page.tsx
│   │   │   └── settings/page.tsx
│   │   └── api/                           27 endpoints (§14) — each file only calls backend/
│   │       ├── auth/login/route.ts  auth/logout/route.ts  auth/change-password/route.ts
│   │       ├── me/route.ts
│   │       ├── catalog/route.ts  catalog/[id]/route.ts
│   │       ├── orders/route.ts  orders/summary/route.ts
│   │       ├── orders/[orderId]/route.ts  orders/[orderId]/status/route.ts  orders/[orderId]/export/route.ts
│   │       ├── users/route.ts  users/[id]/route.ts  users/[id]/reset-password/route.ts
│   │       ├── notifications/route.ts  notifications/seen/route.ts
│   │       ├── settings/route.ts
│   │       ├── push/subscribe/route.ts
│   │       ├── export/route.ts
│   │       └── whatsapp/webhook/route.ts
│   │
│   ├── frontend/                          ALL SCREEN CODE (runs in the browser)
│   │   ├── styles/
│   │   │   ├── theme.css                  design tokens only (§11.1)
│   │   │   └── components.css             every class the app uses (§11.2)
│   │   ├── components/
│   │   │   ├── ui/                        Button  Field  Input  Select  SearchSelect  TextArea  Card  Page
│   │   │   │                              PageHeader  Tabs  DataList  StatusPill  StatusTrack  PipelineBar  Stat
│   │   │   │                              Avatar  ChoiceChips  QuantityStepper  SummaryBar  Band  EmptyState
│   │   │   │                              Toast  ConfirmDialog  Banner  Spinner
│   │   │   ├── layout/                    AdminShell  DealerShell  TopBar  SideNav  BottomNav  MenuDrawer
│   │   │   ├── orders/                    OrderList  OrderFilters  OrderItemsTable  StatusChanger
│   │   │   │   └── order-form/            OrderForm  ProductBlock  ShadeLine  ReviewStep
│   │   │   └── admin/                     UserForm  UserList  CatalogForm  CatalogList
│   │   │                                  NotificationList  WhatsAppSettings  PushToggle
│   │   ├── screens/
│   │   │   ├── auth/                      LoginScreen  ChangePasswordScreen
│   │   │   ├── dealer/                    MyOrdersScreen  NewOrderScreen  OrderDetailScreen
│   │   │   └── admin/                     AdminOrdersScreen  AdminOrderDetailScreen  NotificationsScreen
│   │   │                                  SalesmenScreen  DealersScreen  ProductsScreen  ShadesScreen  SettingsScreen
│   │   ├── api-client/                    http.ts (fetch wrapper, error type)  auth.ts  orders.ts
│   │   │                                  users.ts  catalog.ts  notifications.ts  settings.ts  push.ts
│   │   ├── hooks/                         useMe  useOrders  useOrderSummary  useCatalog  useNotifications
│   │   ├── pwa/                           registerServiceWorker  InstallButton  IosInstallBanner  enablePush
│   │   └── lib/format.ts                  IST dates, "10 × 4 L", status/delivery labels
│   │
│   ├── backend/                           ALL SERVER CODE (every file: import "server-only")
│   │   ├── config/env.ts                  reads + validates env vars at startup (zod); fails loudly
│   │   ├── db/
│   │   │   ├── userClient.ts              Supabase client acting as the logged-in user (RLS applies)
│   │   │   └── adminClient.ts             Supabase client with secret key (limited uses, §15)
│   │   ├── http/
│   │   │   ├── handler.ts                 withApi({ auth: 'none'|'user'|'admin' }, fn): session, not deleted
│   │   │   │                              check, Origin check on writes, zod errors → 400, AppError → JSON
│   │   │   └── errors.ts                  AppError(code, status, message, fields?)
│   │   ├── auth/                          session.ts (getCurrentUser/requireUser/requireAdmin)
│   │   │                                  login.ts  password.ts
│   │   ├── orders/                        orders.service.ts  orders.repo.ts
│   │   ├── users/                         users.service.ts  users.repo.ts
│   │   ├── catalog/                       catalog.service.ts  catalog.repo.ts
│   │   ├── notifications/
│   │   │   ├── inbox.service.ts           builds the admin notification list
│   │   │   ├── notifyNewOrder.ts          push + WhatsApp decision (§8)
│   │   │   ├── push.ts
│   │   │   └── whatsapp/                  client.ts  sender.ts  window.ts  webhook.ts  signature.ts
│   │   ├── settings/settings.service.ts
│   │   └── export/excelExport.ts           builds the 3-sheet data export and the single-order file
│   │
│   ├── shared/                            USED BY BOTH (no secrets)
│   │   ├── order-status.ts                codes, labels, order, colour token names
│   │   ├── delivery-type.ts  roles.ts
│   │   ├── api-types.ts                   request/response types for §14
│   │   └── schemas/                       auth.ts  order.ts  user.ts  catalog.ts  settings.ts (zod)
│   └── proxy.ts                           refreshes Supabase session cookies; sends logged-out users
│                                          to /login (file is middleware.ts on Next.js ≤ 15)
├── tests/
│   ├── setup/                             helpers: local Supabase, log in as seeded users
│   ├── backend/                           orders.test.ts  whatsapp-window.test.ts  login.test.ts
│   │                                      notifications.test.ts  catalog.test.ts
│   └── security/                          dealer-isolation  admin-only  spoofing  deleted-user
│                                          webhook-signature  no-keys-in-browser-bundle
├── .env.example                           variable names only (§16.4)
├── .gitignore                             includes .env*.local
├── eslint.config.mjs                      blocks @backend imports from src/frontend
├── next.config.ts                         security headers (§15)
├── package.json                           scripts (§16.1)
├── tsconfig.json                          path aliases @frontend/*, @backend/*, @shared/*
└── README.md                              local setup, production setup, admin tool
```
---
## 11. Frontend design
### 11.1 `theme.css` — tokens only **[Owner: one common theme; “paint pigment” look approved]**
```css
:root {
  /* pigments */
  --color-ink: #13315C;            /* Prussian blue: header, sidebar, selected chips, links */
  --color-ink-2: #1E4275;          /* lighter ink: tiles inside the header */
  --color-on-ink: #FFFFFF;
  --color-on-ink-muted: #B9C6DA;
  --color-accent: #F2B705;         /* cadmium yellow: ONE main action per screen */
  --color-on-accent: #1B2433;
  --color-bg: #F6F7F9;             /* primer white */
  --color-surface: #FFFFFF;
  --color-border: #E3E6EB;
  --color-border-strong: #D5D9E0;
  --color-text: #1B2433;
  --color-text-muted: #5B6573;
  --color-placeholder: #8A93A3;
  --color-ink-tint: #E8EEF7;       /* initials circles, icon tiles */
  --color-danger: #C2412D;
  --color-band-bg: #FFF4CC; --color-band-border: #F2D675; --color-band-text: #5C4300;
  /* status pigments (§7.1): strong / pill background / pill text */
  --status-created: #7C8594;     --status-created-bg: #ECEEF1;     --status-created-text: #3E4652;
  --status-confirmed: #2F5DA8;   --status-confirmed-bg: #E3EBF7;   --status-confirmed-text: #23467F;
  --status-production: #C98A12;  --status-production-bg: #FBEFD6;  --status-production-text: #7A520A;
  --status-transit: #5B4BB7;     --status-transit-bg: #ECE9F8;     --status-transit-text: #43358F;
  --status-delivered: #1F7A63;   --status-delivered-bg: #DDF0EA;   --status-delivered-text: #155846;
  --status-completed: #4E8A2E;   --status-completed-bg: #E5F0DC;   --status-completed-text: #355F1F;
  --status-cancelled: #C2412D;   --status-cancelled-bg: #F8E3DF;   --status-cancelled-text: #8E2B1D;
  --track-todo: #D5D9E0;
  /* type: loaded with next/font/google (self-hosted at build time, free) */
  --font-display: "Bricolage Grotesque", system-ui, sans-serif;  /* headings, order IDs, numbers */
  --font-body: "Figtree", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --text-xs: 11px; --text-sm: 13px; --text-base: 16px; --text-lg: 18px; --text-xl: 22px; --text-2xl: 28px;
  --weight-regular: 400; --weight-medium: 500;
  /* spacing (4 px scale) */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px;
  /* shape */
  --radius-sm: 9px; --radius: 12px; --radius-lg: 14px; --radius-pill: 999px;
  /* layout */
  --content-max: 1100px; --topbar-h: 56px; --summary-bar-h: 64px; --sidenav-w: 220px;
  --tap-min: 44px;
}
/* Breakpoints (CSS variables can't be used in media queries): tablet ≥ 640px, desktop ≥ 1024px */
```
Rules: flat surfaces (1 px borders, no drop shadows or gradients); **cadmium yellow only for the single main action on a screen** (New order, Review, Submit order, Review now, Save on forms); everything else uses ink or white buttons; sentence case for all labels; **no shade colours or swatches anywhere [Owner]**. Brand colours may be changed later — only in this file.
### 11.2 `components.css` — all classes, built only from tokens
Base (box-sizing, body font/colours, focus-visible outline), layout (`.page`, `.page-header`, `.stack`, `.row`, `.grid-2`, `.container`), navigation (`.topbar`, `.sidenav`, `.bottomnav`, `.menu-drawer`), surfaces (`.card`, `.banner`, `.banner--warning`, `.banner--info`), buttons (`.btn`, `.btn--primary`, `.btn--secondary`, `.btn--danger`, `.btn--ghost`, `.btn--block`), forms (`.field`, `.label`, `.input`, `.select`, `.textarea`, `.field-error`, `.search`), data (`.list`, `.list-item`, `.table`, `.pill`, `.pill--created` … `.pill--cancelled`, `.track` + `.track__dot` / `.track__line` with `--done` / `--current` / `--todo`, `.pipeline` + `.pipeline__segment`, `.stat` (header numbers), `.avatar` (initials circle)), forms extras (`.chips` + `.chip` / `.chip--selected` for pack size and delivery tap buttons, `.stepper`, `.summary-bar`, `.btn--dashed`), surfaces extras (`.app-header` ink header, `.band` yellow attention band, `.product-card`), feedback (`.toast`, `.dialog`, `.empty`, `.spinner`, `.unread-dot`).
Rules: **no inline `style=`, no other CSS files, no CSS-in-JS, no Tailwind.** Inputs use `font-size: var(--text-base)` (16 px, prevents iPhone zoom); every tappable element ≥ `--tap-min`.
### 11.3 Responsive behaviour (mobile-first)
| Element | Phone (< 640) | Tablet (640–1023) | Desktop (≥ 1024) |
|---|---|---|---|
| Admin nav | Top bar + menu drawer | same | Left sidebar |
| Dealer nav | Fixed yellow New order button + header menu | same | Top bar links |
| Lists (`DataList`) | Cards | Cards / table | Table |
| Status pipeline labels | Wrap onto 2–3 lines | 2 lines | One line |
| Forms | One column | One column | Two columns where useful |
| Content width | Full with 16 px gutter | Full | Max 1100 px, centred |
### 11.4 Shared UI components (`frontend/components/ui`)
`Button`(variant, block, loading, href) · `Field`(label, error, children) · `Input` · `TextArea` · `Select`(options) · `SearchSelect`(options, placeholder; type-to-filter, keyboard + touch accessible) · `Card` · `Page`(title, back, action) · `PageHeader` · `Tabs` · `DataList`(items, columns, renderCard; table ≥ 1024 px, cards below) · `StatusPill`(status) · `StatusTrack`(status) · `PipelineBar`(counts, active, onSelect) · `Stat`(value, label) · `Avatar`(name) · `ChoiceChips`(options, value, onChange) · `QuantityStepper`(value, min 1, max 100000, onChange) · `SummaryBar`(children, action) · `Band`(message, action) · `EmptyState` · `Toast` · `ConfirmDialog` · `Banner` · `Spinner`.
Screens only compose these; screen files stay short. Accessible behaviour for `SearchSelect`, `ConfirmDialog`, `Tabs` may come from an **unstyled** helper library styled by our CSS. **[Builder: which library]**
### 11.5 Data and forms
- Data fetching/caching: TanStack Query (refetch on focus; invalidate after mutations). Forms: React Hook Form + zod resolver using `shared/schemas`. **[Call]**
- `api-client/http.ts` throws a typed `ApiError` from the §14.1 error body; screens show `message` (toast) and `fields` (under inputs). 401 → redirect to `/login`.
---
## 12. Backend design
- **Route files** (`app/api/**/route.ts`): parse params/body, call one service function inside `withApi`, return JSON.
- **`withApi`** (backend/http/handler.ts): builds `userClient`, loads the current user from `public.users` (must exist with `deleted_at` empty, else 401/403), enforces `auth` level (`none`/`user`/`admin`), checks the `Origin` header equals `APP_BASE_URL` on POST/PATCH/DELETE (except the WhatsApp webhook), converts zod errors to 400 and `AppError` to its status, logs unexpected errors and returns 500 `{code:"server_error"}`.
- **Services** hold the rules (who may do what, validation, which status values). **Repos** hold Supabase queries.
- **Login flow** (`backend/auth/login.ts`): look up `public.users` by `lower(email)` (adminClient); not found → 401 `invalid_credentials`; `deleted_at` set → 403 `account_deleted` → `signInWithPassword({ email, password })` via the cookie-based server client → wrong password → 401 `invalid_credentials`. No lockout **[Owner]**; Supabase Auth's built-in rate limits stay on.
- **Email login [Owner]**: users log in with their real email address (Supabase Auth email + password provider). Accounts are created by an admin with `email_confirm: true`, so no confirmation email is needed. The app sends **no emails** in v1 (no invites, no “forgot password” emails); an admin resets passwords. **[Call]** Changing a user's email (Edit) updates both `public.users.email` and the Supabase Auth user (`auth.admin.updateUserById(id, { email, email_confirm: true })`).
- **Account creation**: `adminClient.auth.admin.createUser({ email, password, email_confirm: true })` then insert `public.users` row (if the second step fails, delete the auth user).
- **Delete (soft)**: set `deleted_at = now()` and ban the auth user (`ban_duration` very long) so refresh tokens stop working; `withApi` also blocks on every request.
- **Reset password**: `auth.admin.updateUserById(id, { password })`.
- **Cookies**: set by `@supabase/ssr` server client with `httpOnly: true, secure: true (prod), sameSite: "lax", path: "/"`.
---
## 13. Database (Supabase Postgres) — 5 tables
### 13.1 Enum types
```sql
create type public.user_role       as enum ('admin','dealer','salesman');
create type public.order_status    as enum ('created','confirmed','in_production','in_transit','delivered','completed','cancelled');
create type public.delivery_type   as enum ('direct_delivery','transport');
create type public.catalog_type    as enum ('product','shade','pack_size');
create type public.whatsapp_status as enum ('not_sent','waiting','sent','failed');
create type public.whatsapp_mode   as enum ('off','free_only','always');
```
Adding a status later = new migration (`alter type … add value`) + update `shared/order-status.ts`.
### 13.2 Tables (migration `…000001_types_and_tables.sql`)
```sql
create table public.users (
  id                     uuid primary key references auth.users(id) on delete restrict,
  email                  text not null unique check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name              text not null check (char_length(trim(full_name)) between 1 and 100),
  role                   public.user_role not null,
  details                text check (details is null or char_length(details) <= 200),   -- optional free text: firm, phone… [Owner]
  deleted_at             timestamptz,          -- set = inactive and deleted [Owner]
  push_devices           jsonb not null default '[]'::jsonb,
  notifications_seen_at  timestamptz not null default now(),
  created_at             timestamptz not null default now()
);
create table public.catalog (
  id          uuid primary key default gen_random_uuid(),
  type        public.catalog_type not null,
  name        text not null check (char_length(trim(name)) between 1 and 100),
  sort_order  int not null default 0,
  deleted_at  timestamptz,                  -- set = deleted
  created_at  timestamptz not null default now()
);
create unique index catalog_unique_live_name on public.catalog (type, lower(name)) where deleted_at is null;
create table public.orders (
  order_id             text primary key check (order_id ~ '^ORD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$'),
  placed_by            uuid not null references public.users(id),
  status               public.order_status not null default 'created',
  created_at           timestamptz not null default now(),
  delivery_type        public.delivery_type not null,
  remark               text check (remark is null or char_length(remark) <= 1000),
  status_changed_at    timestamptz,
  status_changed_by    uuid references public.users(id),
  whatsapp_status      public.whatsapp_status not null default 'not_sent',
  whatsapp_message_id  text,
  whatsapp_error       text
);
create index orders_by_person on public.orders (placed_by, created_at desc);
create index orders_by_status on public.orders (status, created_at desc);
create index orders_waiting   on public.orders (created_at) where whatsapp_status = 'waiting';
create table public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   text not null references public.orders(order_id) on delete cascade,
  product    text not null check (char_length(trim(product))   between 1 and 100),
  shade      text not null check (char_length(trim(shade))     between 1 and 100),
  pack_size  text not null check (char_length(trim(pack_size)) between 1 and 100),
  quantity   int  not null check (quantity between 1 and 100000),
  position   int  not null
);
create index order_items_by_order on public.order_items (order_id, position);
create table public.settings (
  id                     boolean primary key default true check (id),   -- exactly one row
  whatsapp_mode          public.whatsapp_mode not null default 'free_only',
  admin_whatsapp_number  text check (admin_whatsapp_number is null or admin_whatsapp_number ~ '^\+91[6-9][0-9]{9}$'),
  admin_opted_in_at      timestamptz,
  last_admin_hi_at       timestamptz,
  free_messages_month    text,          -- 'YYYY-MM' in IST
  free_messages_count    int not null default 0
);
```
Notes: `order_items` stores product/shade/pack-size **names as text** (copies), so old orders never change when the catalogue changes. **[Call]** “Delete” everywhere = set `deleted_at` (inactive and deleted; rows are never physically removed).
### 13.3 Security rules (migration `…000002_security_rules.sql`)
```sql
alter table public.users       enable row level security;
alter table public.catalog     enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.settings    enable row level security;
-- helpers (security definer, fixed search_path)
create function public.is_active_user() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.users u where u.id = auth.uid() and u.deleted_at is null and u.role = 'admin') $$;
-- users: read own row; admins read all. No writes through the user client (backend uses adminClient after role checks).
create policy users_read on public.users for select to authenticated
  using (id = auth.uid() or public.is_admin());
-- catalog: non-deleted users read non-deleted items; admins read all and write.
create policy catalog_read on public.catalog for select to authenticated
  using (public.is_active_user() and (deleted_at is null or public.is_admin()));
create policy catalog_admin_write on public.catalog for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- orders: own orders, or admin. Inserts only via create_order(). Admins may update status columns only.
create policy orders_read on public.orders for select to authenticated
  using (public.is_admin() or (placed_by = auth.uid() and public.is_active_user()));
create policy orders_admin_update on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke insert, update, delete on public.orders from anon, authenticated;
grant update (status, status_changed_at, status_changed_by) on public.orders to authenticated;
-- order_items: visible if the parent order is visible. Inserts only via create_order().
create policy items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.order_id = order_items.order_id
                 and (public.is_admin() or (o.placed_by = auth.uid() and public.is_active_user()))));
revoke insert, update, delete on public.order_items from anon, authenticated;
-- settings: admins only.
create policy settings_admin on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- anon (not logged in) gets nothing.
revoke all on all tables in schema public from anon;
```
WhatsApp/notification columns on `orders` (`whatsapp_*`) are written by the backend's adminClient only.
### 13.4 Functions (migration `…000003_functions.sql`)
```sql
-- Creates an order + items atomically; caller = logged-in dealer/salesman. Returns the new order_id.
create function public.create_order(p_delivery_type public.delivery_type, p_remark text, p_items jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id  text;
  v_alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_bad text;
begin
  if not exists (select 1 from public.users where id = v_uid and deleted_at is null and role in ('dealer','salesman')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'invalid_items' using errcode = '22023';
  end if;
  -- every product/shade/pack size must be a non-deleted catalogue item of the right type
  select coalesce(i->>'product', '?') into v_bad from jsonb_array_elements(p_items) i
   where not exists (select 1 from public.catalog c where c.type='product'   and c.deleted_at is null and c.name = i->>'product')
      or not exists (select 1 from public.catalog c where c.type='shade'     and c.deleted_at is null and c.name = i->>'shade')
      or not exists (select 1 from public.catalog c where c.type='pack_size' and c.deleted_at is null and c.name = i->>'packSize')
   limit 1;
  if v_bad is not null then
    raise exception 'item_unavailable' using errcode = '22023';
  end if;
  loop
    v_id := 'ORD-' || (select string_agg(substr(v_alphabet, 1 + floor(random() * 31)::int, 1), '')
                         from generate_series(1, 6));
    begin
      insert into public.orders (order_id, placed_by, delivery_type, remark)
      values (v_id, v_uid, p_delivery_type, nullif(trim(p_remark), ''));
      exit;
    exception when unique_violation then
      -- extremely rare: try another id
    end;
  end loop;
  insert into public.order_items (order_id, product, shade, pack_size, quantity, position)
  select v_id, i->>'product', i->>'shade', i->>'packSize', (i->>'quantity')::int, t.ord
    from jsonb_array_elements(p_items) with ordinality as t(i, ord);
  return v_id;
end $$;
revoke execute on function public.create_order(public.delivery_type, text, jsonb) from public, anon;
grant  execute on function public.create_order(public.delivery_type, text, jsonb) to authenticated;
-- Dashboard counts (admin only; RLS applies because it is security invoker).
create function public.order_status_counts() returns table (status public.order_status, count bigint)
language sql stable security invoker set search_path = '' as
$$ select o.status, count(*) from public.orders o group by o.status $$;
grant execute on function public.order_status_counts() to authenticated;
```
The service layer maps DB errors to API errors (`42501` → 403, `item_unavailable` → 400 with the item name re-checked in the service for the message). **[Builder: exact mapping]**
### 13.5 Seed data
- **Local** (`supabase/seed.sql`, runs on `supabase db reset`, never on production): auth users + `public.users` rows `admin1@example.com`, `admin2@example.com` (admins), `dealer1@example.com`, `dealer2@example.com` (dealers, with sample Details text), `sales1@example.com`, `sales2@example.com` (salesmen), all with the local-only password `localpass123`; plus one deleted dealer (`dealer3@example.com`, `deleted_at` set) for tests; ~5 products, ~15 shades, pack sizes `1 L, 4 L, 10 L, 20 L`; ~10 sample orders across statuses; the `settings` row (mode `free_only`, test admin number).
- **Production** (`npm run seed:prod` → `scripts/seed-production.ts`): asks in the terminal for each admin's full name, email and a password (not stored anywhere else); creates the `settings` row; loads `data/catalog.csv` (columns `type,name,sort_order`; type ∈ product|shade|pack_size) — the owner's ~50 products, ~100 shades, ~10 sizes. Safe to re-run (skips existing).
- **Admin tool** (`npm run admin -- <command>` → `scripts/admin.ts`), uses `SUPABASE_URL` + `SUPABASE_SECRET_KEY` from `.env.local` (local) or `.env.production.local` (production): `add` (asks full name, email, password → creates the Supabase Auth user (email auto-confirmed) + a `users` row with role `admin`), `reset-password` (asks email + new password), `delete` (sets `deleted_at` and bans the login; refuses to delete the last remaining admin). Passwords are typed in the terminal and never saved to files. The app's API cannot create, edit, reset or delete admins (API #14–17 only accept dealers/salesmen). **[Call]**
---
## 14. API reference
### 14.1 Conventions
- JSON in/out; dates ISO-8601 UTC in JSON (screens format to IST). Auth via HTTP-only session cookies.
- Error body: `{ "error": { "code": "invalid_input", "message": "Human-readable text", "fields": { "items.0.quantity": "Must be at least 1" } } }`
- Status codes: `400` invalid input · `401` not logged in · `403` not allowed / account deleted · `404` not found **or not yours** · `409` duplicate · `500` server error.
### 14.2 Endpoints
| # | Method & path | Who | Request | Response |
|---|---|---|---|---|
| 1 | `POST /api/auth/login` | anyone | `{email, password}` | 200 `{user:{id,email,fullName,role}}` · 401 `invalid_credentials` · 403 `account_deleted` |
| 2 | `POST /api/auth/logout` | user | — | 204 |
| 3 | `POST /api/auth/change-password` | user | `{currentPassword, newPassword}` | 204 · 400 |
| 4 | `GET /api/me` | user | — | 200 `{id,email,fullName,role}` |
| 5 | `GET /api/catalog` | all roles | `?all=true` (admin: include deleted) | 200 `{products:[{id,name,deletedAt}], shades:[…], packSizes:[…]}` |
| 6 | `POST /api/catalog` | admin | `{type:"product"|"shade"|"pack_size", name}` | 201 `{item}` · 409 `duplicate` |
| 7 | `DELETE /api/catalog/{id}` | admin | — | 204 (sets `deleted_at`) |
| 8 | `POST /api/orders` | dealer, salesman | `{deliveryType:"direct_delivery"|"transport", remark?, items:[{product,shade,packSize,quantity}]}` | 201 `{orderId,status:"created",createdAt}` · 400 (incl. `item_unavailable` naming the item) |
| 9 | `GET /api/orders` | all roles | `?status=&placedBy=&search=&page=1&pageSize=20` | 200 `{orders:[{orderId,createdAt,status,placedBy:{id,fullName,role},firstProduct,productCount,itemCount}],page,pageSize,total}` — dealer/salesman: own only (`placedBy` ignored) |
| 10 | `GET /api/orders/summary` | all roles | — | 200 `{total, thisMonth, counts:{created:4,confirmed:2,…,cancelled:1}}` — admin: all orders; dealer/salesman: own orders only. `thisMonth` = orders created in the current IST month |
| 11 | `GET /api/orders/{orderId}` | owner or admin | — | 200 `{orderId,createdAt,status,deliveryType,remark,placedBy:{id,fullName,role,details},statusChangedAt,statusChangedBy:{id,fullName}|null,items:[{product,shade,packSize,quantity}],whatsapp?:{status,error}}` (`whatsapp` admin only) · 404 |
| 12 | `PATCH /api/orders/{orderId}/status` | admin | `{status}` | 200 `{orderId,status,statusChangedAt}` |
| 13 | `GET /api/users` | admin | `?role=dealer|salesman&search=` | 200 `{users:[{id,email,fullName,role,details,orderCount,createdAt}]}` |
| 14 | `POST /api/users` | admin | `{fullName,email,role:"dealer"|"salesman",details?,password}` | 201 `{user}` · 409 `email_taken` |
| 15 | `PATCH /api/users/{id}` | admin | `{fullName?,email?,details?}` | 200 `{user}` |
| 16 | `POST /api/users/{id}/reset-password` | admin | `{newPassword}` | 204 |
| 17 | `DELETE /api/users/{id}` | admin | — | 204 (sets `deleted_at`; admins cannot be deleted) |
| 18 | `GET /api/notifications` | admin | — | 200 `{unreadCount, items:[{type:"new_order"|"status_changed",orderId,actor:{fullName,role},status?,at,unread}]}` |
| 19 | `POST /api/notifications/seen` | admin | — | 204 |
| 20 | `GET /api/settings` | admin | — | 200 `{whatsappMode,adminWhatsappNumber,adminOptedIn,lastAdminHiAt,windowOpenUntil,waitingCount,freeMessagesThisMonth,lastFailure:{orderId,error,at}|null}` |
| 21 | `PATCH /api/settings` | admin | `{whatsappMode?,adminWhatsappNumber?,adminOptedIn?}` | 200 (same as 20) |
| 22 | `POST /api/push/subscribe` | admin | `{subscription:{endpoint,keys:{p256dh,auth}}}` | 204 |
| 23 | `DELETE /api/push/subscribe` | admin | `{endpoint}` | 204 |
| 24 | `GET /api/export` | admin | `?from=&to=` (optional order dates) | 200 `.xlsx` (`order-app-export-YYYY-MM-DD.xlsx`), 3 sheets: **Orders** (one row per item: Order ID, Date (IST), Placed by, Type, Details, Delivery, Remark, Status, Status changed (IST), Changed by, Product, Shade, Pack size, Quantity) · **Salesmen & Dealers** (Name, Email, Type, Details, Created, Deleted on) · **Catalogue** (Type, Name, Added, Deleted on). No passwords or secret data. |
| 25 | `GET /api/whatsapp/webhook` | Meta | `hub.mode, hub.verify_token, hub.challenge` | 200 challenge · 403 |
| 26 | `POST /api/whatsapp/webhook` | Meta (signed) | Meta payload (raw body) | 200 · 401 bad signature |
| 27 | `GET /api/orders/{orderId}/export` | owner or admin | — | 200 `.xlsx` (`ORD-7K3F9Q.xlsx`): top block Order ID, Date (IST), Placed by, Type, Details, Delivery, Remark, Status, Status last changed (IST, by whom); then a table Product, Shade, Pack size, Quantity · 404 (not found or not yours) |
The server, never the client, sets: `placed_by`, `status` on create, `order_id`, `status_changed_by/at`. Anything the client sends for those is ignored.
---
## 15. Security
**Layers**
1. **Accounts**: no sign-up (`enable_signup = false` in Supabase Auth); passwords hashed by Supabase Auth; min 8 chars; Supabase Auth's built-in rate limits. **No forced password change and no lockout [Owner; risk accepted: repeated password guessing is only slowed by Supabase's limits]**. Deleting a user (`deleted_at`) bans the auth user and is checked on every request.
2. **Two locks**: (a) `withApi` + services check session, `deleted_at`, role, ownership on every call; (b) Postgres **RLS** (§13.3) so even an API bug can't return another dealer's rows. Normal calls use `userClient` (acts as the user). **`adminClient` (secret key) is used only for**: login lookup, creating/updating/deleting accounts, writing `whatsapp_*` columns and reading settings during notifications, the WhatsApp webhook, the seed script.
3. **No keys in browsers**: phones only talk to `/api`; build test fails if `SUPABASE_` secrets or `@backend` code appear in the client bundle.
4. **Web attacks**: zod validation on every input + DB checks; supabase-js parameterised queries (no SQL injection); React escaping only, no raw HTML (no XSS); `SameSite=Lax` HTTP-only cookies + Origin check on writes (no CSRF); random order IDs + 404 for others' orders.
5. **Headers** (`next.config.ts`): `Content-Security-Policy` (self + required origins; `frame-ancestors 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/mic/geolocation off). **[Builder: CSP nonce strategy for Next.js]**
6. **Webhook**: HMAC signature check; only the configured admin number can open the window.
7. **Secrets**: only in `.env.local` (dev, git-ignored) and Vercel's environment variables (prod); GitHub repo private.
8. **Data**: encrypted in transit (TLS) and at rest by Supabase; minimal personal data (names, email addresses, optional Details text); no customer data, prices or payments.
9. **Supply chain**: Dependabot alerts; `npm audit` in CI; lockfile committed.
10. **Accounts that control everything**: 2-step login on GitHub, Supabase, Vercel, Meta and their email accounts (go-live checklist).
11. **Before launch**: code security review + free automated scan (e.g. OWASP ZAP baseline) of the deployed app; fix findings.
**Security tests (must pass in CI and before go-live)** — run against local Supabase with seeded users:
dealer1 cannot list, read or download (Excel) dealer2's orders or items (API and direct `userClient` queries) · dealer cannot change status, manage catalog/users/settings, read notifications · spoofed `placed_by`/`status`/`order_id` in POST are ignored · deleted user is blocked (fresh login and existing session) · forged webhook signature → 401 · client bundle contains no secret key names.
---
## 16. Environments: localhost and production
Two completely separate environments with **separate databases and separate keys**. Local never touches production data.
| | **Local (localhost)** | **Production** |
|---|---|---|
| App URL | `http://localhost:3000` | `https://<project>.vercel.app` (or an optional custom domain) |
| Server code runs | On the developer's computer | Vercel, region Mumbai (`bom1`) |
| Database | Local Supabase in Docker (`supabase start`) | Supabase cloud project, region **Mumbai** |
| Supabase API | `http://127.0.0.1:54321` | `https://<project-ref>.supabase.co` |
| DB admin UI | Supabase Studio `http://127.0.0.1:54323` | Supabase dashboard |
| Tables | `supabase db reset` (migrations + local seed) | `supabase db push` (migrations only) |
| Data | Test users/orders from `seed.sql` | Real admins + catalogue via `npm run seed:prod` |
| Secrets in | `.env.local` (git-ignored) | Vercel → Project Settings → Environment Variables |
| WhatsApp | `WHATSAPP_DRY_RUN=true` (console log) + `npm run simulate:hi` | Real Meta Cloud API |
| Push | Works in desktop Chrome on localhost | Works on installed phones (HTTPS) |
| Install (PWA) | Desktop Chrome only | Android, iPhone, desktop |
### 16.1 Local setup (developer machine)
Prerequisites: Node.js current LTS, Git, Docker Desktop (or compatible), Supabase CLI.
```bash
git clone <repo> && cd order-app
npm install
supabase start                 # starts local Postgres + Auth + Studio (first run downloads images)
supabase status                # shows local API URL, publishable key, secret key
cp .env.example .env.local     # fill values from `supabase status` (table §16.4)
npx web-push generate-vapid-keys   # put the pair in .env.local
supabase db reset              # applies all migrations + supabase/seed.sql
npm run dev                    # http://localhost:3000  → log in as admin1@example.com / dealer1@example.com (password: localpass123)
```
Daily commands (`package.json` scripts):
| Script | Does |
|---|---|
| `npm run dev` | Start app on localhost:3000 |
| `npm run db:start` / `db:stop` | `supabase start` / `supabase stop` |
| `npm run db:reset` | Rebuild local DB from migrations + seed |
| `npm run db:new <name>` | `supabase migration new <name>` (new migration file) |
| `npm run lint` · `typecheck` · `test` · `test:security` | Quality checks (tests need local Supabase running) |
| `npm run simulate:hi` | Pretend the admin sent “hi” on WhatsApp |
| `npm run admin -- add` / `reset-password` / `delete` | Manage admin accounts (§13.5) |
| `npm run build` | Production build check |
Testing on a real phone locally: open `http://<computer-LAN-IP>:3000` for screens; push/install need HTTPS, so test those on production (or via an HTTPS tunnel **[Builder]**).
### 16.2 Production setup (one time, in this order)
1. **Accounts (owner, in the company's name, 2-step login on):** GitHub, Supabase, Vercel (free Hobby plan, §16.3), Meta Business. The owner pastes keys into secret settings personally; keys are never sent in chat.
2. **Supabase project:** create project (region **Mumbai `ap-south-1`**, strong DB password saved in a password manager). Auth settings: email + password login on; disable sign-ups; Site URL = production URL. Copy URL, publishable key, secret key.
3. **Database:**
   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   supabase db push                         # migrations only — never seed.sql
   npm run seed:prod                        # 2 admins + settings + data/catalog.csv
   ```
   (`seed:prod` reads `SUPABASE_URL` + `SUPABASE_SECRET_KEY` from a git-ignored `.env.production.local` on the owner's/developer's machine.)
4. **Vercel:** follow §16.3 (Hobby plan, import the GitHub repo, region `bom1`, Production env vars, previews off), then deploy.
5. **Meta WhatsApp (phase 13, after go-live):** business portfolio → developer app → add WhatsApp → add the company number (delete it from the WhatsApp app first) → verify by SMS/voice code → create a system user + permanent token → webhook URL `https://<project>.vercel.app/api/whatsapp/webhook`, verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`. (Only if “Always” mode is wanted later: create template `new_order_alert` and add a payment method.)
6. **First use:** admins log in (and may change their passwords from the menu) → “Enable on this phone” for push on each admin phone → install the app on phones. *Phase 13:* Settings → admin WhatsApp number + opt-in tick → admin sends “hi” to the company number.
7. **GitHub:** Dependabot on; branch protection on `main` (CI must pass).
8. **Go-live checklist:** security tests green · security review + ZAP scan done · Excel export downloaded and opened correctly · 2-step login on all service accounts · push test received · (phase 13: WhatsApp test order received) · Supabase free-plan terms re-checked · Vercel Hobby usage limits checked against expected traffic.
Deploying changes later: PR → CI passes → if the change has a new migration, run `supabase db push` against production first → merge to `main` → host deploys automatically. **[Call: manual migration step in v1]**
### 16.3 Production host — **Vercel Hobby (free), Mumbai region [Owner]**
**Decision.** The owner chose **Vercel's free Hobby plan** (13 Nov 2026). **Known risk, accepted by the owner:** Vercel's Terms §4 limit Hobby to “personal or non-commercial use”, and this is a business app, so Vercel may suspend the project. If that happens or the owner prefers to be fully compliant, upgrade the same project to **Vercel Pro (~$20/month)**: no code or setup changes. Development and testing happen on localhost.
**Setup (one time)**
1. Vercel account, 2-step login on, **Hobby (free)** plan. Hobby has fixed free usage limits and no billing; if a limit is ever reached, Vercel pauses the project until the next period, which is unlikely at this app's traffic. Keep the code in a **personal** GitHub account's private repo: Vercel's Hobby plan may not deploy private repos owned by a GitHub organization **[Builder: confirm at setup]**.
2. **Add New Project → Import** the private GitHub repo. Framework preset: Next.js. Production branch: `main` (every push to `main` deploys automatically).
3. **Server region: Mumbai (`bom1`)** (Project Settings → Functions → Region, or `vercel.json` → `{ "regions": ["bom1"] }`), so server code sits next to the Supabase database.
4. **Environment variables:** Project Settings → Environment Variables, **Production** scope only (§16.4). Mark secrets as *Sensitive*.
5. **Preview deployments off** for v1. Only two environments exist, localhost and production, and a preview must never touch the production database. Configure Git settings so only `main` deploys. **[Call]**
6. **Address:** default `https://<project>.vercel.app` with automatic HTTPS. A custom domain (e.g. `orders.<company>.in`) is optional.
7. No code adapter needed: Next.js runs natively, and `after()` is supported (§8.4).
**If Vercel ever has to be replaced:** Google Cloud Run in Mumbai is the cheapest host that allows business use (needs a card, ~₹0–100/month; add `output: "standalone"` + a Dockerfile, and send notifications before responding). Render Free in Singapore is ₹0 but sleeps when idle. Nothing else in this design changes.
**Research summary (13 Nov 2026), kept for the record.** No host met all of: free, business use allowed, no card, close to India and no sleeping.
| Host | Business use on free | Card | Runs near India | Sleeps | Verdict |
|---|---|---|---|---|---|
| **Google Cloud Run** | Yes (Google Cloud terms §1.1) | **Yes** | **Mumbai** (`asia-south1`, full free allowance) | Scales to zero, cold start of a few seconds | Best fallback (~₹0–100/month) |
| **Render Free** | Terms allow; Render's docs advise against free instances for production | No | Singapore | **Yes**: after 15 min idle, ~1 min to wake | ₹0 fallback, weak |
| Cloudflare Workers Free | Yes | No | Yes (edge) | No | Free plan's 10 ms CPU per request is likely too small for Next.js; the realistic plan is $5/month |
| Netlify Free | Yes | — | **No**: server code runs in Ohio, USA on Free | — | Slow to the Mumbai DB; a credit cap pauses everything; Pro needed for private GitHub org repos |
| **Vercel Hobby (free)** | **No**: Terms §4 “personal or non-commercial use” only | No | Can pick Mumbai (`bom1`) for server code | No | **Chosen by owner, risk accepted.** Easiest fit for Next.js, ₹0 |
| Vercel Pro | Yes | Yes | Mumbai (`bom1`) | No | Upgrade path if needed: same project, no code changes, ~$20/month (~₹1,750) |
| Firebase App Hosting, Oracle Free, Fly.io, Railway, Koyeb, Deno Deploy, Zeabur, AWS Amplify | — | — | — | — | Rejected: card + Singapore only, idle reclaim, no free plan, too little credit, not for production, shutting down, non-commercial only, or free plan ends after 6 months |
### 16.4 Environment variables
| Variable | Local value | Production value | Used by |
|---|---|---|---|
| `APP_BASE_URL` | `http://localhost:3000` | `https://<project>.vercel.app` (or custom domain) | links in alerts, Origin check |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | `https://<ref>.supabase.co` | backend |
| `SUPABASE_PUBLISHABLE_KEY` | from `supabase status` | dashboard → API keys (older name: anon key) | backend `userClient` |
| `SUPABASE_SECRET_KEY` | from `supabase status` | dashboard → API keys (older name: service_role key) | backend `adminClient`, seed script |
| `WHATSAPP_DRY_RUN` | `true` | `false` | WhatsApp sender |
| `WHATSAPP_TOKEN` | (empty) | Meta permanent token | WhatsApp sender |
| `WHATSAPP_PHONE_NUMBER_ID` | (empty) | from Meta | WhatsApp sender |
| `META_APP_SECRET` | any local string | Meta app secret | webhook signature |
| `WHATSAPP_VERIFY_TOKEN` | any local string | long random string | webhook verification |
| `WHATSAPP_TEMPLATE_NAME` | `new_order_alert` | `new_order_alert` | Always mode |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | local pair | production pair | browser push subscribe |
| `VAPID_PRIVATE_KEY` | local pair | production pair | backend push |
| `VAPID_SUBJECT` | `mailto:admin@example.com` | company contact email | backend push |
Production values are entered in **Vercel → Project Settings → Environment Variables (Production scope)**; secrets marked *Sensitive*. `.env.example` lists all names with empty values. `backend/config/env.ts` validates them at startup.
### 16.5 CI and data export
- **`ci.yml`** (every PR and push to `main`): `npm ci` → lint → typecheck → `supabase start` → `supabase db reset` → unit + security tests → `npm run build` → `npm audit --audit-level=high`.
- **No automatic backups [Owner].** Risk accepted: Supabase's free plan keeps no backups, so if data were lost (mistake or provider problem) only the latest Excel export would remain, and an Excel file can't recreate logins. Recommended habit: an admin downloads the Excel export once a week and keeps it somewhere safe (e.g. Google Drive).
- **Excel export** any time from the admin Orders screen or Settings (§14.2 #24).
---
## 17. Testing
- **Unit/integration (Vitest)** against local Supabase: order validation rules, `create_order` (atomic, ID format, deleted items rejected), status change, catalog duplicate/delete, login (incl. deleted user), notification inbox building (unread logic, own changes hidden), WhatsApp decision table (§8.3 all 6 branches, window margin, monthly counter reset, queued flush on “hi”, combined message), webhook signature.
- **Security tests**: §15 list.
- **Manual checks before go-live**: full dealer flow on Android + iPhone (installed), admin flow on phone + desktop, push received, WhatsApp received (window open) and queued (window closed), Excel opens correctly, layouts at 360 px, 768 px, 1280 px.
- **E2E (Playwright)** for the two main flows (dealer creates order → admin sees it and changes status). **[Call]**
---
## 18. Display & content details
- App name and logo: from the owner (§20); until then “Orders” with a simple letter icon.
- Toasts: “Order ORD-… placed”, “Status updated”, “Salesman added”, “Password reset”, “Deleted”.
- All destructive actions use `ConfirmDialog`.
- Empty states: no orders, no notifications, no products/shades yet (“Add your first product”).
- Loading: skeleton/spinner in lists; buttons show loading state.
---
## 19. Build order (phases)
Each phase below is broken into small, test-first tasks in **Part 2: Build plan** (Tasks 1–30).
1. **Skeleton**: Next.js + TS project, folder structure (§10), path aliases, ESLint boundary rule, `server-only`, `.env.example`, `env.ts`, fonts, `theme.css` + `components.css` (“paint pigment” theme, §11.1), UI components (§11.4), layouts/shells.
2. **Database**: Supabase local, migrations (§13.2–13.4), local seed, `userClient`/`adminClient`.
3. **Auth**: login, logout, `/api/me`, change password, `proxy.ts`, role guards, `withApi`.
4. **Catalog**: API #5–7, Products + Shades tabs (incl. pack sizes).
5. **Users**: API #13–17, Salesmen + Dealers tabs.
6. **Dealer orders**: API #8, #9, #10, #11, #27; New order (with review), All orders (header with quick numbers), Order details (+ Excel download).
7. **Admin orders**: API #9–12; pipeline bar, yellow “new orders” band, filters, details, change status.
8. **Notifications tab**: API #18–19, nav badge.
9. **Push**: service worker, subscribe/unsubscribe (#22–23), send on new order.
10. **Excel export** (#24, 3 sheets), **PWA** (manifest, icons, install button, iOS banner, offline page).
11. **Security**: headers, Origin check, full security test suite, CI.
12. **Production**: Vercel setup (§16.3), Supabase prod, seed, go-live checklist (§16.2). The app goes live **without WhatsApp**: admins are alerted by the bell and phone notifications.
13. **WhatsApp, last [Owner]**: settings (#20–21) + Settings screen section + admin banner, sender + decision logic (§8.3), webhook (#25–26) + its security tests, dry-run + simulate script; then Meta setup (§16.2 step 5) and first use (step 6 WhatsApp part), deploy, and run the WhatsApp go-live checks.
Until phase 13, the WhatsApp columns exist in the database (they are in the first migration) but stay `not_sent`, and the Settings screen has no WhatsApp section.
---
## 20. Open items and what the owner provides
**Open decisions**
- 2-step login for the 2 admins: in v1 or later? (Default: later.)
**Owner provides at setup**
- Product / shade / pack-size list (Excel or typed) → `data/catalog.csv`.
- The 2 admins' full names and email addresses (used to log in).
- Admin WhatsApp number (receives alerts) and access to the company number (sends alerts).
- App name (shown under the icon) and logo (or approve a simple generated icon).
- Accounts: GitHub, Supabase, Vercel (free Hobby plan), Meta Business (with 2-step login).
---
## 21. Glossary (technical words in plain English)
| Word | Meaning |
|---|---|
| **App / web app** | The website people open on their phone or computer. With “Add to Home Screen” it behaves like an app. |
| **Frontend** | The part people see and tap: screens, buttons, forms. It runs on the phone. |
| **Backend** | The part that runs on the server: checks who you are, applies the rules, talks to the database. Phones never see its code. |
| **API** | The fixed list of requests the frontend can send to the backend, e.g. “create this order” or “give me my orders” (§14). |
| **Database / table** | Where all information is stored, in tables like spreadsheets. This app has 5: users, catalog, orders, order_items, settings. |
| **Supabase** | The online service that provides our database and the login system. Free plan, data stored in Mumbai. |
| **Next.js** | The toolkit used to build both the frontend and backend in one project. |
| **Host / hosting** | The company whose computers run the app on the internet (§16.3). |
| **Localhost** | The developer's own computer, used for building and testing. Nothing there affects real users. |
| **Production** | The live app that real users use. |
| **Deploy** | Publishing a new version of the app to production. |
| **Region** | The city where a service's computers are, e.g. Mumbai. Closer means faster. |
| **PWA / Add to Home Screen** | A website that can be installed on a phone with its own icon, without an app store. |
| **Push notification** | A pop-up message on the phone, like other apps send. |
| **WhatsApp Cloud API** | Meta's official service that lets the app send WhatsApp messages automatically from the company number. |
| **24-hour window** | WhatsApp rule: after the admin sends a message to the company number, the app may send them normal messages free for 24 hours. |
| **Template message** | A pre-approved WhatsApp message wording, required (and paid) when the 24-hour window is closed. |
| **Webhook** | An address in our app that another service (Meta) calls to tell us something happened, e.g. “the admin sent hi”. |
| **Migration** | A file that creates or changes database tables in a recorded, repeatable way. |
| **Seed** | Starting data loaded into the database (test data on localhost; real admins and the product list on production). |
| **Environment variable / secret key** | A setting kept outside the code, e.g. a password the app uses to reach the database. Secret ones never go into the code or to phones. |
| **RLS (row-level security)** | Rules inside the database that decide which rows each person may see, e.g. “a dealer sees only their own orders”. |
| **HTTPS / encryption** | Data scrambled while travelling over the internet so nobody in between can read it. |
| **Hashed password** | A password stored in scrambled form that can't be turned back into the original. |
| **Docker** | A standard way to package an app so it runs the same on any computer or host. |
| **CI** | Automatic checks (tests, security checks) that run on GitHub every time the code changes. |
| **Excel export** | A download of all the app's data (orders, users, products) as an Excel file, for records or as a manual copy. |
| **Soft delete** | “Delete” that sets a `deleted_at` date: the item or user is hidden or blocked, but history is kept, so old orders stay correct. |
---
# Part 2 — Build plan
*The step-by-step implementation plan for everything above (also kept as `docs/superpowers/plans/2026-11-13-order-app.md`).*
## Build plan: Order App (v1) implementation
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
**Goal:** Build the dealer/salesman order app with admin dashboard, notifications and Excel export described in the approved design, deployed on Vercel (Hobby) with Supabase, with WhatsApp alerts added last.
**Architecture:** One Next.js 16 App Router project in TypeScript. Screens live in `src/frontend` (client components only); all data goes through `/api/*` route handlers that call services in `src/backend`, which talk to Supabase Postgres as the logged-in user so row-level security applies. Shared types, status lists and zod schemas live in `src/shared`.
**Tech Stack:** Next.js 16 · React 19 · TypeScript (strict) · Supabase (Postgres, Auth, CLI) · `@supabase/supabase-js` + `@supabase/ssr` · zod 4 · TanStack Query 5 · React Hook Form + `@hookform/resolvers` · `react-aria-components` (unstyled: SearchSelect, dialogs, tabs) · `web-push` · `exceljs` · Vitest + Testing Library + jsdom · Playwright · `tsx` for scripts · npm.
**Spec:** `docs/specs/2026-11-13-order-app-design.md` (approved 13 Nov 2026). Every task implicitly includes the spec section it names; read it before starting the task.
### Global Constraints
- Node.js current LTS (22 or 24); package manager npm; TypeScript `strict: true`.
- Path aliases: `@frontend/*` → `src/frontend/*`, `@backend/*` → `src/backend/*`, `@shared/*` → `src/shared/*`.
- `src/frontend/**` must never import `@backend/*` (ESLint `no-restricted-imports`); every file in `src/backend/**` starts with `import "server-only";`.
- `src/app/**` holds routes only: pages render one screen from `@frontend/screens`; route files call one backend function inside `withApi`. No server actions; no DB reads in pages.
- The browser never talks to Supabase. The only `NEXT_PUBLIC_*` variable is `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
- Styling: only `src/frontend/styles/theme.css` (tokens, exact values in spec §11.1) and `src/frontend/styles/components.css`. No inline `style=`, no other CSS files, no CSS-in-JS, no Tailwind. Two documented exceptions: `PipelineBar` sets the CSS custom property `--share` on each segment (widths depend on live counts), and the static `public/offline.html` carries its own `<style>` block (it is served outside the React app). Fonts: Bricolage Grotesque (display) + Figtree (body) via `next/font/google`.
- Cadmium yellow (`--color-accent`) is used for exactly one main action per screen. **No shade colours or swatches anywhere.**
- Tap targets ≥ 44 px; input text 16 px; sentence case for all labels; English only.
- Times shown in IST (`Asia/Kolkata`): full `13 Nov 2026, 10:15 am`, short `13 Nov`; “this month” = current IST month. Quantity shown as `10 × 4 L`.
- Order ID: `ORD-` + 6 chars from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, generated in the database.
- Statuses (code → label): `created` Created, `confirmed` Confirmed, `in_production` In production, `in_transit` In transit, `delivered` Delivered, `completed` Completed, `cancelled` Cancelled. Delivery: `direct_delivery` Direct delivery, `transport` Transport.
- Login is email + password. No sign-up, no forced password change, no lockout, no emails sent. Admin accounts are managed only by `npm run admin`.
- Delete = set `deleted_at`; rows are never physically removed.
- Limits: names 1–100 chars (trimmed), quantity integer 1–100000, ≤ 200 lines per order, remark ≤ 1000 chars, user Details ≤ 200 chars, password ≥ 8 chars.
- Error body: `{ "error": { "code", "message", "fields"? } }`; status codes 400 / 401 / 403 / 404 (also “not yours”) / 409 / 500.
- Creating an order never fails or waits because a notification failed (spec §8.4).
- WhatsApp is built last (Tasks 27–30). Until then `orders.whatsapp_status` stays `not_sent`.
### Review Focus
1. **Messy catalogue names**: an admin types `"  ivory   white "` after `"Ivory White"` exists. Expected: names are trimmed and inner spaces collapsed before saving, and the duplicate is rejected with 409 regardless of case. Test in Task 9.
2. **A long order lost on a refresh or expired login**: a dealer has filled 6 lines when the page reloads or the session ends. Expected: the form comes back with everything still filled in (per-user draft in `localStorage`), cleared only after a successful submit. Test in Task 16.
3. **Midnight in India**: an order placed at 00:30 IST on 14 Nov (18:00 UTC on 13 Nov) must show as 14 Nov, count toward the IST month it falls in, and fall inside an Excel `from=2026-11-14` filter. Tests in Tasks 2, 14 and 22.
4. **Formula-looking text in Excel**: a remark or name starting with `=`, `+`, `-` or `@` must appear as plain text in downloaded files, never as a formula. Tests in Tasks 15 and 22.
5. **WhatsApp number typed with spaces or without +91**: `98765 43210`, `+91-98765-43210` and `919876543210` must all be saved as `+919876543210`, and an inbound webhook `from` of `919876543210` must match it. Tests in Tasks 27 and 29.
---
### File structure
The complete tree is in spec §10; build exactly that. These decisions are added by this plan:
| Path | Responsibility |
|---|---|
| `vitest.config.ts` | Two projects: `unit` (jsdom; `tests/unit/**`) and `integration` (node; `tests/backend/**`, `tests/security/**`); aliases incl. `server-only` → `tests/setup/empty.ts` |
| `playwright.config.ts` | E2E against `npm run dev` on `http://localhost:3000` (`tests/e2e/**`) |
| `tests/setup/empty.ts` | Empty module standing in for `server-only` under Vitest |
| `tests/setup/env.ts` | Loads `.env.local` into `process.env` for integration tests |
| `tests/setup/db.ts` | Integration helpers (Task 5) |
| `src/backend/db/database.types.ts` | Generated by `npm run db:types` (never hand-edited) |
| `src/backend/db/cookieClient.ts` | Supabase client bound to Next.js cookies (route code only) |
| `src/backend/http/context.ts` | `CurrentUser`, `Ctx` types |
| `src/backend/users/adminAccounts.ts` | Functions behind `npm run admin` |
| `src/backend/notifications/whatsapp/decision.ts`, `messages.ts`, `phone.ts` | Pure WhatsApp rules, message text, number normalisation |
| `src/frontend/lib/orderView.ts` | `summarizeProducts`, `groupItemsByProduct`, `trackSteps`, `pipelineSegments` |
| `src/frontend/hooks/useOrderDraft.ts` | Draft persistence for the New order form |
---
#### Task 1: Project skeleton and tooling
**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/backend/config/env.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `tests/setup/empty.ts`, `tests/setup/env.ts`, empty folders from spec §10 (with `.gitkeep`)
- Test: `tests/unit/backend/env.test.ts`
**Interfaces:**
- Produces: `getEnv(): Env` (`@backend/config/env`), zod-validated, cached; throws `Error("Missing environment variables: A, B")` listing every missing name. `Env` fields = spec §16.4 names; `WHATSAPP_*`, `META_APP_SECRET` optional until Task 27.
- [ ] **Step 1: Scaffold**
Run: `npx create-next-app@latest order-app --ts --eslint --app --src-dir --no-tailwind --import-alias "@/*" --use-npm` then `cd order-app && git init` (if not already). Install: `npm i @supabase/supabase-js @supabase/ssr zod @tanstack/react-query react-hook-form @hookform/resolvers react-aria-components web-push exceljs server-only` and `npm i -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @playwright/test supabase tsx @types/web-push`.
Replace the `@/*` alias with the three aliases from Global Constraints. Copy `docs/specs/2026-11-13-order-app-design.md` and this plan into the repo's `docs/`.
- [ ] **Step 2: Write the failing test**
```ts
// tests/unit/backend/env.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
describe("getEnv", () => {
  beforeEach(() => { vi.resetModules(); vi.unstubAllEnvs(); });
  it("lists every missing required variable", async () => {
    vi.stubEnv("SUPABASE_URL", ""); vi.stubEnv("SUPABASE_SECRET_KEY", "");
    const { getEnv } = await import("@backend/config/env");
    expect(() => getEnv()).toThrow(/SUPABASE_URL.*SUPABASE_SECRET_KEY|SUPABASE_SECRET_KEY.*SUPABASE_URL/);
  });
  it("returns typed values when present", async () => {
    vi.stubEnv("APP_BASE_URL", "http://localhost:3000");
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "pk"); vi.stubEnv("SUPABASE_SECRET_KEY", "sk");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "vp"); vi.stubEnv("VAPID_PRIVATE_KEY", "vk");
    vi.stubEnv("VAPID_SUBJECT", "mailto:a@b.c");
    const { getEnv } = await import("@backend/config/env");
    expect(getEnv().SUPABASE_URL).toBe("http://127.0.0.1:54321");
    expect(getEnv().WHATSAPP_DRY_RUN).toBe(true); // default when unset
  });
});
```
- [ ] **Step 3: Configure Vitest and run the test to verify it fails**
`vitest.config.ts`: projects `unit` (environment `jsdom`, include `tests/unit/**/*.test.{ts,tsx}`, setupFiles `@testing-library/jest-dom/vitest`) and `integration` (environment `node`, include `tests/backend/**/*.test.ts` and `tests/security/**/*.test.ts`, setupFiles `tests/setup/env.ts`, `fileParallelism: false`); shared `resolve.alias` for the three path aliases and `server-only` → `tests/setup/empty.ts`.
Scripts: `"test:unit": "vitest run --project unit"`, `"test:int": "vitest run --project integration"`, `"test:security": "vitest run tests/security"`, `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`.
Run: `npm run test:unit -- env` → FAIL (module not found).
- [ ] **Step 4: Implement `getEnv()` in `src/backend/config/env.ts`**
zod object over `process.env`; `WHATSAPP_DRY_RUN` parsed from `"true"/"false"`, default `true`; collect all missing names into one error message.
- [ ] **Step 5: ESLint boundary + .env.example + .gitignore**
`eslint.config.mjs`: for files `src/frontend/**`, `no-restricted-imports` with patterns `@backend/*`, `**/backend/**`. `.env.example`: every name from spec §16.4 with empty values. `.gitignore`: add `.env*.local`.
Verify the rule: temporarily add `import "@backend/config/env";` to a file in `src/frontend/lib/`, run `npm run lint` → error mentioning `no-restricted-imports`; remove the line; `npm run lint` → passes.
- [ ] **Step 6: Run checks and commit**
Run: `npm run test:unit && npm run typecheck && npm run lint` → all pass.
```bash
git add -A && git commit -m "chore: scaffold Next.js project, tooling and env validation"
```
---
#### Task 2: Shared domain (types, statuses, formatters, schemas)
**Files:**
- Create: `src/shared/types.ts`, `src/shared/order-status.ts`, `src/shared/delivery-type.ts`, `src/shared/roles.ts`, `src/shared/api-types.ts`, `src/shared/schemas/{auth,order,user,catalog,settings}.ts`, `src/shared/format.ts` (pure; used by screens and by the backend's Excel/WhatsApp code), `src/frontend/lib/format.ts` (`export * from "@shared/format"`, matching the spec tree)
- Test: `tests/unit/shared/format.test.ts`, `tests/unit/shared/schemas.test.ts`
**Interfaces:**
- Produces (types): `Role = "admin"|"dealer"|"salesman"`; `OrderStatus` (7 codes); `DeliveryType`; `CatalogType = "product"|"shade"|"pack_size"`; `WhatsAppMode = "off"|"free_only"|"always"`; `WhatsAppStatus = "not_sent"|"waiting"|"sent"|"failed"`.
- Produces (constants): `ORDER_STATUSES: readonly OrderStatus[]` (spec order); `STATUS_LABEL: Record<OrderStatus,string>`; `STATUS_TOKEN: Record<OrderStatus,"created"|"confirmed"|"production"|"transit"|"delivered"|"completed"|"cancelled">`; `TRACK_STATUSES` (first 6); `DELIVERY_LABEL`.
- Produces (format, `@shared/format`): `formatDateTime(iso: string): string`, `formatShortDate(iso: string): string`, `formatQuantity(qty: number, packSize: string): string`, `istMonthKey(d: Date): string` (`"2026-11"`), `istDayStartUtc(ymd: string): Date`.
- Produces (schemas, zod): `loginSchema {email,password}`, `changePasswordSchema`, `newOrderSchema {deliveryType, remark?, items[]}`, `orderListQuerySchema {status?,placedBy?,search?,page=1,pageSize=20}`, `statusChangeSchema {status}`, `createUserSchema {fullName,email,role:"dealer"|"salesman",details?,password}`, `updateUserSchema`, `resetPasswordSchema {newPassword}`, `catalogItemSchema {type,name}`, `settingsPatchSchema` (Task 27 fills it), `pushSubscriptionSchema`. `normalizeName(s: string): string` (trim + collapse inner whitespace) used by catalog schema.
- Produces (`api-types.ts`): `Me`, `CatalogLists`, `OrderListItem` (incl. `firstProduct`, `productCount`, `itemCount`), `OrderListPage`, `OrderDetail`, `OrderSummary {total, thisMonth, counts}`, `UserListItem`, `Inbox`, `InboxItem`, `SettingsView` — field names exactly as spec §14.2.
- [ ] **Step 1: Write the failing tests**
```ts
// tests/unit/shared/format.test.ts
import { formatDateTime, formatShortDate, formatQuantity, istMonthKey, istDayStartUtc } from "@shared/format";
test("IST full date", () => expect(formatDateTime("2026-11-13T04:45:00Z")).toBe("13 Nov 2026, 10:15 am"));
test("IST midnight rolls the day", () => expect(formatShortDate("2026-11-13T19:00:00Z")).toBe("14 Nov"));
test("quantity", () => expect(formatQuantity(10, "4 L")).toBe("10 × 4 L"));
test("IST month key at boundary", () => expect(istMonthKey(new Date("2026-11-30T19:00:00Z"))).toBe("2026-12"));
test("IST day start", () => expect(istDayStartUtc("2026-11-14").toISOString()).toBe("2026-11-13T18:30:00.000Z"));
```
```ts
// tests/unit/shared/schemas.test.ts
import { newOrderSchema } from "@shared/schemas/order";
import { catalogItemSchema } from "@shared/schemas/catalog";
const line = { product: "Interior Emulsion", shade: "Ivory White", packSize: "4 L", quantity: 10 };
test("valid order", () => expect(newOrderSchema.safeParse({ deliveryType: "transport", items: [line] }).success).toBe(true));
test("quantity bounds", () => {
  expect(newOrderSchema.safeParse({ deliveryType: "transport", items: [{ ...line, quantity: 0 }] }).success).toBe(false);
  expect(newOrderSchema.safeParse({ deliveryType: "transport", items: [{ ...line, quantity: 1.5 }] }).success).toBe(false);
});
test("max 200 lines, remark 1000", () => {
  expect(newOrderSchema.safeParse({ deliveryType: "transport", items: Array(201).fill(line) }).success).toBe(false);
  expect(newOrderSchema.safeParse({ deliveryType: "transport", remark: "x".repeat(1001), items: [line] }).success).toBe(false);
});
test("unknown fields are stripped", () => {
  const r = newOrderSchema.parse({ deliveryType: "transport", items: [line], placedBy: "x", status: "completed", orderId: "ORD-AAAAAA" });
  expect(r).not.toHaveProperty("placedBy"); expect(r).not.toHaveProperty("status"); expect(r).not.toHaveProperty("orderId");
});
test("catalog names are normalised", () => expect(catalogItemSchema.parse({ type: "shade", name: "  ivory   white " }).name).toBe("ivory white"));
```
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:unit -- shared` → FAIL (modules not found).
- [ ] **Step 3: Implement the modules listed in Interfaces**
Build `formatDateTime`/`formatShortDate` from `Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", … }).formatToParts` and assemble the exact strings (lower-case `am`/`pm`), so output never depends on the runtime's locale data.
- [ ] **Step 4: Run tests to verify they pass**
Run: `npm run test:unit -- shared` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/shared src/frontend/lib/format.ts tests/unit/shared
git commit -m "feat: shared types, statuses, IST formatters and zod schemas"
```
---
#### Task 3: Theme and base UI components
**Files:**
- Create: `src/frontend/styles/theme.css` (exact tokens from spec §11.1), `src/frontend/styles/components.css` (classes from spec §11.2), `src/frontend/components/ui/{Button,Field,Input,TextArea,Select,Card,Page,PageHeader,Banner,Band,Spinner,EmptyState,StatusPill,StatusTrack,PipelineBar,Stat,Avatar,SummaryBar}.tsx`, `src/frontend/lib/orderView.ts`
- Modify: `src/app/layout.tsx` (import both CSS files; load Bricolage Grotesque + Figtree with `next/font/google`, `variable` options mapped to `--font-display`/`--font-body`)
- Test: `tests/unit/frontend/ui-base.test.tsx`, `tests/unit/frontend/orderView.test.ts`
**Interfaces:**
- Produces: `trackSteps(status: OrderStatus): ("done"|"current"|"todo")[] | null` (6 entries; `null` for `cancelled`); `pipelineSegments(counts: Record<OrderStatus, number>): { status: OrderStatus; count: number; share: number }[]` (share = count/total, 0 when total is 0); `summarizeProducts(firstProduct: string, productCount: number): string`; `groupItemsByProduct<T extends { product: string }>(items: T[]): { product: string; lines: T[] }[]` (first-seen order); `initials(name: string): string`.
- Produces components (props): `Button({variant:"primary"|"secondary"|"ghost"|"danger"|"dashed", block?, loading?, href?, …buttonProps})` (`primary` = yellow); `Field({label, error?, children})`; `StatusPill({status})`; `StatusTrack({status})`; `PipelineBar({counts, active?: OrderStatus|"all", onSelect(status|"all")})`; `Stat({value, label})`; `Avatar({name})`; `Band({message, action?})`; `SummaryBar({title, subtitle, action})`; `Page({title, back?, action?, children})`.
- [ ] **Step 1: Write the failing tests**
```ts
// tests/unit/frontend/orderView.test.ts
import { trackSteps, pipelineSegments, summarizeProducts, groupItemsByProduct, initials } from "@frontend/lib/orderView";
test("track for in_transit", () => expect(trackSteps("in_transit")).toEqual(["done","done","done","current","todo","todo"]));
test("no track when cancelled", () => expect(trackSteps("cancelled")).toBeNull());
test("product summary", () => {
  expect(summarizeProducts("Interior Emulsion", 1)).toBe("Interior Emulsion");
  expect(summarizeProducts("Interior Emulsion", 2)).toBe("Interior Emulsion and 1 more");
});
test("grouping keeps first-seen order", () => {
  const g = groupItemsByProduct([{ product: "B" }, { product: "A" }, { product: "B" }]);
  expect(g.map(x => [x.product, x.lines.length])).toEqual([["B", 2], ["A", 1]]);
});
test("pipeline shares", () => expect(pipelineSegments({ created: 1, confirmed: 3, in_production: 0, in_transit: 0, delivered: 0, completed: 0, cancelled: 0 })[1].share).toBe(0.75));
test("initials", () => expect(initials("Ramesh Patel")).toBe("RP"));
```
```tsx
// tests/unit/frontend/ui-base.test.tsx
import { render, screen } from "@testing-library/react";
import { StatusPill } from "@frontend/components/ui/StatusPill";
import { StatusTrack } from "@frontend/components/ui/StatusTrack";
import { Button } from "@frontend/components/ui/Button";
test("pill shows label and status class", () => {
  render(<StatusPill status="in_production" />);
  expect(screen.getByText("In production")).toHaveClass("pill", "pill--production");
});
test("track marks current step for screen readers", () => {
  render(<StatusTrack status="confirmed" />);
  expect(screen.getByRole("list", { name: "Order progress" })).toBeInTheDocument();
  expect(screen.getByText("Confirmed")).toBeInTheDocument();
});
test("loading button is busy and ignores clicks", () => {
  render(<Button variant="primary" loading>Submit order</Button>);
  expect(screen.getByRole("button", { name: /submit order/i })).toHaveAttribute("aria-busy", "true");
});
```
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:unit -- frontend` → FAIL.
- [ ] **Step 3: Implement `orderView.ts`, the CSS files and the components**
Components only emit class names from `components.css`. The one exception is `PipelineBar`: each segment gets `style={{ "--share": share }}` and `components.css` uses `flex-grow: var(--share)`; note this exception in a comment at the top of `PipelineBar.tsx`.
- [ ] **Step 4: Run tests to verify they pass**
Run: `npm run test:unit -- frontend` → PASS. Then `npm run dev`, open `http://localhost:3000` and confirm fonts load (page title in Bricolage Grotesque).
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app/layout.tsx tests/unit/frontend
git commit -m "feat: paint-pigment theme, base UI components and order view helpers"
```
---
#### Task 4: Interactive UI components
**Files:**
- Create: `src/frontend/components/ui/{SearchSelect,ChoiceChips,QuantityStepper,ConfirmDialog,Tabs,Toast,DataList}.tsx`
- Test: `tests/unit/frontend/ui-interactive.test.tsx`
**Interfaces:**
- Produces: `SearchSelect({label, options: string[], value: string|null, onChange(v: string|null), placeholder?})` (react-aria `ComboBox`, filters case-insensitively by substring); `ChoiceChips<T extends string>({label, options: {value:T,label:string}[], value: T|null, onChange(v:T)})` (radio group semantics, wraps lines); `QuantityStepper({label, value: number, onChange(n:number)})` (min 1, max 100000, typing allowed, clamps on blur); `ConfirmDialog({title, body, confirmLabel, onConfirm, trigger})`; `Tabs`; `ToastProvider` + `useToast(): (msg: string) => void`; `DataList<T>({items, columns: {key, header, render(item)}[], renderCard(item), onRowClick?})` renders **both** a `.datalist__table` and `.datalist__cards`; CSS shows the table at ≥ 1024 px and the cards below.
- [ ] **Step 1: Write the failing tests**
```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchSelect } from "@frontend/components/ui/SearchSelect";
import { QuantityStepper } from "@frontend/components/ui/QuantityStepper";
import { ChoiceChips } from "@frontend/components/ui/ChoiceChips";
test("search select filters by typed text", async () => {
  render(<SearchSelect label="Shade" options={["Ivory White", "Sky Blue", "Ivy Green"]} value={null} onChange={() => {}} />);
  await userEvent.type(screen.getByRole("combobox", { name: "Shade" }), "ivo");
  expect(screen.getAllByRole("option").map(o => o.textContent)).toEqual(["Ivory White"]);
});
test("stepper never goes below 1 or above 100000", async () => {
  const seen: number[] = [];
  const { rerender } = render(<QuantityStepper label="Packs" value={1} onChange={n => seen.push(n)} />);
  await userEvent.click(screen.getByRole("button", { name: "Decrease" }));
  expect(seen).toEqual([]);
  rerender(<QuantityStepper label="Packs" value={100000} onChange={n => seen.push(n)} />);
  await userEvent.click(screen.getByRole("button", { name: "Increase" }));
  expect(seen).toEqual([]);
});
test("choice chips act as radios", async () => {
  const onChange = vi.fn();
  render(<ChoiceChips label="Pack size" options={[{ value: "1 L", label: "1 L" }, { value: "4 L", label: "4 L" }]} value="1 L" onChange={onChange} />);
  await userEvent.click(screen.getByRole("radio", { name: "4 L" }));
  expect(onChange).toHaveBeenCalledWith("4 L");
});
```
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:unit -- ui-interactive` → FAIL.
- [ ] **Step 3: Implement the components (react-aria-components for ComboBox, Dialog/Modal, Tabs, RadioGroup), styled only by `components.css`**
- [ ] **Step 4: Run tests to verify they pass**
Run: `npm run test:unit -- ui-interactive` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/frontend/components/ui tests/unit/frontend/ui-interactive.test.tsx
git commit -m "feat: interactive UI components (search select, chips, stepper, dialog, data list)"
```
---
#### Task 5: Database schema, seed and clients
**Files:**
- Create: `supabase/config.toml` (via `npx supabase init`), `supabase/migrations/20261113000001_types_and_tables.sql` (spec §13.1–13.2 exactly), `supabase/seed.sql` (spec §13.5 local), `src/backend/db/{adminClient,userClient,cookieClient}.ts`, `src/backend/db/database.types.ts` (generated), `src/backend/http/context.ts`, `tests/setup/db.ts`
- Test: `tests/backend/schema.test.ts`
**Interfaces:**
- Produces: `adminClient(): SupabaseClient<Database>` (secret key, no session persistence); `userClientFromAccessToken(token: string): SupabaseClient<Database>` (publishable key + `Authorization: Bearer`); `createCookieClient(): Promise<SupabaseClient<Database>>` (`@supabase/ssr` `createServerClient` with `cookies()` from `next/headers`, cookie options `httpOnly: true, secure: NODE_ENV==="production", sameSite: "lax", path: "/"`).
- Produces (`context.ts`): `interface CurrentUser { id: string; email: string; fullName: string; role: Role; details: string | null }`; `interface Ctx { db: SupabaseClient<Database>; user: CurrentUser }`.
- Produces (`tests/setup/db.ts`): `uniq(prefix: string): string`; `createTestUser(role: Role, opts?: { details?: string }): Promise<{ id: string; email: string; password: string }>`; `ctxFor(email: string, password: string): Promise<Ctx>`; `addCatalog(type: CatalogType, name?: string): Promise<{ id: string; name: string }>`.
- [ ] **Step 1: Init Supabase, write migration 1 and seed**
Run: `npx supabase init`. In `supabase/config.toml`: `[auth] enable_signup = false`, `[auth.email] enable_confirmations = false`, `site_url = "http://localhost:3000"`. Write migration 1 and `seed.sql` (seed users created by inserting into `auth.users` + `auth.identities` with `crypt('localpass123', gen_salt('bf'))`, then `public.users`; include `dealer3@example.com` with `deleted_at` set; settings row; ~5 products, ~15 shades, pack sizes `1 L, 4 L, 10 L, 20 L`; ~10 orders across statuses with items).
Scripts: `"db:start": "supabase start"`, `"db:stop": "supabase stop"`, `"db:reset": "supabase db reset"`, `"db:new": "supabase migration new"`, `"db:types": "supabase gen types typescript --local > src/backend/db/database.types.ts"`.
Run: `npm run db:start && npm run db:reset && npm run db:types` → succeeds; fill `.env.local` from `npx supabase status`.
- [ ] **Step 2: Write the failing test**
```ts
// tests/backend/schema.test.ts
import { adminClient } from "@backend/db/adminClient";
import { ctxFor } from "../setup/db";
test("seeded admin can sign in and is an admin", async () => {
  const ctx = await ctxFor("admin1@example.com", "localpass123");
  expect(ctx.user.role).toBe("admin");
});
test("quantity must be at least 1", async () => {
  const db = adminClient();
  const { data: o } = await db.from("orders").select("order_id").limit(1).single();
  const { error } = await db.from("order_items").insert({ order_id: o!.order_id, product: "P", shade: "S", pack_size: "1 L", quantity: 0, position: 99 });
  expect(error?.code).toBe("23514");
});
test("emails must be lower case", async () => {
  const { error } = await adminClient().from("users").update({ email: "Admin1@Example.com" }).eq("email", "admin1@example.com");
  expect(error?.code).toBe("23514");
});
test("only one settings row", async () => {
  const { error } = await adminClient().from("settings").insert({ id: true });
  expect(error?.code).toBe("23505");
});
```
- [ ] **Step 3: Run test to verify it fails**
Run: `npm run test:int -- schema` → FAIL (`ctxFor`/clients missing).
- [ ] **Step 4: Implement the three clients, `context.ts` and `tests/setup/db.ts`**
`ctxFor` signs in with `signInWithPassword` on a publishable-key client, builds `userClientFromAccessToken(session.access_token)`, and loads the `users` row to fill `CurrentUser`. `createTestUser` uses `adminClient().auth.admin.createUser({ email, password, email_confirm: true })` then inserts the `users` row.
- [ ] **Step 5: Run test to verify it passes, then commit**
Run: `npm run test:int -- schema` → PASS.
```bash
git add supabase src/backend/db src/backend/http/context.ts tests/setup tests/backend/schema.test.ts package.json
git commit -m "feat: database tables, local seed, Supabase clients and test helpers"
```
---
#### Task 6: Security rules and database functions
**Files:**
- Create: `supabase/migrations/20261113000002_security_rules.sql` (spec §13.3 exactly), `supabase/migrations/20261113000003_functions.sql` (spec §13.4 exactly)
- Test: `tests/security/rls.test.ts`, `tests/backend/create-order-fn.test.ts`
**Interfaces:**
- Produces (SQL): `create_order(p_delivery_type, p_remark, p_items jsonb) returns text`; `order_status_counts() returns table(status, count)`; helpers `is_active_user()`, `is_admin()`.
- [ ] **Step 1: Write the failing tests**
```ts
// tests/backend/create-order-fn.test.ts
import { createTestUser, ctxFor, addCatalog } from "../setup/db";
const items = (p: string, s: string, z: string) => [{ product: p, shade: s, packSize: z, quantity: 2 }];
test("dealer creates an order with a valid id", async () => {
  const u = await createTestUser("dealer"); const ctx = await ctxFor(u.email, u.password);
  const [p, s, z] = await Promise.all([addCatalog("product"), addCatalog("shade"), addCatalog("pack_size")]);
  const { data, error } = await ctx.db.rpc("create_order", { p_delivery_type: "transport", p_remark: " ", p_items: items(p.name, s.name, z.name) });
  expect(error).toBeNull(); expect(data).toMatch(/^ORD-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
});
test("deleted catalogue items are rejected", async () => {
  const u = await createTestUser("salesman"); const ctx = await ctxFor(u.email, u.password);
  const p = await addCatalog("product"); const s = await addCatalog("shade"); const z = await addCatalog("pack_size");
  await (await import("@backend/db/adminClient")).adminClient().from("catalog").update({ deleted_at: new Date().toISOString() }).eq("id", s.id);
  const { error } = await ctx.db.rpc("create_order", { p_delivery_type: "transport", p_remark: null, p_items: items(p.name, s.name, z.name) });
  expect(error?.message).toContain("item_unavailable");
});
test("admins cannot create orders", async () => {
  const ctx = await ctxFor("admin1@example.com", "localpass123");
  const { error } = await ctx.db.rpc("create_order", { p_delivery_type: "transport", p_remark: null, p_items: [] });
  expect(error?.code).toBe("42501");
});
```
```ts
// tests/security/rls.test.ts
import { createTestUser, ctxFor } from "../setup/db";
test("a dealer cannot read another dealer's orders or items directly", async () => {
  const ctx = await ctxFor("dealer1@example.com", "localpass123");
  const { data: others } = await ctx.db.from("orders").select("order_id, placed_by").neq("placed_by", ctx.user.id);
  expect(others).toEqual([]);
  const { data: items } = await ctx.db.from("order_items").select("order_id, orders!inner(placed_by)").neq("orders.placed_by", ctx.user.id);
  expect(items).toEqual([]);
});
test("a dealer cannot change status, insert orders or write catalogue/settings/users", async () => {
  const ctx = await ctxFor("dealer1@example.com", "localpass123");
  const { data: mine } = await ctx.db.from("orders").select("order_id").limit(1).single();
  const upd = await ctx.db.from("orders").update({ status: "completed" }).eq("order_id", mine!.order_id).select();
  expect(upd.data ?? []).toEqual([]);
  expect((await ctx.db.from("orders").insert({ order_id: "ORD-AAAAAA", placed_by: ctx.user.id, delivery_type: "transport" } as never)).error).not.toBeNull();
  expect((await ctx.db.from("catalog").insert({ type: "shade", name: "Hack" })).error).not.toBeNull();
  expect((await ctx.db.from("settings").select("*")).data).toEqual([]);
  expect((await ctx.db.from("users").select("id")).data!.map(r => r.id)).toEqual([ctx.user.id]);
});
test("an admin may update only status columns", async () => {
  const ctx = await ctxFor("admin1@example.com", "localpass123");
  const { data: o } = await ctx.db.from("orders").select("order_id").limit(1).single();
  expect((await ctx.db.from("orders").update({ remark: "changed" }).eq("order_id", o!.order_id)).error).not.toBeNull();
});
```
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:int -- create-order-fn rls` → FAIL.
- [ ] **Step 3: Add migrations 2 and 3, apply and regenerate types**
Run: `npm run db:reset && npm run db:types`.
- [ ] **Step 4: Run tests to verify they pass**
Run: `npm run test:int -- create-order-fn rls` → PASS.
- [ ] **Step 5: Commit**
```bash
git add supabase/migrations src/backend/db/database.types.ts tests/security/rls.test.ts tests/backend/create-order-fn.test.ts
git commit -m "feat: row-level security, create_order and status count functions"
```
---
#### Task 7: API plumbing and auth backend
**Files:**
- Create: `src/backend/http/{errors,handler}.ts`, `src/backend/auth/{session,login,password}.ts`, `src/app/api/auth/{login,logout,change-password}/route.ts`, `src/app/api/me/route.ts`, `src/proxy.ts`
- Test: `tests/unit/backend/handler.test.ts`, `tests/backend/auth.test.ts`
**Interfaces:**
- Consumes: `Ctx`, `CurrentUser`, clients (Task 5); schemas (Task 2).
- Produces: `class AppError extends Error { constructor(code: string, status: number, message: string, fields?: Record<string,string>) }` + helpers `notFound(msg?)`, `forbidden(msg?)`, `conflict(code, msg)`, `badRequest(msg, fields?)`.
- Produces: `withApi<P extends Record<string,string> = Record<string,never>>(opts: { auth: "none"|"user"|"admin"; skipOriginCheck?: boolean }, fn: (a: { req: Request; ctx: Ctx | null; params: P }) => Promise<Response | object | void>): (req: Request, rc: { params: Promise<P> }) => Promise<Response>` — object → `Response.json` 200, `void` → 204, zod errors → 400 `invalid_input` with `fields`, `AppError` → its status, other errors → 500 `server_error` (logged).
- Produces: `loadSession(): Promise<Ctx | null>` (cookie client → `auth.getUser()` → `users` row; `null` if missing or `deleted_at` set); `login(db: SupabaseClient, input: {email,password}): Promise<CurrentUser>`; `changePassword(ctx: Ctx, input): Promise<void>`; `toMe(user: CurrentUser): Me`.
- [ ] **Step 1: Write the failing tests**
```ts
// tests/unit/backend/handler.test.ts
import { vi } from "vitest";
vi.mock("@backend/auth/session", () => ({ loadSession: vi.fn() }));
import { loadSession } from "@backend/auth/session";
import { withApi } from "@backend/http/handler";
import { z } from "zod";
const call = (h: ReturnType<typeof withApi>, init: RequestInit = {}) =>
  h(new Request("http://localhost:3000/api/x", { headers: { origin: "http://localhost:3000" }, ...init }), { params: Promise.resolve({}) });
const dealer = { db: {} as never, user: { id: "u", email: "d@x.in", fullName: "D", role: "dealer" as const, details: null } };
beforeEach(() => vi.stubEnv("APP_BASE_URL", "http://localhost:3000"));
test("401 when not logged in", async () => { vi.mocked(loadSession).mockResolvedValue(null); expect((await call(withApi({ auth: "user" }, async () => ({})))).status).toBe(401); });
test("403 for dealers on admin routes", async () => { vi.mocked(loadSession).mockResolvedValue(dealer); expect((await call(withApi({ auth: "admin" }, async () => ({})))).status).toBe(403); });
test("403 for writes from another origin", async () => {
  vi.mocked(loadSession).mockResolvedValue(dealer);
  const res = await call(withApi({ auth: "user" }, async () => ({})), { method: "POST", headers: { origin: "https://evil.example" } });
  expect(res.status).toBe(403);
});
test("zod errors become 400 with fields", async () => {
  vi.mocked(loadSession).mockResolvedValue(dealer);
  const res = await call(withApi({ auth: "user" }, async () => { z.object({ name: z.string() }).parse({}); }));
  expect(res.status).toBe(400); expect((await res.json()).error.fields).toHaveProperty("name");
});
test("void becomes 204", async () => { vi.mocked(loadSession).mockResolvedValue(dealer); expect((await call(withApi({ auth: "user" }, async () => {}))).status).toBe(204); });
```
```ts
// tests/backend/auth.test.ts
import { createClient } from "@supabase/supabase-js";
import { login } from "@backend/auth/login";
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
test("correct password logs in (email is case-insensitive)", async () => expect((await login(anon(), { email: "Dealer1@Example.com", password: "localpass123" })).role).toBe("dealer"));
test("wrong password and unknown email give the same error", async () => {
  await expect(login(anon(), { email: "dealer1@example.com", password: "nope12345" })).rejects.toMatchObject({ code: "invalid_credentials", status: 401 });
  await expect(login(anon(), { email: "nobody@example.com", password: "nope12345" })).rejects.toMatchObject({ code: "invalid_credentials", status: 401 });
});
test("deleted users get account_deleted", async () => {
  await expect(login(anon(), { email: "dealer3@example.com", password: "localpass123" })).rejects.toMatchObject({ code: "account_deleted", status: 403 });
});
```
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:unit -- handler && npm run test:int -- auth` → FAIL.
- [ ] **Step 3: Implement errors, handler, session, login, password, the four routes and `proxy.ts`**
Routes: `POST /api/auth/login` (auth `none`; uses `createCookieClient()`; returns `{ user: Me }`), `POST /api/auth/logout` (204), `POST /api/auth/change-password` (verifies the current password by signing in with a fresh publishable-key client, then `ctx.db.auth.updateUser({ password })`), `GET /api/me`. `proxy.ts` refreshes the Supabase session cookies (pattern from `@supabase/ssr` docs) and redirects page requests without a session to `/login` (not `/api/*`, `/login`, static files, `sw.js`, `manifest.webmanifest`, `offline.html`).
- [ ] **Step 4: Run tests to verify they pass**
Run: `npm run test:unit -- handler && npm run test:int -- auth` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/http src/backend/auth src/app/api/auth src/app/api/me src/proxy.ts tests/unit/backend/handler.test.ts tests/backend/auth.test.ts
git commit -m "feat: API wrapper, email login, logout, change password and session proxy"
```
---
#### Task 8: Login screens, app shells and API client
**Files:**
- Create: `src/frontend/api-client/{http,auth}.ts`, `src/frontend/hooks/useMe.ts`, `src/frontend/providers/AppProviders.tsx` (QueryClient + Toast), `src/frontend/screens/auth/{LoginScreen,ChangePasswordScreen}.tsx`, `src/frontend/components/layout/{AdminShell,DealerShell,TopBar,SideNav,MenuDrawer}.tsx`, `src/app/login/page.tsx`, `src/app/change-password/page.tsx`, `src/app/(dealer)/layout.tsx`, `src/app/admin/layout.tsx`
- Modify: `src/app/page.tsx` (redirect by role via `/api/me`), `src/app/layout.tsx` (wrap in `AppProviders`)
- Test: `tests/unit/frontend/http.test.ts`, `tests/unit/frontend/login.test.tsx`
**Interfaces:**
- Produces: `class ApiError extends Error { code: string; status: number; fields?: Record<string,string> }`; `api<T>(path: string, init?: RequestInit): Promise<T>` (JSON; on 401 calls `onUnauthorized()` which navigates to `/login`, except for `/api/auth/login`); `apiDownload(path: string): Promise<void>` (saves the response blob using the `Content-Disposition` filename); `useMe(): UseQueryResult<Me>`.
- Shell contract: `DealerShell` (ink header with greeting slot, menu: Change password, Install app, Log out); `AdminShell` (left `SideNav` ≥ 1024 px, `MenuDrawer` below; items in spec §7.3 order; bell count slot).
- [ ] **Step 1: Write the failing tests**
```ts
// tests/unit/frontend/http.test.ts
import { api, ApiError } from "@frontend/api-client/http";
test("error body becomes ApiError", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "invalid_input", message: "Fix it", fields: { email: "Required" } } }), { status: 400 })));
  await expect(api("/api/x")).rejects.toMatchObject({ code: "invalid_input", status: 400, fields: { email: "Required" } });
});
```
```tsx
// tests/unit/frontend/login.test.tsx
test("shows the generic error on wrong email or password", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "invalid_credentials", message: "Wrong email or password." } }), { status: 401 })));
  renderWithProviders(<LoginScreen />);
  await userEvent.type(screen.getByLabelText("Email"), "a@b.in");
  await userEvent.type(screen.getByLabelText("Password"), "wrongpass");
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
  expect(await screen.findByText("Wrong email or password.")).toBeInTheDocument();
});
```
(`renderWithProviders` lives in `tests/unit/test-utils.tsx`: wraps `AppProviders`, mocks `next/navigation`.)
- [ ] **Step 2: Run tests to verify they fail**
Run: `npm run test:unit -- http login` → FAIL.
- [ ] **Step 3: Implement api-client, hooks, providers, screens, shells and layouts**
Layout guards: `(dealer)/layout.tsx` and `admin/layout.tsx` render the shell and, via `useMe`, redirect to the right home when the role doesn't match.
- [ ] **Step 4: Run tests, then verify by hand**
Run: `npm run test:unit -- http login` → PASS. `npm run dev`: log in as `admin1@example.com` / `localpass123` → lands on `/admin/orders` (empty shell); log out; log in as `dealer1@example.com` → `/orders`; `dealer3@example.com` → “This account has been deleted. Contact the admin.”
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app tests/unit
git commit -m "feat: login and change-password screens, dealer and admin shells"
```
---
#### Task 9: Catalogue backend (API #5–7)
**Files:**
- Create: `src/backend/catalog/{catalog.service,catalog.repo}.ts`, `src/app/api/catalog/route.ts`, `src/app/api/catalog/[id]/route.ts`
- Test: `tests/backend/catalog.test.ts`
**Interfaces:**
- Produces: `listCatalog(ctx: Ctx, opts: { includeDeleted: boolean }): Promise<CatalogLists>` (`includeDeleted` honoured for admins only; each list sorted by `sort_order`, then name); `addCatalogItem(ctx: Ctx, input: { type: CatalogType; name: string }): Promise<CatalogItem>` (admin; 409 `duplicate` on unique violation `23505`; pack sizes get `sort_order` = current max + 1); `deleteCatalogItem(ctx: Ctx, id: string): Promise<void>` (admin; sets `deleted_at`; 404 if missing).
- [ ] **Step 1: Write the failing test**
```ts
import { ctxFor, uniq } from "../setup/db";
import { addCatalogItem, deleteCatalogItem, listCatalog } from "@backend/catalog/catalog.service";
const admin = () => ctxFor("admin1@example.com", "localpass123");
const dealer = () => ctxFor("dealer1@example.com", "localpass123");
test("names are normalised and duplicates rejected regardless of case or spaces", async () => {
  const name = uniq("Ivory White");
  const a = await addCatalogItem(await admin(), { type: "shade", name: `  ${name.toLowerCase().replace(" ", "   ")} ` });
  expect(a.name).toBe(name.toLowerCase());
  await expect(addCatalogItem(await admin(), { type: "shade", name: name.toUpperCase() })).rejects.toMatchObject({ status: 409, code: "duplicate" });
});
test("deleted items disappear for dealers but admins can include them", async () => {
  const item = await addCatalogItem(await admin(), { type: "product", name: uniq("Primer") });
  await deleteCatalogItem(await admin(), item.id);
  expect((await listCatalog(await dealer(), { includeDeleted: true })).products.map(p => p.id)).not.toContain(item.id);
  expect((await listCatalog(await admin(), { includeDeleted: true })).products.find(p => p.id === item.id)?.deletedAt).toBeTruthy();
});
test("re-adding a deleted name creates a new item", async () => {
  const name = uniq("Grey");
  const first = await addCatalogItem(await admin(), { type: "shade", name });
  await deleteCatalogItem(await admin(), first.id);
  expect((await addCatalogItem(await admin(), { type: "shade", name })).id).not.toBe(first.id);
});
test("dealers cannot add", async () => {
  await expect(addCatalogItem(await dealer(), { type: "shade", name: uniq("X") })).rejects.toMatchObject({ status: 403 });
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:int -- catalog` → FAIL.
- [ ] **Step 3: Implement the service, repo and routes** (`GET /api/catalog?all=true` auth `user`; `POST` and `DELETE` auth `admin`; the service also checks role so it is safe when called directly).
- [ ] **Step 4: Run test to verify it passes** — `npm run test:int -- catalog` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/catalog src/app/api/catalog tests/backend/catalog.test.ts
git commit -m "feat: catalogue API for products, shades and pack sizes"
```
---
#### Task 10: Products and Shades screens
**Files:**
- Create: `src/frontend/api-client/catalog.ts`, `src/frontend/hooks/useCatalog.ts`, `src/frontend/components/admin/{CatalogForm,CatalogList}.tsx`, `src/frontend/screens/admin/{ProductsScreen,ShadesScreen}.tsx`, `src/app/admin/products/page.tsx`, `src/app/admin/shades/page.tsx`
- Test: `tests/unit/frontend/catalog-screens.test.tsx`
**Interfaces:**
- Consumes: API #5–7.
- Produces: `CatalogForm({type, onAdded})`, `CatalogList({items, onDelete, searchable})`. Products tab = product form + list + “Pack sizes” section (chips with remove). Shades tab = form + searchable list. Text only, no colours.
- [ ] **Step 1: Write the failing test**
```tsx
test("deleting a product asks for confirmation first", async () => {
  const del = vi.fn().mockResolvedValue(undefined);
  render(<CatalogList items={[{ id: "1", name: "Interior Emulsion", deletedAt: null }]} onDelete={del} searchable={false} />);
  await userEvent.click(screen.getByRole("button", { name: "Delete Interior Emulsion" }));
  expect(del).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(del).toHaveBeenCalledWith("1");
});
test("409 shows the duplicate message under the field", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "duplicate", message: "That name already exists." } }), { status: 409 })));
  renderWithProviders(<CatalogForm type="shade" onAdded={() => {}} />);
  await userEvent.type(screen.getByLabelText("Shade name"), "Ivory White");
  await userEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText("That name already exists.")).toBeInTheDocument();
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:unit -- catalog-screens` → FAIL.
- [ ] **Step 3: Implement api-client, hook, components, screens and pages.**
- [ ] **Step 4: Run test and check by hand** — PASS; in the browser add/delete a product, shade and pack size as `admin1`.
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app/admin tests/unit/frontend/catalog-screens.test.tsx
git commit -m "feat: products and shades admin tabs"
```
---
#### Task 11: Users backend (API #13–17)
**Files:**
- Create: `src/backend/users/{users.service,users.repo}.ts`, `src/app/api/users/route.ts`, `src/app/api/users/[id]/route.ts`, `src/app/api/users/[id]/reset-password/route.ts`
- Test: `tests/backend/users.test.ts`
**Interfaces:**
- Produces: `listUsers(ctx, q: { role: "dealer"|"salesman"; search?: string }): Promise<UserListItem[]>` (non-deleted only; `orderCount` via embedded `orders!orders_placed_by_fkey(count)`; search name or email, case-insensitive); `createUser(ctx, input): Promise<UserListItem>` (409 `email_taken`; deletes the auth user if the `users` insert fails); `updateUser(ctx, id, patch: { fullName?, email?, details? }): Promise<UserListItem>` (email change also updates Supabase Auth with `email_confirm: true`); `resetUserPassword(ctx, id, newPassword): Promise<void>`; `deleteUser(ctx, id): Promise<void>` (sets `deleted_at`, bans auth user with `ban_duration: "876000h"`). All admin-only; all refuse targets whose role is `admin` (403) and deleted targets (404).
- [ ] **Step 1: Write the failing test**
```ts
import { ctxFor, uniq } from "../setup/db";
import { createUser, deleteUser, listUsers, updateUser, resetUserPassword } from "@backend/users/users.service";
const admin = () => ctxFor("admin1@example.com", "localpass123");
test("created salesman can log in and shows with 0 orders", async () => {
  const email = `${uniq("s")}@example.com`.toLowerCase();
  const u = await createUser(await admin(), { fullName: "Anita Shah", email, role: "salesman", details: "Shah Paints, 97xxx", password: "password1" });
  expect((await ctxFor(email, "password1")).user.role).toBe("salesman");
  expect((await listUsers(await admin(), { role: "salesman", search: "anita" })).find(x => x.id === u.id)?.orderCount).toBe(0);
});
test("duplicate email is 409", async () => {
  await expect(createUser(await admin(), { fullName: "X", email: "dealer1@example.com", role: "dealer", password: "password1" })).rejects.toMatchObject({ status: 409, code: "email_taken" });
});
test("email change moves the login", async () => {
  const email = `${uniq("d")}@example.com`.toLowerCase(); const next = `${uniq("n")}@example.com`.toLowerCase();
  const u = await createUser(await admin(), { fullName: "D", email, role: "dealer", password: "password1" });
  await updateUser(await admin(), u.id, { email: next });
  await expect(ctxFor(next, "password1")).resolves.toBeTruthy();
});
test("deleted user cannot log in and an existing session stops working", async () => {
  const email = `${uniq("x")}@example.com`.toLowerCase();
  const u = await createUser(await admin(), { fullName: "X", email, role: "dealer", password: "password1" });
  const live = await ctxFor(email, "password1");
  await deleteUser(await admin(), u.id);
  await expect(ctxFor(email, "password1")).rejects.toBeTruthy();
  expect((await live.db.from("orders").select("order_id")).data).toEqual([]);
});
test("admins cannot be edited, reset or deleted through the API", async () => {
  const a = await admin(); const other = await ctxFor("admin2@example.com", "localpass123");
  await expect(deleteUser(a, other.user.id)).rejects.toMatchObject({ status: 403 });
  await expect(resetUserPassword(a, other.user.id, "password1")).rejects.toMatchObject({ status: 403 });
});
test("details over 200 characters are rejected", async () => {
  await expect(createUser(await admin(), { fullName: "X", email: `${uniq("y")}@example.com`.toLowerCase(), role: "dealer", details: "x".repeat(201), password: "password1" })).rejects.toBeTruthy();
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:int -- users` → FAIL.
- [ ] **Step 3: Implement the service, repo and three route files** (writes through `adminClient()` after the service's admin check; reads through `ctx.db`).
- [ ] **Step 4: Run test to verify it passes** — `npm run test:int -- users` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/users src/app/api/users tests/backend/users.test.ts
git commit -m "feat: salesmen and dealers API with soft delete and password reset"
```
---
#### Task 12: Salesmen and Dealers screens
**Files:**
- Create: `src/frontend/api-client/users.ts`, `src/frontend/components/admin/{UserForm,UserList}.tsx`, `src/frontend/screens/admin/{SalesmenScreen,DealersScreen}.tsx`, `src/app/admin/salesmen/page.tsx`, `src/app/admin/dealers/page.tsx`
- Test: `tests/unit/frontend/user-screens.test.tsx`
**Interfaces:**
- Produces: `UserForm({role, user?, onSaved})` fields Full name*, Email*, Details (optional, placeholder “Firm or phone, e.g. Sharma Traders, 98765 43210”), Password* (create only); `UserList({role})` columns Name (Avatar + name), Email, Details, Orders (link to `/admin/orders?placedBy=<id>`), actions Edit / Reset password / Delete (ConfirmDialog with spec text). `DealersScreen` and `SalesmenScreen` are the same component with `role`.
- [ ] **Step 1: Write the failing test**
```tsx
test("create form requires name, email and an 8+ character password; details optional", async () => {
  const post = vi.fn(); vi.stubGlobal("fetch", post);
  renderWithProviders(<UserForm role="dealer" onSaved={() => {}} />);
  await userEvent.click(screen.getByRole("button", { name: "Add dealer" }));
  expect(post).not.toHaveBeenCalled();
  expect(screen.getAllByText(/required|at least 8/i).length).toBeGreaterThanOrEqual(3);
});
test("order count links to the filtered orders list", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ users: [{ id: "u1", fullName: "Anita Shah", email: "a@x.in", role: "salesman", details: null, orderCount: 24, createdAt: "2026-11-01T00:00:00Z" }] }))));
  renderWithProviders(<UserList role="salesman" />);
  expect(await screen.findByRole("link", { name: "24" })).toHaveAttribute("href", "/admin/orders?placedBy=u1");
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:unit -- user-screens` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run test and check by hand** — PASS; add, edit, reset password and delete a dealer in the browser; the deleted dealer can't log in.
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app/admin tests/unit/frontend/user-screens.test.tsx
git commit -m "feat: salesmen and dealers admin tabs"
```
---
#### Task 13: Admin tool and production seed scripts
**Files:**
- Create: `src/backend/users/adminAccounts.ts`, `scripts/admin.ts`, `scripts/seed-production.ts`, `data/catalog.example.csv`
- Test: `tests/backend/admin-accounts.test.ts`
**Interfaces:**
- Produces: `addAdmin(input: { fullName: string; email: string; password: string }): Promise<{ id: string }>`; `resetAdminPassword(email: string, password: string): Promise<void>`; `deleteAdmin(email: string): Promise<void>` (throws `Error("Cannot delete the last admin")` when only one non-deleted admin remains); `loadCatalogCsv(csv: string): { type: CatalogType; name: string; sortOrder: number }[]`.
- Scripts: `npm run admin -- add|reset-password|delete` (prompts with `node:readline/promises`, hides password input, reads `.env.local` or `.env.production.local` chosen by `--prod`); `npm run seed:prod` (asks for 2 admins, creates the settings row if missing, loads `data/catalog.csv`, skips existing items).
- [ ] **Step 1: Write the failing test**
```ts
import { addAdmin, deleteAdmin, resetAdminPassword, loadCatalogCsv } from "@backend/users/adminAccounts";
import { ctxFor, uniq } from "../setup/db";
test("add, reset and delete an admin", async () => {
  const email = `${uniq("adm")}@example.com`.toLowerCase();
  await addAdmin({ fullName: "Temp Admin", email, password: "password1" });
  await resetAdminPassword(email, "password2");
  expect((await ctxFor(email, "password2")).user.role).toBe("admin");
  await deleteAdmin(email);
  await expect(ctxFor(email, "password2")).rejects.toBeTruthy();
});
test("csv parsing", () => expect(loadCatalogCsv("type,name,sort_order\nshade, Ivory White ,0\npack_size,4 L,2\n")).toEqual([
  { type: "shade", name: "Ivory White", sortOrder: 0 }, { type: "pack_size", name: "4 L", sortOrder: 2 }]));
```
(The “last admin” rule is covered by a unit test that stubs the admin count; never delete seeded admins in integration tests.)
- [ ] **Step 2: Run test to verify it fails** — `npm run test:int -- admin-accounts` → FAIL.
- [ ] **Step 3: Implement the functions and both scripts; add scripts `"admin": "tsx scripts/admin.ts"`, `"seed:prod": "tsx scripts/seed-production.ts"`.**
- [ ] **Step 4: Run test and the script by hand** — PASS; `npm run admin -- add` against local creates an admin you can log in with.
- [ ] **Step 5: Commit**
```bash
git add src/backend/users/adminAccounts.ts scripts data tests/backend/admin-accounts.test.ts package.json
git commit -m "feat: admin account tool and production seed script"
```
---
#### Task 14: Orders backend: create, list, get, summary (API #8–11)
**Files:**
- Create: `src/backend/orders/{orders.service,orders.repo}.ts`, `src/app/api/orders/route.ts`, `src/app/api/orders/summary/route.ts`, `src/app/api/orders/[orderId]/route.ts`
- Test: `tests/backend/orders.test.ts`
**Interfaces:**
- Produces: `createOrder(ctx, input: NewOrderInput): Promise<{ orderId: string; status: "created"; createdAt: string }>` (calls `create_order`; `42501` → 403; `item_unavailable` → 400 `item_unavailable` with message `‘<name>’ is no longer available. Choose again.` naming the first missing item found by re-checking the catalogue); `listOrders(ctx, q: OrderListQuery): Promise<OrderListPage>` (`placedBy` ignored for non-admins; `search` matches order ID prefix case-insensitively, and for admins also placed-by name via a users lookup; newest first; `firstProduct` = product of the lowest `position`); `getOrder(ctx, orderId): Promise<OrderDetail>` (404 `not_found` when RLS hides it; `whatsapp` field only for admins); `orderSummary(ctx, now = new Date()): Promise<OrderSummary>` (`order_status_counts()` + count of orders with `created_at >= istDayStartUtc(first day of IST month)`).
- `POST /api/orders` returns 201 and is the place Task 21 adds `after(() => notifyNewOrder(orderId))`.
- Produces (test helper, add to `tests/setup/db.ts`): `makeOrder(): Promise<{ orderId: string; ctx: Ctx }>` (new dealer + fresh catalogue items + one order with 2 lines); `insertOrderAt(createdAtIso: string): Promise<string>` (admin insert with an explicit `created_at`, for date-boundary tests).
- [ ] **Step 1: Write the failing test**
```ts
import { createTestUser, ctxFor, addCatalog } from "../setup/db";
import { createOrder, listOrders, getOrder, orderSummary } from "@backend/orders/orders.service";
async function dealerWithCatalog() {
  const u = await createTestUser("dealer"); const ctx = await ctxFor(u.email, u.password);
  const [p1, p2, s, z] = await Promise.all([addCatalog("product"), addCatalog("product"), addCatalog("shade"), addCatalog("pack_size")]);
  return { ctx, p1, p2, s, z };
}
test("create ignores spoofed fields and lists with first product and counts", async () => {
  const { ctx, p1, p2, s, z } = await dealerWithCatalog();
  const r = await createOrder(ctx, { deliveryType: "transport", remark: "Fri", items: [
    { product: p1.name, shade: s.name, packSize: z.name, quantity: 10 },
    { product: p2.name, shade: s.name, packSize: z.name, quantity: 5 },
    { product: p1.name, shade: s.name, packSize: z.name, quantity: 1 } ] });
  expect(r.status).toBe("created");
  const page = await listOrders(ctx, { page: 1, pageSize: 20 });
  expect(page.orders[0]).toMatchObject({ orderId: r.orderId, firstProduct: p1.name, productCount: 2, itemCount: 3 });
});
test("another dealer's order is 404", async () => {
  const a = await dealerWithCatalog(); const b = await dealerWithCatalog();
  const { orderId } = await createOrder(a.ctx, { deliveryType: "direct_delivery", items: [{ product: a.p1.name, shade: a.s.name, packSize: a.z.name, quantity: 1 }] });
  await expect(getOrder(b.ctx, orderId)).rejects.toMatchObject({ status: 404 });
});
test("unavailable item names the item", async () => {
  const { ctx, p1, z } = await dealerWithCatalog();
  await expect(createOrder(ctx, { deliveryType: "transport", items: [{ product: p1.name, shade: "No Such Shade", packSize: z.name, quantity: 1 }] }))
    .rejects.toMatchObject({ status: 400, code: "item_unavailable", message: expect.stringContaining("No Such Shade") });
});
test("summary is per dealer and counts the IST month", async () => {
  const { ctx, p1, s, z } = await dealerWithCatalog();
  await createOrder(ctx, { deliveryType: "transport", items: [{ product: p1.name, shade: s.name, packSize: z.name, quantity: 1 }] });
  const sum = await orderSummary(ctx);
  expect(sum).toMatchObject({ total: 1, thisMonth: 1, counts: expect.objectContaining({ created: 1 }) });
  const later = await orderSummary(ctx, new Date(Date.now() + 40 * 864e5));
  expect(later.thisMonth).toBe(0);
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:int -- orders` → FAIL.
- [ ] **Step 3: Implement the service, repo and three route files.**
- [ ] **Step 4: Run test to verify it passes** — `npm run test:int -- orders` → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/orders src/app/api/orders tests/backend/orders.test.ts
git commit -m "feat: orders API for create, list, details and summary"
```
---
#### Task 15: Single-order Excel download (API #27)
**Files:**
- Create: `src/backend/export/excelExport.ts`, `src/app/api/orders/[orderId]/export/route.ts`
- Test: `tests/unit/backend/excel-order.test.ts`
**Interfaces:**
- Consumes: `getOrder` (Task 14).
- Produces: `safeCell(v: string): string` (prefixes `'` when the text starts with `=`, `+`, `-` or `@`); `buildOrderWorkbook(order: OrderDetail): Promise<Buffer>` (sheet `Order`: rows Order ID, Date (IST), Placed by, Type, Details, Delivery, Remark, Status, Status last changed; blank row; header Product | Shade | Pack size | Quantity; one row per item); `xlsxResponse(buf: Buffer, filename: string): Response` (correct content type + `Content-Disposition: attachment; filename="ORD-7K3F9Q.xlsx"`).
- [ ] **Step 1: Write the failing test**
```ts
import ExcelJS from "exceljs";
import { buildOrderWorkbook } from "@backend/export/excelExport";
const order = { orderId: "ORD-7K3F9Q", createdAt: "2026-11-13T04:45:00Z", status: "created", deliveryType: "transport", remark: "=HYPERLINK(\"x\")",
  placedBy: { id: "u", fullName: "Ramesh Patel", role: "dealer", details: "Sharma Traders" }, statusChangedAt: null, statusChangedBy: null,
  items: [{ product: "Interior Emulsion", shade: "Ivory White", packSize: "4 L", quantity: 10 }] } as const;
test("order workbook has details and item rows, formulas neutralised", async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildOrderWorkbook(order as never));
  const ws = wb.getWorksheet("Order")!;
  const values = ws.getSheetValues().flat().filter(Boolean).map(String);
  expect(values).toContain("ORD-7K3F9Q"); expect(values).toContain("13 Nov 2026, 10:15 am"); expect(values).toContain("Ivory White");
  const remark = ws.getRows(1, ws.rowCount)!.find(r => r.getCell(1).value === "Remark")!.getCell(2);
  expect(remark.type).not.toBe(ExcelJS.ValueType.Formula); expect(String(remark.value).startsWith("'=")).toBe(true);
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:unit -- excel-order` → FAIL.
- [ ] **Step 3: Implement `excelExport.ts` (order part) and the route (auth `user`; uses `getOrder`, so others' orders are 404).**
- [ ] **Step 4: Run test to verify it passes** — PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/export src/app/api/orders tests/unit/backend/excel-order.test.ts
git commit -m "feat: download a single order as Excel"
```
---
#### Task 16: New order screen
**Files:**
- Create: `src/frontend/api-client/orders.ts`, `src/frontend/hooks/useOrderDraft.ts`, `src/frontend/components/orders/order-form/{OrderForm,ProductBlock,ShadeLine,ReviewStep}.tsx`, `src/frontend/screens/dealer/NewOrderScreen.tsx`, `src/app/(dealer)/orders/new/page.tsx`
- Test: `tests/unit/frontend/new-order.test.tsx`
**Interfaces:**
- Consumes: API #5, #8; `SearchSelect`, `ChoiceChips`, `QuantityStepper`, `SummaryBar` (Tasks 3–4); `newOrderSchema` (Task 2).
- Produces: `useOrderDraft(userId: string): { draft: OrderFormValues | null; save(v: OrderFormValues): void; clear(): void }` (localStorage key `order-draft:<userId>`, try/catch around storage); `OrderFormValues = { products: { product: string|null; lines: { shade: string|null; packSize: string|null; quantity: number }[] }[]; deliveryType: DeliveryType|null; remark: string }`; `toNewOrderInput(v: OrderFormValues): NewOrderInput` (flattens products → items in entry order).
- Behaviour from spec §7.2-C: 2-step indicator; product card; editing line expanded, others collapsed (“Sky Blue   1 L × 24”); pack size and delivery as `ChoiceChips`; summary bar “N products / N shades, N packs” + yellow Review; review step grouped by product with Edit / yellow Submit order; success screen with View order / New order; `item_unavailable` message shown at the top of the form.
- [ ] **Step 1: Write the failing tests**
```tsx
test("cannot delete the last product or last shade line", async () => {
  renderNewOrder();
  expect(screen.getByRole("button", { name: "Remove product 1" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Remove shade 1" })).toBeDisabled();
});
test("review groups by product and submit sends flattened items once", async () => {
  const fetchMock = mockCatalogAndCreate(); // returns catalog for GET, {orderId:"ORD-7K3F9Q"} for POST after a 50 ms delay
  renderNewOrder();
  await fillLine({ product: "Interior Emulsion", shade: "Ivory White", size: "4 L", qty: 10 });
  await userEvent.click(screen.getByRole("button", { name: "Add a shade" }));
  await fillLine({ shade: "Sky Blue", size: "1 L", qty: 24 }, 2);
  await userEvent.click(screen.getByRole("radio", { name: "Transport" }));
  expect(screen.getByText("1 product")).toBeInTheDocument(); expect(screen.getByText("2 shades, 34 packs")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Review" }));
  const submit = screen.getByRole("button", { name: "Submit order" });
  await userEvent.dblClick(submit);
  expect(fetchMock.mock.calls.filter(([, i]) => i?.method === "POST")).toHaveLength(1);
  expect(JSON.parse(fetchMock.mock.calls.find(([, i]) => i?.method === "POST")![1]!.body as string).items).toHaveLength(2);
  expect(await screen.findByText("Order ORD-7K3F9Q placed")).toBeInTheDocument();
});
test("a half-filled order survives a reload and is cleared after submit", async () => {
  const { unmount } = renderNewOrder();
  await fillLine({ product: "Interior Emulsion", shade: "Ivory White", size: "4 L", qty: 7 });
  unmount(); renderNewOrder();
  expect(screen.getByRole("combobox", { name: "Shade" })).toHaveValue("Ivory White");
  expect(screen.getByRole("spinbutton", { name: "Packs" })).toHaveValue(7);
});
test("missing delivery shows an error and does not move to review", async () => {
  renderNewOrder();
  await fillLine({ product: "Interior Emulsion", shade: "Ivory White", size: "4 L", qty: 1 });
  await userEvent.click(screen.getByRole("button", { name: "Review" }));
  expect(screen.getByText("Choose a delivery option")).toBeInTheDocument();
});
```
(`renderNewOrder`, `fillLine`, `mockCatalogAndCreate` live in the same test file.)
- [ ] **Step 2: Run tests to verify they fail** — `npm run test:unit -- new-order` → FAIL.
- [ ] **Step 3: Implement with React Hook Form (`useFieldArray` for products and lines) + `zodResolver(newOrderSchema)` on `toNewOrderInput(values)`; save the draft on every change (debounced 300 ms); clear it after a 201.**
- [ ] **Step 4: Run tests and check on a phone-sized window** — PASS; in Chrome device mode (375 × 812) place an order as `dealer1`.
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app tests/unit/frontend/new-order.test.tsx
git commit -m "feat: new order screen with review step and saved draft"
```
---
#### Task 17: Dealer All orders and Order details screens
**Files:**
- Create: `src/frontend/hooks/{useOrders,useOrderSummary}.ts`, `src/frontend/components/orders/{OrderCard,OrderFilters,OrderItemsTable}.tsx`, `src/frontend/screens/dealer/{MyOrdersScreen,OrderDetailScreen}.tsx`, `src/app/(dealer)/orders/page.tsx`, `src/app/(dealer)/orders/[orderId]/page.tsx`
- Test: `tests/unit/frontend/dealer-orders.test.tsx`
**Interfaces:**
- Consumes: API #9, #10, #11, #27; `StatusTrack`, `StatusPill`, `Stat`, `summarizeProducts`, `groupItemsByProduct`, `apiDownload`.
- Produces: `OrderCard({order: OrderListItem, href})`; `OrderItemsTable({items})` (grouped, “10 × 4 L”); `OrderDetailScreen({orderId, admin?: boolean})` reused by Task 19 (admin adds StatusChanger and WhatsApp row via props/slots).
- [ ] **Step 1: Write the failing test**
```tsx
test("header shows greeting, details and the two quick numbers", async () => {
  mockApi({ "/api/me": { id: "u", email: "r@x.in", fullName: "Ramesh Patel", role: "dealer", details: "Sharma Traders" },
            "/api/orders/summary": { total: 14, thisMonth: 12, counts: { created: 2, confirmed: 0, in_production: 1, in_transit: 3, delivered: 0, completed: 8, cancelled: 0 } },
            "/api/orders?page=1&pageSize=20": { orders: [{ orderId: "ORD-7K3F9Q", createdAt: "2026-11-13T04:45:00Z", status: "in_transit", placedBy: { id: "u", fullName: "Ramesh Patel", role: "dealer" }, firstProduct: "Interior Emulsion", productCount: 2, itemCount: 3 }], page: 1, pageSize: 20, total: 1 } });
  renderWithProviders(<MyOrdersScreen />);
  expect(await screen.findByText("Ramesh Patel")).toBeInTheDocument();
  expect(screen.getByText("Sharma Traders")).toBeInTheDocument();
  expect(screen.getByText("orders this month").previousSibling).toHaveTextContent("12");
  expect(screen.getByText("on the way").previousSibling).toHaveTextContent("3");
  expect(screen.getByText("Interior Emulsion and 1 more")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /ORD-7K3F9Q/ })).toHaveAttribute("href", "/orders/ORD-7K3F9Q");
});
test("details groups items and offers the Excel download", async () => {
  mockApi({ "/api/orders/ORD-7K3F9Q": { orderId: "ORD-7K3F9Q", createdAt: "2026-11-13T04:45:00Z", status: "created", deliveryType: "transport", remark: null,
    placedBy: { id: "u", fullName: "Ramesh Patel", role: "dealer", details: null }, statusChangedAt: null, statusChangedBy: null,
    items: [{ product: "A", shade: "S1", packSize: "4 L", quantity: 10 }, { product: "B", shade: "S2", packSize: "1 L", quantity: 1 }, { product: "A", shade: "S3", packSize: "1 L", quantity: 24 }] } });
  renderWithProviders(<OrderDetailScreen orderId="ORD-7K3F9Q" />);
  const groups = await screen.findAllByRole("table");
  expect(groups).toHaveLength(2); expect(within(groups[0]).getByText("24 × 1 L")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Download (Excel)" })).toBeInTheDocument();
});
```
- [ ] **Step 2: Run test to verify it fails** — `npm run test:unit -- dealer-orders` → FAIL.
- [ ] **Step 3: Implement (search by order ID + status filter in the URL; “Load more”; refetch on focus; empty state copy from spec).**
- [ ] **Step 4: Run test and check by hand** — PASS; as `dealer1`, the order from Task 16 appears with its track and downloads as `ORD-….xlsx`.
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app tests/unit/frontend/dealer-orders.test.tsx
git commit -m "feat: dealer orders list with progress track and order details"
```
---
#### Task 18: Status change backend (API #12)
**Files:**
- Modify: `src/backend/orders/orders.service.ts`
- Create: `src/app/api/orders/[orderId]/status/route.ts`
- Test: `tests/backend/status-change.test.ts`
**Interfaces:**
- Produces: `changeStatus(ctx: Ctx, orderId: string, status: OrderStatus): Promise<{ orderId: string; status: OrderStatus; statusChangedAt: string }>` (admin only; sets `status_changed_at = now()`, `status_changed_by = ctx.user.id`; any status allowed incl. going back; 404 if missing).
- [ ] **Step 1: Write the failing test**
```ts
test("admin changes status, including going back; who/when recorded", async () => {
  const admin = await ctxFor("admin1@example.com", "localpass123");
  const { orderId } = await makeOrder(); // helper creating a dealer order (as in Task 14)
  await changeStatus(admin, orderId, "in_transit");
  const back = await changeStatus(admin, orderId, "confirmed");
  const d = await getOrder(admin, orderId);
  expect(d).toMatchObject({ status: "confirmed", statusChangedBy: { id: admin.user.id } }); expect(back.statusChangedAt).toBeTruthy();
});
test("dealers cannot change status; bad status is 400", async () => {
  const { orderId, ctx } = await makeOrder();
  await expect(changeStatus(ctx, orderId, "completed")).rejects.toMatchObject({ status: 403 });
  await expect(changeStatus(await ctxFor("admin1@example.com", "localpass123"), orderId, "shipped" as never)).rejects.toMatchObject({ status: 400 });
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the service function and route (auth `admin`, body `statusChangeSchema`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/orders src/app/api/orders tests/backend/status-change.test.ts
git commit -m "feat: admin status change API"
```
---
#### Task 19: Admin orders dashboard and admin order details
**Files:**
- Create: `src/frontend/components/orders/StatusChanger.tsx`, `src/frontend/screens/admin/{AdminOrdersScreen,AdminOrderDetailScreen}.tsx`, `src/app/admin/orders/page.tsx`, `src/app/admin/orders/[orderId]/page.tsx`
- Test: `tests/unit/frontend/admin-orders.test.tsx`
**Interfaces:**
- Consumes: API #9, #10, #11, #12, #13 (people filter), #27; `PipelineBar`, `Band`, `DataList`, `Avatar`, `OrderDetailScreen` (Task 17).
- Behaviour from spec §7.3-A/B: yellow Band only when `counts.created > 0` (“N new orders waiting to be confirmed”, Review now → `?status=created`); pipeline labels with counts and “All N”, tap = filter; filters in URL (`status`, `placedBy`, `search`); people dropdown lists salesmen + dealers grouped (deleted users marked “deleted”: list from `GET /api/users` plus distinct placed-by of returned orders); table columns Order, Placed by, Date, Status — no shades column; Excel button calls `/api/export` (Task 22 adds the endpoint; until then the button is hidden behind `features.dataExport = false` in `src/frontend/lib/features.ts`).
- [ ] **Step 1: Write the failing test**
```tsx
test("band appears only with created orders and filters to them", async () => {
  mockAdminApis({ counts: { created: 4, confirmed: 2, in_production: 5, in_transit: 3, delivered: 1, completed: 20, cancelled: 1 } });
  const { router } = renderWithProviders(<AdminOrdersScreen />);
  expect(await screen.findByText("4 new orders waiting to be confirmed")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Review now" }));
  expect(router.replace).toHaveBeenCalledWith(expect.stringContaining("status=created"));
});
test("no band when nothing is waiting", async () => {
  mockAdminApis({ counts: { created: 0, confirmed: 0, in_production: 0, in_transit: 0, delivered: 0, completed: 1, cancelled: 0 } });
  renderWithProviders(<AdminOrdersScreen />);
  await screen.findByText("All 1");
  expect(screen.queryByText(/waiting to be confirmed/)).toBeNull();
});
test("status changer saves the chosen status", async () => {
  const fetchMock = mockOrderDetail("created");
  renderWithProviders(<AdminOrderDetailScreen orderId="ORD-7K3F9Q" />);
  await userEvent.selectOptions(await screen.findByLabelText("Change status"), "in_production");
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(fetchMock).toHaveBeenCalledWith("/api/orders/ORD-7K3F9Q/status", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ status: "in_production" }) }));
  expect(await screen.findByText("Status updated")).toBeInTheDocument();
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; check by hand at 1280 px and 375 px.
- [ ] **Step 5: Commit**
```bash
git add src/frontend src/app tests/unit/frontend/admin-orders.test.tsx
git commit -m "feat: admin orders dashboard with pipeline and status changes"
```
---
#### Task 20: Notifications (API #18–19), bell and screen
**Files:**
- Create: `src/backend/notifications/inbox.service.ts`, `src/app/api/notifications/route.ts`, `src/app/api/notifications/seen/route.ts`, `src/frontend/api-client/notifications.ts`, `src/frontend/hooks/useNotifications.ts`, `src/frontend/components/admin/NotificationList.tsx`, `src/frontend/screens/admin/NotificationsScreen.tsx`, `src/app/admin/notifications/page.tsx`
- Modify: `SideNav`/`MenuDrawer` (bell count)
- Test: `tests/backend/inbox.test.ts`, `tests/unit/frontend/notifications.test.tsx`
**Interfaces:**
- Produces: `getInbox(ctx: Ctx, now = new Date()): Promise<Inbox>` (admin only; items from the last 30 days: every new order + each order's latest status change made by someone other than `ctx.user`; newest first; max 100; `unread = at > notifications_seen_at`; `unreadCount`); `markSeen(ctx: Ctx, now = new Date()): Promise<void>` (adminClient update of `ctx.user`'s `notifications_seen_at`). `useNotifications()` polls every 60 s while the document is visible.
- [ ] **Step 1: Write the failing tests**
```ts
test("new orders and the other admin's status changes appear; own changes don't", async () => {
  const a1 = await ctxFor("admin1@example.com", "localpass123"); const a2 = await ctxFor("admin2@example.com", "localpass123");
  await markSeen(a1);
  const { orderId } = await makeOrder();
  await changeStatus(a2, orderId, "confirmed");
  const { orderId: other } = await makeOrder();
  await changeStatus(a1, other, "confirmed");
  const inbox = await getInbox(a1);
  expect(inbox.items.filter(i => i.unread).map(i => [i.type, i.orderId])).toEqual(expect.arrayContaining([["new_order", orderId], ["status_changed", orderId], ["new_order", other]]));
  expect(inbox.items.some(i => i.type === "status_changed" && i.orderId === other)).toBe(false);
  await markSeen(a1);
  expect((await getInbox(a1)).unreadCount).toBe(0);
});
test("dealers cannot read notifications", async () => {
  await expect(getInbox(await ctxFor("dealer1@example.com", "localpass123"))).rejects.toMatchObject({ status: 403 });
});
```
```tsx
test("opening the tab marks everything as read", async () => {
  const fetchMock = mockInbox({ unreadCount: 2 });
  renderWithProviders(<NotificationsScreen />);
  await screen.findByText(/New order ORD-/);
  expect(fetchMock).toHaveBeenCalledWith("/api/notifications/seen", expect.objectContaining({ method: "POST" }));
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit**
```bash
git add src/backend/notifications src/app src/frontend tests
git commit -m "feat: admin notifications with unread bell"
```
---
#### Task 21: Web push (API #22–23) and new-order notifications
**Files:**
- Create: `src/backend/notifications/{push,notifyNewOrder,timeout}.ts`, `src/app/api/push/subscribe/route.ts`, `public/sw.js` (push + `notificationclick`), `src/frontend/pwa/{registerServiceWorker,enablePush}.ts`, `src/frontend/components/admin/PushToggle.tsx`, `src/frontend/screens/admin/SettingsScreen.tsx` (phone notifications section only), `src/app/admin/settings/page.tsx`
- Modify: `src/app/api/orders/route.ts` (after the 201, `after(() => notifyNewOrder(orderId))`)
- Test: `tests/unit/backend/notify.test.ts`, `tests/backend/push-devices.test.ts`
**Interfaces:**
- Produces: `withTimeout<T>(p: Promise<T>, ms: number): Promise<T>` (rejects with `Error("timeout")`); `addPushDevice(ctx: Ctx, sub: PushSubscriptionJSON): Promise<void>` / `removePushDevice(ctx: Ctx, endpoint: string): Promise<void>` (admin only; dedupe by endpoint); `sendPushToAdmins(payload: PushPayload, deps?: { send?: typeof webpush.sendNotification }): Promise<{ sent: number; removed: number }>` (removes subscriptions answering 404/410); `notifyNewOrder(orderId: string, deps?: NotifyDeps): Promise<void>` where `NotifyDeps = { loadOrder(id): Promise<OrderDetail>; sendPush(p: PushPayload): Promise<unknown>; sendWhatsApp?(orderId: string): Promise<unknown> }` — runs both with `Promise.allSettled` + `withTimeout(…, 5000)`, never throws, logs failures. `PushPayload = { title: string; body: string; url: string }` with title `New order ORD-…`, body `From Ramesh Patel (Dealer), 2 products`, url `/admin/orders/ORD-…`.
- [ ] **Step 1: Write the failing tests**
```ts
// tests/unit/backend/notify.test.ts
import { notifyNewOrder } from "@backend/notifications/notifyNewOrder";
import { sendPushToAdmins } from "@backend/notifications/push";
const order = { orderId: "ORD-7K3F9Q", placedBy: { fullName: "Ramesh Patel", role: "dealer" }, items: [{ product: "A" }, { product: "B" }] } as never;
test("payload text", async () => {
  const sendPush = vi.fn().mockResolvedValue(undefined);
  await notifyNewOrder("ORD-7K3F9Q", { loadOrder: async () => order, sendPush });
  expect(sendPush).toHaveBeenCalledWith({ title: "New order ORD-7K3F9Q", body: "From Ramesh Patel (Dealer), 2 products", url: "/admin/orders/ORD-7K3F9Q" });
});
test("never throws and gives up after 5 seconds", async () => {
  vi.useFakeTimers();
  const p = notifyNewOrder("ORD-7K3F9Q", { loadOrder: async () => order, sendPush: () => new Promise(() => {}), sendWhatsApp: async () => { throw new Error("down"); } });
  await vi.advanceTimersByTimeAsync(5001);
  await expect(p).resolves.toBeUndefined();
  vi.useRealTimers();
});
```
```ts
// tests/backend/push-devices.test.ts
test("expired subscriptions are removed", async () => {
  const admin = await ctxFor("admin1@example.com", "localpass123");
  await addPushDevice(admin, { endpoint: "https://push.example/gone", keys: { p256dh: "k", auth: "a" } });
  const send = vi.fn().mockRejectedValue(Object.assign(new Error("Gone"), { statusCode: 410 }));
  expect((await sendPushToAdmins({ title: "t", body: "b", url: "/" }, { send })).removed).toBeGreaterThanOrEqual(1);
  const { data } = await adminClient().from("users").select("push_devices").eq("id", admin.user.id).single();
  expect(JSON.stringify(data!.push_devices)).not.toContain("push.example/gone");
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (VAPID details from `getEnv()`; `sw.js` shows `title`/`body` and opens `url` on click). **Step 4: Run** → PASS; then in desktop Chrome on localhost: Settings → “Enable on this phone”, place an order as `dealer1` in another browser profile → notification appears and opens the order.
- [ ] **Step 5: Commit**
```bash
git add src public/sw.js tests
git commit -m "feat: phone notifications to admins for new orders"
```
---
#### Task 22: Data export (API #24)
**Files:**
- Modify: `src/backend/export/excelExport.ts`, `src/frontend/lib/features.ts` (`dataExport = true`), `SettingsScreen.tsx` (Export data section), `AdminOrdersScreen.tsx` (Excel button visible)
- Create: `src/app/api/export/route.ts`
- Test: `tests/backend/export.test.ts`
**Interfaces:**
- Produces: `getExportData(ctx: Ctx, range: { from?: string; to?: string }): Promise<ExportData>` (admin only; `from`/`to` are `YYYY-MM-DD` IST days via `istDayStartUtc`, `to` inclusive); `buildDataExportWorkbook(d: ExportData): Promise<Buffer>` with sheets `Orders`, `Salesmen & Dealers`, `Catalogue` and the exact columns of spec §14.2 #24; every text cell through `safeCell`. Filename `order-app-export-YYYY-MM-DD.xlsx` (IST date).
- [ ] **Step 1: Write the failing test**
```ts
test("three sheets, no secrets, IST date filter", async () => {
  const admin = await ctxFor("admin1@example.com", "localpass123");
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildDataExportWorkbook(await getExportData(admin, {})));
  expect(wb.worksheets.map(w => w.name)).toEqual(["Orders", "Salesmen & Dealers", "Catalogue"]);
  const headers = (wb.getWorksheet("Salesmen & Dealers")!.getRow(1).values as string[]).filter(Boolean);
  expect(headers).toEqual(["Name", "Email", "Type", "Details", "Created", "Deleted on"]);
  expect(JSON.stringify(headers)).not.toMatch(/password/i);
});
test("an order at 00:30 IST on 14 Nov is inside from=2026-11-14", async () => {
  const id = await insertOrderAt("2026-11-13T19:00:00Z"); // helper: adminClient insert with explicit created_at
  const admin = await ctxFor("admin1@example.com", "localpass123");
  expect((await getExportData(admin, { from: "2026-11-14", to: "2026-11-14" })).orders.map(o => o.orderId)).toContain(id);
  expect((await getExportData(admin, { from: "2026-11-13", to: "2026-11-13" })).orders.map(o => o.orderId)).not.toContain(id);
});
test("dealers are refused", async () => {
  await expect(getExportData(await ctxFor("dealer1@example.com", "localpass123"), {})).rejects.toMatchObject({ status: 403 });
});
test("formula-looking details stay text", async () => {
  const u = await createTestUser("dealer", { details: "=1+1" });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await buildDataExportWorkbook(await getExportData(await ctxFor("admin1@example.com", "localpass123"), {})));
  const row = wb.getWorksheet("Salesmen & Dealers")!.getRows(2, 500)!.find(r => r.getCell(2).value === u.email)!;
  expect(row.getCell(4).type).not.toBe(ExcelJS.ValueType.Formula);
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; download from the Orders screen and open in Excel/Google Sheets.
- [ ] **Step 5: Commit**
```bash
git add src tests/backend/export.test.ts
git commit -m "feat: export all data to Excel"
```
---
#### Task 23: Install to home screen and offline page
**Files:**
- Create: `public/manifest.webmanifest`, `public/icons/{icon-192.png,icon-512.png,maskable-512.png,apple-touch-icon.png}` (simple placeholder icon: Prussian-blue square with a white “O”, replaceable by the owner's logo), `public/offline.html` (self-contained static page with its own `<style>` block using the theme's colours: the documented exception), `src/frontend/pwa/{InstallButton,IosInstallBanner}.tsx`, `src/frontend/pwa/install.ts`
- Modify: `public/sw.js` (navigation fallback to `/offline.html`), `src/app/layout.tsx` (manifest link, `theme_color` meta, Apple meta tags), shells (place InstallButton/IosInstallBanner)
- Test: `tests/unit/frontend/install.test.ts`
**Interfaces:**
- Produces: `shouldShowIosBanner(ua: string, standalone: boolean, dismissed: boolean): boolean` (true only for iPhone/iPad Safari, not standalone, not dismissed); `shouldShowInstallButton(promptAvailable: boolean, standalone: boolean): boolean`.
- [ ] **Step 1: Write the failing test**
```ts
const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const chromeIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
test("iOS banner only in Safari, not installed, not dismissed", () => {
  expect(shouldShowIosBanner(safari, false, false)).toBe(true);
  expect(shouldShowIosBanner(safari, true, false)).toBe(false);
  expect(shouldShowIosBanner(safari, false, true)).toBe(false);
  expect(shouldShowIosBanner(chromeIos, false, false)).toBe(false);
});
test("install button needs the browser prompt and not installed", () => {
  expect(shouldShowInstallButton(true, false)).toBe(true);
  expect(shouldShowInstallButton(true, true)).toBe(false);
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS; Chrome DevTools → Application → Manifest shows no errors and “Installable”; with network offline, a page navigation shows `offline.html`.
- [ ] **Step 5: Commit**
```bash
git add public src tests/unit/frontend/install.test.ts
git commit -m "feat: installable app with offline page"
```
---
#### Task 24: Security hardening, security suite and CI
**Files:**
- Modify: `next.config.ts` (headers for all routes: `Content-Security-Policy` with nonce-free policy `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` — Next.js inline bootstrap scripts need `'unsafe-inline'` unless nonces are added; `Strict-Transport-Security: max-age=63072000; includeSubDomains`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy: camera=(), microphone=(), geolocation=()`)
- Create: `tests/security/{dealer-isolation,admin-only,spoofing,deleted-user,no-keys-in-browser-bundle}.test.ts`, `.github/workflows/ci.yml`, `.github/dependabot.yml`
- Test: the files above
**Interfaces:**
- Consumes: every service from Tasks 7–22.
- [ ] **Step 1: Write the security tests** (spec §15 list), e.g.
```ts
// tests/security/dealer-isolation.test.ts
test("dealer1 cannot list, read or download dealer2's orders", async () => {
  const d1 = await ctxFor("dealer1@example.com", "localpass123"); const d2 = await ctxFor("dealer2@example.com", "localpass123");
  const { orders } = await listOrders(d2, { page: 1, pageSize: 50 });
  const theirs = orders[0].orderId;
  expect((await listOrders(d1, { page: 1, pageSize: 200, placedBy: d2.user.id })).orders.map(o => o.orderId)).not.toContain(theirs);
  await expect(getOrder(d1, theirs)).rejects.toMatchObject({ status: 404 });
});
// tests/security/no-keys-in-browser-bundle.test.ts (runs after `npm run build`)
test("client bundle has no secret names", async () => {
  const files = await glob(".next/static/**/*.js");
  for (const f of files) expect(await readFile(f, "utf8")).not.toMatch(/SUPABASE_SECRET_KEY|SUPABASE_PUBLISHABLE_KEY|VAPID_PRIVATE_KEY|META_APP_SECRET|WHATSAPP_TOKEN/);
});
```
Plus `admin-only` (dealer gets 403 from `changeStatus`, `addCatalogItem`, `createUser`, `getInbox`, `getExportData`), `spoofing` (POST body with `placedBy`, `status`, `orderId` → stored order has the session user, `created`, a generated ID), `deleted-user` (fresh login refused; existing session gets nothing from `listOrders`).
- [ ] **Step 2: Run** `npm run test:security` → the new tests run; fix anything that fails in the owning service, not in the test.
- [ ] **Step 3: Add headers, CI and Dependabot.** `ci.yml` on PR and push to `main`: checkout → setup-node (LTS, npm cache) → `npm ci` → `npm run lint` → `npm run typecheck` → `supabase/setup-cli@v1` → `supabase start` → `supabase db reset` → write `.env.local` from `supabase status -o env` → `npm run test:unit` → `npm run test:int` → `npm run build` → `npm run test:security` → `npm audit --audit-level=high`. Dependabot: npm weekly, GitHub Actions monthly.
- [ ] **Step 4: Verify headers** — `npm run build && npm start`, then `curl -sI http://localhost:3000/login` shows all five headers; the app still loads with no CSP errors in the console.
- [ ] **Step 5: Commit**
```bash
git add next.config.ts tests/security .github
git commit -m "chore: security headers, security test suite and CI"
```
---
#### Task 25: End-to-end tests
**Files:**
- Create: `playwright.config.ts`, `tests/e2e/order-flow.spec.ts`
- Test: same
**Interfaces:**
- Consumes: the whole app with local Supabase and seed users.
- [ ] **Step 1: Write the E2E test**
```ts
test("dealer orders, admin confirms, dealer sees the new status", async ({ browser }) => {
  const dealer = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  await login(dealer, "dealer1@example.com");
  await dealer.getByRole("link", { name: "New order" }).click();
  await chooseLine(dealer, { product: "Interior Emulsion", shade: "Ivory White", size: "4 L", qty: "10" });
  await dealer.getByRole("radio", { name: "Transport" }).click();
  await dealer.getByRole("button", { name: "Review" }).click();
  await dealer.getByRole("button", { name: "Submit order" }).click();
  const orderId = (await dealer.getByText(/^Order ORD-[A-Z0-9]{6} placed$/).textContent())!.split(" ")[1];
  const admin = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await login(admin, "admin1@example.com");
  await expect(admin.getByText(/new orders? waiting to be confirmed/)).toBeVisible();
  await admin.getByRole("link", { name: orderId }).click();
  await admin.getByLabel("Change status").selectOption("confirmed");
  await admin.getByRole("button", { name: "Save" }).click();
  await dealer.goto(`/orders/${orderId}`);
  await expect(dealer.getByText("Confirmed").first()).toBeVisible();
});
```
(Seed must contain “Interior Emulsion”, “Ivory White” and “4 L”.)
- [ ] **Step 2: Run** `npx playwright install chromium && npm run db:reset && npx playwright test` → PASS (`webServer: { command: "npm run dev", url: "http://localhost:3000", reuseExistingServer: true }`). Add `"test:e2e": "playwright test"`.
- [ ] **Step 3: Commit**
```bash
git add playwright.config.ts tests/e2e package.json
git commit -m "test: end-to-end order flow"
```
---
#### Task 26: Production go-live (without WhatsApp)
**Files:**
- Create: `vercel.json` (`{ "regions": ["bom1"], "git": { "deploymentEnabled": { "main": true, "*": false } } }`)
- Modify: `README.md` (local setup §16.1, production setup §16.2, admin tool, Excel export habit, how to upgrade to Vercel Pro)
Owner does the account steps; the engineer guides and verifies.
- [ ] **Step 1: Owner creates accounts** (2-step login on): GitHub (personal account, private repo), Supabase, Vercel (Hobby). Push the repo to GitHub.
- [ ] **Step 2: Supabase production** — project in Mumbai (`ap-south-1`); Auth: email provider on, sign-ups off, Site URL = Vercel URL. Then `npx supabase link --project-ref <ref> && npx supabase db push`. Owner fills `.env.production.local` (URL + secret key) and runs `npm run seed:prod` with real admin emails and `data/catalog.csv`.
- [ ] **Step 3: Vercel** — import repo, preset Next.js, production branch `main`, env vars (Production scope, secrets Sensitive): `APP_BASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `WHATSAPP_DRY_RUN=true`. Deploy.
- [ ] **Step 4: Verify on the live URL** — admin login; add a salesman; salesman places an order on an Android phone and an iPhone (both installed to the home screen); admin gets a phone notification and sees the yellow band; status change shows for the salesman; per-order and full Excel downloads open; `curl -sI https://<project>.vercel.app/login` shows the security headers.
- [ ] **Step 5: Go-live checklist (spec §16.2 step 8, without WhatsApp)** — security tests green in CI; free automated scan (OWASP ZAP baseline: `docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://<project>.vercel.app`) reviewed and findings fixed; 2-step login on all accounts; Vercel Hobby usage checked. Commit README/vercel.json:
```bash
git add vercel.json README.md && git commit -m "docs: production setup and go-live"
```
---
#### Task 27: WhatsApp settings (API #20–21), Settings section and banner
**Files:**
- Create: `src/backend/settings/settings.service.ts`, `src/backend/notifications/whatsapp/{phone,window}.ts`, `src/app/api/settings/route.ts`, `src/frontend/api-client/settings.ts`, `src/frontend/components/admin/WhatsAppSettings.tsx`, `src/frontend/components/admin/WhatsAppBanner.tsx`
- Modify: `src/shared/schemas/settings.ts`, `SettingsScreen.tsx`, `AdminShell.tsx` (banner on every admin screen)
- Test: `tests/unit/backend/whatsapp-phone-window.test.ts`, `tests/backend/settings.test.ts`
**Interfaces:**
- Produces: `normalizeIndianMobile(input: string): string | null` (`"98765 43210"`, `"+91-98765-43210"`, `"919876543210"`, `"09876543210"` → `"+919876543210"`; anything else → `null`); `sameNumber(a: string, b: string): boolean`; `WINDOW_MS = 23*3600e3 + 50*60e3`; `isWindowOpen(lastHiAt: Date | null, now: Date): boolean`; `windowOpenUntil(lastHiAt: Date | null): Date | null`; `getSettings(ctx, now = new Date()): Promise<SettingsView>`; `updateSettings(ctx, patch: { whatsappMode?, adminWhatsappNumber?, adminOptedIn? }): Promise<SettingsView>` (opt-in true sets `admin_opted_in_at = now`, false clears it; invalid number → 400 with field message “Enter a 10-digit Indian mobile number”).
- [ ] **Step 1: Write the failing tests**
```ts
test.each(["98765 43210", "+91-98765-43210", "919876543210", "09876543210", "+919876543210"])("normalises %s", v =>
  expect(normalizeIndianMobile(v)).toBe("+919876543210"));
test("rejects landlines and short numbers", () => { expect(normalizeIndianMobile("12345")).toBeNull(); expect(normalizeIndianMobile("+44 7700 900123")).toBeNull(); });
test("webhook style numbers match", () => expect(sameNumber("919876543210", "+919876543210")).toBe(true));
test("window is 23h50m", () => {
  const hi = new Date("2026-11-13T00:00:00Z");
  expect(isWindowOpen(hi, new Date(hi.getTime() + WINDOW_MS - 1))).toBe(true);
  expect(isWindowOpen(hi, new Date(hi.getTime() + WINDOW_MS))).toBe(false);
  expect(isWindowOpen(null, hi)).toBe(false);
});
```
```ts
test("admin saves a spaced number and opts in", async () => {
  const admin = await ctxFor("admin1@example.com", "localpass123");
  const v = await updateSettings(admin, { adminWhatsappNumber: "98765 43210", adminOptedIn: true, whatsappMode: "free_only" });
  expect(v).toMatchObject({ adminWhatsappNumber: "+919876543210", adminOptedIn: true, whatsappMode: "free_only" });
});
test("dealers cannot read settings", async () => {
  await expect(getSettings(await ctxFor("dealer1@example.com", "localpass123"))).rejects.toMatchObject({ status: 403 });
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** service, route (GET/PATCH, auth `admin`), Settings “WhatsApp alerts” section (mode radio with the “Always (paid)” warning, number, opt-in, health facts) and the banner (“WhatsApp paused: send ‘hi’ to the company number” when `waitingCount > 0`; “WhatsApp alerts are failing. See Settings.” when `lastFailure` is within 24 h). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit**
```bash
git add src tests
git commit -m "feat: WhatsApp settings and status banner"
```
---
#### Task 28: WhatsApp sending logic
**Files:**
- Create: `src/backend/notifications/whatsapp/{decision,messages,client,sender}.ts`
- Modify: `src/backend/notifications/notifyNewOrder.ts` (default deps add `sendWhatsApp: sendWhatsAppForOrder`), `src/backend/config/env.ts` (WhatsApp vars required when `WHATSAPP_DRY_RUN=false`)
- Test: `tests/unit/backend/whatsapp-decision.test.ts`, `tests/backend/whatsapp-sender.test.ts`
**Interfaces:**
- Produces (test helpers, `tests/setup/whatsapp.ts`): `setSettings(patch: Partial<SettingsRow>): Promise<void>`, `whatsappStatus(orderId): Promise<WhatsAppStatus>`, `whatsappRow(orderId): Promise<{ whatsapp_status; whatsapp_error; whatsapp_message_id }>`, `freeCounter(): Promise<{ month: string | null; count: number }>`, `markWaiting(ids: string[])`, `setMessageId(orderId, id)`, `lastHi(): Promise<string | null>`, `inbound(from: string, text: string)` and `statusEvent(messageId, status, error?)` (Meta-shaped webhook payloads). All use `adminClient()`.
- Produces: `decideWhatsApp(i: { mode: WhatsAppMode; optedIn: boolean; number: string | null; lastHiAt: Date | null; now: Date; freeUsedThisMonth: number }): "skip" | "send_text" | "queue" | "send_template"` (spec §8.3 branches 1–5, free limit 1000); `newOrderText(o: { orderId; placedByName; placedByRole; productCount; itemCount }, baseUrl: string): string` (exact lines from spec §8.3, with “2 products, 5 items”); `combinedText(orderIds: string[], baseUrl: string): string`; `createWhatsAppClient(env): { sendText(to, body): Promise<{ messageId: string }>; sendTemplate(to, name, params: string[]): Promise<{ messageId: string }> }` (dry run: `console.info` + `messageId: "dry-<uuid>"`); `sendWhatsAppForOrder(orderId: string, deps?: { client?; now?: Date }): Promise<void>` (reads settings/order with `adminClient()`, applies the decision, writes `whatsapp_status`/`whatsapp_message_id`/`whatsapp_error`, increments the free counter with `istMonthKey` reset).
- [ ] **Step 1: Write the failing tests**
```ts
const base = { mode: "free_only" as const, optedIn: true, number: "+919876543210", lastHiAt: new Date("2026-11-13T00:00:00Z"), now: new Date("2026-11-13T05:00:00Z"), freeUsedThisMonth: 0 };
test.each([
  [{ mode: "off" }, "skip"], [{ optedIn: false }, "skip"], [{ number: null }, "skip"],
  [{}, "send_text"],
  [{ lastHiAt: null }, "queue"], [{ freeUsedThisMonth: 1000 }, "queue"],
  [{ mode: "always", lastHiAt: null }, "send_template"],
  [{ mode: "always", freeUsedThisMonth: 1000 }, "send_template"],
])("decision %o → %s", (over, expected) => expect(decideWhatsApp({ ...base, ...over } as never)).toBe(expected));
test("message text", () => expect(newOrderText({ orderId: "ORD-7K3F9Q", placedByName: "Ramesh Patel", placedByRole: "dealer", productCount: 2, itemCount: 5 }, "https://x.app"))
  .toBe("🆕 New order ORD-7K3F9Q\nFrom: Ramesh Patel (Dealer)\n2 products, 5 items\nView: https://x.app/admin/orders/ORD-7K3F9Q"));
```
```ts
test("queued when the window is closed, sent when open, counter resets on a new IST month", async () => {
  await setSettings({ whatsapp_mode: "free_only", admin_whatsapp_number: "+919876543210", admin_opted_in_at: new Date().toISOString(), last_admin_hi_at: null, free_messages_month: "2026-10", free_messages_count: 999 });
  const client = { sendText: vi.fn().mockResolvedValue({ messageId: "m1" }), sendTemplate: vi.fn() };
  const { orderId } = await makeOrder();
  await sendWhatsAppForOrder(orderId, { client });
  expect(await whatsappStatus(orderId)).toBe("waiting");
  await setSettings({ last_admin_hi_at: new Date().toISOString() });
  const { orderId: second } = await makeOrder();
  await sendWhatsAppForOrder(second, { client });
  expect(await whatsappStatus(second)).toBe("sent");
  expect(await freeCounter()).toEqual({ month: istMonthKey(new Date()), count: 1 });
});
test("Meta errors are recorded as failed", async () => {
  await setSettings({ last_admin_hi_at: new Date().toISOString() });
  const client = { sendText: vi.fn().mockRejectedValue(new Error("(#131026) Message undeliverable")), sendTemplate: vi.fn() };
  const { orderId } = await makeOrder();
  await sendWhatsAppForOrder(orderId, { client });
  expect(await whatsappRow(orderId)).toMatchObject({ whatsapp_status: "failed", whatsapp_error: expect.stringContaining("131026") });
});
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (Graph API `POST https://graph.facebook.com/<current version>/<WHATSAPP_PHONE_NUMBER_ID>/messages`, bearer `WHATSAPP_TOKEN`; text `{ messaging_product: "whatsapp", to, type: "text", text: { body } }`; template `{ …, type: "template", template: { name: WHATSAPP_TEMPLATE_NAME, language: { code: "en" }, components: [{ type: "body", parameters } ] } }`). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit**
```bash
git add src tests
git commit -m "feat: WhatsApp new-order alerts with free-window logic"
```
---
#### Task 29: WhatsApp webhook (API #25–26) and simulate script
**Files:**
- Create: `src/backend/notifications/whatsapp/{signature,webhook}.ts`, `src/app/api/whatsapp/webhook/route.ts`, `scripts/simulate-whatsapp-hi.ts`
- Test: `tests/unit/backend/whatsapp-signature.test.ts`, `tests/backend/whatsapp-webhook.test.ts`, `tests/security/webhook-signature.test.ts`
**Interfaces:**
- Produces: `verifySignature(rawBody: string, header: string | null, secret: string): boolean` (`sha256=` + hex HMAC-SHA256, `timingSafeEqual`); `verifyChallenge(params: URLSearchParams, token: string): string | null`; `handleWebhookEvent(payload: unknown, deps?: { client?; now?: Date }): Promise<void>` (inbound `messages[].from` matching the admin number via `sameNumber` → set `last_admin_hi_at = now`, then send all `waiting` orders: one → `newOrderText`, several → `combinedText`, mark `sent` with the message id; other numbers ignored; `statuses[]` with `delivered`/`failed` → update the order whose `whatsapp_message_id` matches). Route: GET → challenge or 403; POST reads `await req.text()`, verifies the signature (401 if bad), parses, handles, returns 200 (route uses `withApi({ auth: "none", skipOriginCheck: true })`).
- [ ] **Step 1: Write the failing tests**
```ts
test("signature", () => {
  const body = '{"a":1}'; const sig = "sha256=" + createHmac("sha256", "s3cret").update(body).digest("hex");
  expect(verifySignature(body, sig, "s3cret")).toBe(true);
  expect(verifySignature(body, sig, "other")).toBe(false);
  expect(verifySignature(body, null, "s3cret")).toBe(false);
});
```
```ts
test("hi from the admin opens the window and sends waiting orders as one message", async () => {
  await setSettings({ whatsapp_mode: "free_only", admin_whatsapp_number: "+919876543210", admin_opted_in_at: new Date().toISOString(), last_admin_hi_at: null });
  const ids = [(await makeOrder()).orderId, (await makeOrder()).orderId, (await makeOrder()).orderId];
  await markWaiting(ids);
  const client = { sendText: vi.fn().mockResolvedValue({ messageId: "m9" }), sendTemplate: vi.fn() };
  await handleWebhookEvent(inbound("919876543210", "hi"), { client });
  expect(client.sendText).toHaveBeenCalledTimes(1);
  expect(client.sendText.mock.calls[0][1]).toContain("You have 3 new orders");
  for (const id of ids) expect(await whatsappStatus(id)).toBe("sent");
});
test("hi from any other number is ignored", async () => {
  await setSettings({ last_admin_hi_at: null });
  await handleWebhookEvent(inbound("919999999999", "hi"), { client: { sendText: vi.fn(), sendTemplate: vi.fn() } });
  expect(await lastHi()).toBeNull();
});
test("failed status callback marks the order", async () => {
  const { orderId } = await makeOrder(); await setMessageId(orderId, "wamid.X");
  await handleWebhookEvent(statusEvent("wamid.X", "failed", "131047 Re-engagement message"));
  expect(await whatsappRow(orderId)).toMatchObject({ whatsapp_status: "failed" });
});
```
Security test: POST to the route handler with a wrong signature → 401 and no settings change.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**, plus `scripts/simulate-whatsapp-hi.ts` (builds an inbound payload from the configured admin number, signs it with `META_APP_SECRET`, POSTs to `http://localhost:3000/api/whatsapp/webhook`; script `"simulate:hi": "tsx scripts/simulate-whatsapp-hi.ts"`). **Step 4: Run** → PASS; locally with `WHATSAPP_DRY_RUN=true`: place an order (logged as queued), run `npm run simulate:hi` → console shows the dry-run message.
- [ ] **Step 5: Commit**
```bash
git add src scripts tests package.json
git commit -m "feat: WhatsApp webhook for admin hi and delivery status"
```
---
#### Task 30: WhatsApp go-live
Owner does the Meta steps with guidance; the engineer verifies.
- [ ] **Step 1: Meta setup (spec §16.2 step 5)** — business portfolio → developer app → WhatsApp → add the company number (WhatsApp app deleted from it first) → verify code → system user + permanent token → webhook `https://<project>.vercel.app/api/whatsapp/webhook`, verify token = `WHATSAPP_VERIFY_TOKEN`, subscribe to `messages`.
- [ ] **Step 2: Vercel env** — add `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `META_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_TEMPLATE_NAME=new_order_alert`, set `WHATSAPP_DRY_RUN=false`; redeploy.
- [ ] **Step 3: First use** — admin: Settings → number + opt-in, mode Free only → sends “hi” to the company number → Settings shows “window open until …”.
- [ ] **Step 4: Verify** — salesman places an order → admin receives the WhatsApp message within seconds and it opens the order link; with the window closed (simulate by setting `last_admin_hi_at` back 25 h in Supabase), an order shows “waiting” and the banner appears; admin sends “hi” → the waiting alert arrives.
- [ ] **Step 5: Record** — update README (“WhatsApp: daily hi habit, how to switch to Always (paid)”) and commit:
```bash
git add README.md && git commit -m "docs: WhatsApp go-live notes"
```
Displaying pc-order-app.md.