# SkyBook Server Setup Guide

## Step 1 — Install Node.js
Download and install from https://nodejs.org (LTS version)

## Step 2 — Install dependencies
Open terminal/command prompt in this folder (d:\Future\Claude) and run:
```
npm install
```

## Step 3 — Configure Stripe (optional, for real payments)
Edit the `.env` file and replace:
```
STRIPE_SECRET_KEY=sk_test_YOUR_STRIPE_SECRET_KEY_HERE
```
with your real Stripe secret key from https://dashboard.stripe.com/test/apikeys

If you skip this, the site still works — just use "Demo Payment" button instead.

## Step 4 — Start the server
```
npm start
```
Or for auto-restart on changes:
```
npm run dev
```

## Step 5 — Open the website
Go to: http://localhost:3000/skybook_frontend.html

---

## What's new

### Real backend database (skybook.db)
- User accounts stored in SQLite database
- Same email cannot register twice on ANY device
- Login works from any device with correct email + password

### Real Stripe Payment
- Clicking "Pay & Confirm Booking" redirects to Stripe's secure checkout page
- After payment, booking is confirmed and saved
- Requires STRIPE_SECRET_KEY in .env

### Demo Payment
- Click "Demo Payment" to skip real payment
- Booking is saved with "DEMO TICKET" watermark
- Perfect for testing without a real card

---

## Files
- `server.js` — Backend server (Node.js + Express)
- `skybook.db` — SQLite database (auto-created on first run)
- `.env` — Configuration (Stripe key, JWT secret)
- `package.json` — Node.js dependencies
- `skybook_frontend.html` — The website
