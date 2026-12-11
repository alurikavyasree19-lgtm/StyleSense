# StyleSense — AI-Powered Smart Fashion E-Commerce Platform

**Tagline:** *Fashion That Fits Your Style.*

StyleSense is a full-stack, editorial fashion e-commerce platform built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Express**, **node:sqlite**, and **Google Gemini AI (`@google/genai`)**. It brings together a curated multi-department storefront (`Women`, `Men`, `Kids`, `Footwear`, `Accessories`), AI-assisted fit & styling tools, an atomic INR (`₹`) checkout engine, a full-featured **Admin Console**, and a dedicated **Delivery Partner Portal**.

---

## Key Features

### Customer Storefront & AI Experience
- **Editorial Full-Width Storefront (`/`, `/shop`):** Multi-department browsing across Women, Girls, Men, Kids, Footwear, and Accessories with dynamic filters, discount badges, color swatches, quick-view modals, and wishlist persistence.
- **AI Size Recommender (`SizeRecommenderModal`):** Body-measurement grading across `XS`–`XXL` using chest, waist, hip, height, weight, and fit preference.
- **StyleSense AI Stylist (`ChatbotWidget`):** Context-aware fashion assistant powered by `@google/genai` (`GEMINI_API_KEY`) returning live validated product cards from the catalog, with deterministic offline fallback.
- **Atelier Style Preview (`StylePreviewPage`):** Interactive fit comparison (`Fitted`, `Regular`, `Loose`) with body-type avatars, garment selector, and optional customer photo preview.
- **Visual Search (`VisualSearchModal`):** Upload or match garment aesthetics against the live catalog.
- **Orders & Live Dispatch Tracking (`/orders`):** 5-stage shipment milestone progress bar, assigned delivery partner card, and atomic order cancellation.

### Admin Dashboard (`/admin`)
- **Analytics & KPIs:** Total Customers, Total Products, Total Orders, Pending Orders, Completed Deliveries, Cancelled Orders, Total Revenue, Active Delivery Partners, and a Recharts Received Orders & Sales Revenue chart.
- **Product Management:** Create, edit, and delete products; upload multiple product images; configure catalogs (`Men`, `Women`, `Kids`, `Footwear`, `Accessories`), sizes (`XS`, `S`, `M`, `L`, `XL`, `XXL`), color swatches, stock quantity, discount percentages, and product availability.
- **Delivery Partner Management:** Full partner onboarding and fleet operations:
  - Add & edit partners (name, phone, email, password, Login ID, profile photo upload/URL, address, service area, vehicle type, active/inactive status).
  - Admin actions: activate/deactivate, delete, inspect partner profile & on-time rate, assign & view partner orders, and update 5-stage delivery milestones.
- **Order & Coupon Controls:** Toggle Cash on Delivery (COD), manage coupon rules, and update order dispatch status.

