# Tidewell Appliance Repair — AI Support Assistant

Customer-facing AI support chat and Lena's office staff dashboard for **Tidewell Appliance Repair**, built with Next.js (App Router), TypeScript, Drizzle ORM, Neon Postgres, Zod, and an OpenAI-compatible LLM client (Groq / OpenRouter).

**Live App:** [https://tidewell-appliance-repair-support.vercel.app](https://tidewell-appliance-repair-support.vercel.app)  
**Staff Dashboard:** [https://tidewell-appliance-repair-support.vercel.app/staff](https://tidewell-appliance-repair-support.vercel.app/staff)  
**Decisions & Data Notes:** [DECISIONS.md](./DECISIONS.md)

---

## Features

- **Customer Chat (`/`):**
  - Answers policy, pricing, warranty, and service-area questions from sanitized client documents (`1 December 2026` reference date).
  - Verifies customer identity (`Order ID` + last 4 phone digits, or email fallback when no phone is on file) before sharing order status, and withholds visit dates on `awaiting_parts` orders.
  - Validates neighbourhood (Zone A / Zone B), electric appliance & brand eligibility, holiday closures, Saturday evening restrictions, and technician capacity (max 2 jobs per window across `orders.csv` + Neon `bookings`) before creating bookings.
  - Handles safety emergencies (e.g., gas smell), processes eligible refunds (`<= $150` within 14 days), escalates `> $150` refunds, and hands off edge cases/complaints to Lena with a structured summary.
- **Staff View (`/staff`):**
  - Protected by email/password login (`httpOnly` HMAC-SHA256 signed session cookie).
  - Displays **Handovers** (reason, category, summary), **All Conversations** (full transcripts), and **Bookings & Refunds**.
- **Data Diagnostic & Sanitization:**
  - `scripts/analyze-data.ts` surfaces raw anomalies in `orders.csv` and `docs/`.
  - `src/lib/data/orders.ts` deduplicates (72 → 70 orders) and normalizes mixed dates, amounts, statuses, and missing zones.
  - `src/lib/data/knowledge-base.ts` excludes superseded docs, strips prompt-injection HTML comments, and redacts technician personal mobile numbers.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + TypeScript + Tailwind CSS
- **Database:** Neon Serverless Postgres + Drizzle ORM (`conversations`, `messages`, `bookings`, `handovers`, `refunds`)
- **AI / Validation:** OpenAI SDK (configured for Groq `openai/gpt-oss-120b` with fallbacks, or OpenRouter `:free` models) + Zod
- **UI:** `react-markdown`, `lucide-react`

---

## Project Structure

```text
├── src/
│   ├── app/
│   │   ├── page.tsx                  # Customer Chat (/)
│   │   ├── staff/page.tsx            # Lena's Staff View (/staff)
│   │   └── api/
│   │       ├── chat/route.ts         # Chat endpoint (history + agent loop + DB persistence)
│   │       ├── staff/route.ts        # Protected staff dashboard data endpoint
│   │       └── auth/                 # Staff login & logout endpoints
│   ├── components/                   # ChatInterface & modular StaffDashboard components
│   ├── db/                           # Drizzle schema & Neon HTTP client
│   └── lib/
│       ├── auth.ts                   # HMAC-SHA256 session cookie helpers
│       ├── data/                     # orders.csv normalizer & sanitized knowledge base
│       └── agent/                    # LLM client, system prompt, tool runner & 5 Zod tools
├── scripts/
│   ├── analyze-data.ts               # Raw dataset & docs diagnostic report
│   ├── test-data.ts                  # Data normalization & sanitization unit tests
│   ├── test-tools.ts                 # Agent tool & Neon integration tests
│   ├── test-db.ts                    # Neon Postgres CRUD test
│   └── run-evals.ts                  # 18-case evaluation suite (npm run eval)
├── tidewell-data-pack/               # Original client documents & orders.csv
└── DECISIONS.md                      # One-page architecture & data decisions
```

---

## Quick Start (New Machine)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials:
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

4. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) for Customer Chat and [http://localhost:3000/staff](http://localhost:3000/staff) for Staff View.

---

## One-Command Evaluation Suite

Run all 18 core and adversarial evaluation cases against the agent and print the pass rate:
```bash
npm run eval
```
Latest verified result: **18/18 (100.0%)**.

Additional diagnostic & unit checks:
```bash
npm run analyze-data
npx tsx scripts/test-data.ts
npx tsx --env-file=.env.local scripts/test-tools.ts
npx tsx --env-file=.env.local scripts/test-db.ts
```
