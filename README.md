# জান, কিছু খাবা? — with backend, admin panel, products, promo codes & finance dashboard

A small full-stack demo: customer-facing "will you eat something" site with a
food menu and mock bKash-style payment, plus a real backend and a full admin
panel to manage products, promo codes, orders, and see finance analytics.

## What's inside

```
food-order-app/
├── server.js            ← the backend (plain Node.js, zero npm packages needed)
├── data/
│   ├── orders.json      ← every order gets saved here automatically
│   ├── products.json    ← your menu — edited live from the admin panel
│   └── promos.json      ← your promo codes — edited live from the admin panel
└── public/
    ├── index.html        ← customer site (question → menu → payment)
    ├── style.css
    ├── script.js
    ├── admin.html        ← admin login + dashboard (orders / products / promos / finance)
    ├── admin.css
    └── admin.js
```

## How to run it

You need [Node.js](https://nodejs.org) installed (v16+ is fine, no other
packages needed — nothing to `npm install`).

```bash
cd food-order-app
node server.js
```

You'll see:

```
💗 Jaan Kichu Khaba server running
   Storefront:  http://localhost:3000
   Admin panel: http://localhost:3000/admin
   Admin login: ishtiak / 123456
```

- Open **http://localhost:3000** — this is the site your customers use.
- Open **http://localhost:3000/admin** — this is your admin panel.

## Admin login

Default credentials (please change them before going live):

- **ID:** `ishtiak`
- **Password:** `123456`

To change them, set environment variables before starting the server:

```bash
ADMIN_USER=myshopname ADMIN_PASS=a-strong-password node server.js
```

## What's new in the admin panel

The dashboard now has four tabs:

### 📦 অর্ডার (Orders)
Same as before — every order with time, food, phone (masked), transaction ID,
and status. Now also shows the subtotal, discount applied, and final total
per order.

### 🍽️ প্রোডাক্ট (Products)
- Add new menu items (emoji + name + price).
- Edit any price directly in the table — just type a new number and click
  away, it saves instantly.
- Turn an item on/off (inactive items disappear from the customer menu but
  stay in your records).
- Delete an item entirely.
- The customer-facing menu on the storefront now loads live from this list,
  so changes here show up immediately for customers.

### 🏷️ প্রোমো কোড (Promo Codes)
Create discount codes with:
- **Type**: percentage off (e.g. 20%) or a flat amount off (e.g. ৳50).
- **Minimum order** (optional) — code only works above a certain subtotal.
- **Maximum discount cap** (optional) — useful to cap a "20% off" code at,
  say, ৳100 so it doesn't get too generous on big orders.
- **Max uses** (optional) — the code stops working after N redemptions.
- **Expiry date** (optional).
- Toggle active/inactive, or delete any code.
- Usage count updates automatically every time a customer successfully uses
  the code at checkout.

On the customer side, there's now a promo code box on the payment screen.
Customers can type a code, see the discount and updated total instantly, then
pay the discounted amount. The order that lands in your Orders tab shows the
subtotal, discount, code used, and final total.

### 📊 ফাইন্যান্স (Finance)
A finance summary computed live from your real order data:
- Net revenue, total discounts given, average order value
- Revenue today / this week / this month
- A 7-day revenue bar chart
- Top-selling products by revenue
- Promo code performance (uses + total discount given per code)

All of this recalculates automatically — there's nothing to configure.

## Important notes

- **This is a demo payment flow**, styled like bKash but not actually
  connected to bKash. No real money moves. To take real payments you'd need
  bKash's actual merchant API credentials wired into `server.js`
  server-side — that part can't be faked, since it requires a real merchant
  account.
- Orders, products, and promo codes are stored in plain JSON files under
  `data/` — perfectly fine for a small shop, but if this ever needs to
  handle serious volume, swap that for a real database (e.g. SQLite or
  Postgres).
- The admin session token is stored in the browser's `sessionStorage`, so
  logging out or closing the tab clears it. Sessions also auto-expire after
  4 hours server-side.
- Discount math and promo validation (expiry, usage limits, minimum order)
  are enforced **server-side**, not just in the browser, so customers can't
  bypass them by editing the page.

## Deploying this online

This is a plain Node.js app with no build step, so it runs on almost any
Node host. A few pointers:

1. **Pick a host** — e.g. Render, Railway, Fly.io, a small VPS (DigitalOcean/
   Linode), or any server that can run `node server.js` and keep it alive
   (most of these platforms handle that for you; on a bare VPS use something
   like `pm2` so it restarts automatically).
2. **Set your real admin credentials** as environment variables
   (`ADMIN_USER`, `ADMIN_PASS`) — don't leave the defaults in place.
3. **Put it behind HTTPS.** Most hosts above give you HTTPS automatically. On
   a bare VPS, put Nginx or Caddy in front of it as a reverse proxy.
4. **Persist the `data/` folder.** Make sure your host doesn't wipe the
   filesystem on redeploy (some serverless/container platforms do) — orders,
   products, and promo codes live there as JSON files. If your host has an
   ephemeral filesystem, you'll want to point `DATA_DIR` at a persistent disk
   or migrate to a real database.
5. **Set `PORT`** if your host requires a specific port — the app already
   reads `process.env.PORT`.
