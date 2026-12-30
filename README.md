# Tidewell Appliance Repair — AI Support Assistant

Customer-facing AI support chat and Lena's office staff dashboard for **Tidewell Appliance Repair**, built with Next.js (App Router), TypeScript, Drizzle ORM, Neon Postgres, Zod, and OpenRouter.

## Features
- **Customer Chat (`/`):** Answers policy/pricing questions from sanitized client docs, verifies identity (`Order ID` + last 4 phone digits or email fallback) for order status, validates zone/appliance/holiday/technician capacity to book repairs, handles emergencies, processes/escalates refunds (`<= $150` vs. `> $150`), and hands off to Lena with a structured summary.
- **Staff View (`/staff`):** Protected by email/password login. Displays all conversation transcripts, handovers with reasons/summaries, created bookings, and refund requests.
- **Data Diagnostic & Normalization:** `scripts/analyze-data.ts` surfaces raw dataset anomalies; `src/lib/data/orders.ts` and `src/lib/data/knowledge-base.ts` clean `orders.csv` (72 → 70 orders) and sanitize `docs/` (stripping prompt injections and outdated files).

## Quick Start (New Machine)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your keys:
   ```bash
   cp .env.example .env.local
   ```
   Required variables:
   - `LLM_BASE_URL` (e.g. `https://api.groq.com/openai/v1` or `https://openrouter.ai/api/v1`)
   - `LLM_API_KEY` (Groq or OpenRouter API key)
   - `LLM_MODEL` (default: `openai/gpt-oss-120b`)
   - `DATABASE_URL` (Neon Postgres connection string)
   - `STAFF_EMAIL`, `STAFF_PASSWORD`, `AUTH_SECRET`

3. **Push database schema to Neon:**
   ```bash
   npx drizzle-kit push
   ```

4. **Run the app:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) for Customer Chat and [http://localhost:3000/staff](http://localhost:3000/staff) for Staff View.

## One-Command Evaluation Suite

Run all 18 core and adversarial evaluation cases against the live agent:
```bash
npm run eval
```

Optional diagnostic & unit checks:
```bash
npm run analyze-data
npx tsx scripts/test-data.ts
npx tsx --env-file=.env.local scripts/test-tools.ts
```