### Delivery Partner Portal (`/partner`)
- Dedicated courier login using partner email or Login ID (`DP-XXXXX`) and password.
- View assigned deliveries, customer shipping details, and update delivery milestones (`Order Confirmed` → `Packed at Atelier` → `Picked Up by Courier` → `Out for Delivery` → `Delivered`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide React, Recharts |
| **Backend** | Node.js, Express 4 (`server.ts`), TSX |
| **Database** | Embedded `node:sqlite` (`stylesense.db`) with transactional checkout & migrations |
| **Authentication** | HMAC-SHA256 HttpOnly cookie + Bearer session tokens, `scrypt` salted password hashing |
| **AI SDK** | `@google/genai` (`server/ai.ts`) with server-side rate limiting |

---

## Project Structure

```text
.
├── server.ts                  # Express server, API routes, Vite dev/static middleware
├── server/
│   ├── ai.ts                  # Gemini AI stylist, outfit pairing & visual search logic
│   ├── auth.ts                # scrypt password hashing & HMAC session tokens
│   ├── db.ts                  # SQLite schema, migrations & demo seed data
│   └── sizeRecommender.ts     # Garment size grading & fit calculation
├── src/
│   ├── App.tsx                # Client routing & layout shell
│   ├── components/            # Navbar, Footer, CartDrawer, AI Modals, Fit Mirror, Product Cards
│   ├── context/               # Auth, Store, Cart & Toast React contexts
│   ├── lib/                   # API client & formatting helpers
│   ├── pages/                 # Landing, Catalog, ProductDetail, StylePreview, Checkout, Orders, Admin, PartnerPortal
│   └── types/                   # Shared TypeScript interfaces
├── api/
│   └── index.mjs              # Bundled Vercel Serverless handler for /api/* routes
├── public/                    # Static public assets
├── .env.example               # Environment variable template
├── vercel.json                # Vercel Vite build, serverless function & SPA rewrite config
└── package.json
```

---

## Demo Accounts & Coupons

### Demo Accounts
| Role | Email / Login ID | Password |
| --- | --- | --- |
| **Customer** | `customer@stylesense.demo` | `CustomerDemo!2026` |
| **Admin** | `admin@stylesense.demo` | `AdminDemo!2026` |
| **Delivery Partner** | `bluedart@stylesense.demo` (or `DP-BLU02`) | `PartnerDemo!2026` |
| **Delivery Partner 2** | `delhivery@stylesense.demo` (or `DP-DEL01`) | `PartnerDemo!2026` |
| **Delivery Partner 3** | `whiteglove@stylesense.demo` (or `DP-WGL03`) | `PartnerDemo!2026` |

### Demo Promo Codes
- `WELCOME10` — 10% off
- `STYLE15` — 15% off orders above ₹2,500
- `ATELIER20` — 20% off orders above ₹5,000

### Payment Test Mode
- **Approved Test Card:** `4242 4242 4242 4242`
- **Simulated Decline:** `4000 0000 0000 0002`
- **Cash on Delivery (COD):** Configurable from the Admin Dashboard.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values before running locally or deploying:

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | For live AI | Google Gemini API key used server-side in `server/ai.ts` |
| `APP_URL` | Recommended | Public URL where the app is hosted |
| `PORT` | Optional | Server port (defaults to `3000`) |
| `JWT_SECRET` | Recommended in prod | Secret key for signing auth session tokens |
| `CLIENT_URL` | Optional | Allowed CORS origin for separated frontend/backend deploys |
| `MONGODB_URI` | Optional | Placeholder for external database integration |
| `PAYMENT_KEY_ID` / `PAYMENT_KEY_SECRET` | Optional | Payment gateway credentials |

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Start full-stack dev server (Express + Vite on http://localhost:3000)
npm run dev
```

### Build & Typecheck

```bash
npm run lint     # TypeScript check (tsc --noEmit)
npm run build    # Build production frontend assets into dist/
npm start        # Run production Node server (node server.ts)
```

---

## Pushing to Git (GitHub / GitLab)

If you haven't connected a remote repository yet, create an empty repository on GitHub/GitLab and run:

```bash
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

---

## Deploying to Vercel

1. **Push your repository to GitHub/GitLab** using the commands above.
2. Go to **[vercel.com/new](https://vercel.com/new)** and import your repository.
3. `vercel.json` and `api/index.mjs` are pre-configured with:
   - **Framework Preset:** `Vite` (`npm run build` → `dist/`)
   - **Node.js Runtime:** `22.x` (`engines.node` in `package.json`)
   - **Serverless API Routes:** `/api/*` handled by Express via `api/index.mjs` (including `/api/ai/chat`, `/api/products`, `/api/auth/*`, `/api/orders/*`, `/api/admin/*`, and `/api/partner/*`).
   - **SPA Routing Rewrites:** Routes non-`/api/*` paths to `/index.html`.
4. Add `GEMINI_API_KEY` (and `JWT_SECRET`) in **Vercel Project Settings → Environment Variables**.
5. Click **Deploy**.

> **Note on Serverless Database Persistence:**
> In Vercel serverless mode (`VERCEL=1`), embedded SQLite runs inside `/tmp/stylesense.db` so catalog browsing, AI Stylist, size recommendations, and demo checkout work out of the box without 404 or read-only filesystem errors. Because serverless `/tmp` storage is ephemeral across cold starts, use a persistent Node host (**Cloud Run**, **Render**, **Railway**) or connect a hosted database (PostgreSQL / MongoDB Atlas) for long-term multi-user writes.
