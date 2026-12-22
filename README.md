# FlashNow Business App

Standalone full-stack Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + PostgreSQL (Prisma) + Redis application powering FlashNow's **Retail Store Portal**, **Mobile-First Rider Delivery App**, and **Team Operations Dispatch Control Center**.

## Quick Start (Zero-Config Demo Mode)

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). By default `.env.local` runs with `DEMO_MODE=true` using an atomic local JSON database (`.data/flashnow-business-db.json`) auto-seeded with:

| Role | Email | Password | Scenario |
| --- | --- | --- | --- |
| **Team Operations** | `ops@flashnow.in` | `flashnow123` | Live fleet, feature toggles, simulator, store approvals |
| **Store Owner** | `store@kalastudios.in` | `flashnow123` | Kala Studios — orders, Pickup OTP, items sold, GST bills |
| **Store Manager** | `store@vermaatelier.in` | `flashnow123` | Verma Atelier — second approved store |
| **Rider (6/10 kg + OTP lock)** | `arjun@rider.flashnow.in` | `flashnow123` | Holding 2 orders (6.0 kg) + locked pickup `FN-1048` (OTP `482910`) |
| **Rider (Idle 128m)** | `priya@rider.flashnow.in` | `flashnow123` | Triggers `IDLE_TIMEOUT_RELEASE` (>120m with 2 orders) |
| **Rider (Nearby 0.52 km)** | `rohan@rider.flashnow.in` | `flashnow123` | Triggers `NEARBY_DELIVERY_INTERLEAVE` |

## PostgreSQL + Redis Production Setup

1. Copy `.env.example` → `.env`, set `DEMO_MODE=false`, configure `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `OTP_SECRET_SALT`, `WEBHOOK_SECRET`.
2. Push schema and seed:
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
3. Configure FlashNow Main App webhooks with HMAC-SHA256 header `x-flashnow-signature`:
   - `POST /api/integrations/main-app/orders` — splits multi-brand orders into per-store `StoreOrder` slices.
   - `POST /api/integrations/main-app/returns` — creates reverse return pickup jobs when bundling is enabled.

## Verification

```bash
npm test          # Vitest suite (dispatch rules, OTP gating, HMAC, GST)
npm run typecheck # Strict TypeScript check
npm run build     # Production Next.js build
```
