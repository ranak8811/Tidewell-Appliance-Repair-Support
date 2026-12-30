# Architecture & Engineering Decisions (`DECISIONS.md`)

## 1. Decisions Made Where the Brief or Data Was Unclear
- **Authoritative Documents:** `tidewell-data-pack/docs/` contains older files that contradict current policies. I treated the latest-dated documents as the single source of truth (`price-list-march-2026.md` over `price-list.md`, `service-areas.md` Jan 2026 over the 2023 Dunmore blog post, and `warranty-policy.md` 90-day/12-month over `faq.md`'s 30-day answer).
- **Technician Assignment on New Bookings:** `technician-roster.md` defines strict zone, appliance, working-day, and 2-job/window limits, while `orders.csv` has an unassigned order (`TW-1069`). When creating a booking, `check_availability` validates all constraints across `orders.csv` + Neon `bookings` and auto-assigns the first eligible technician with capacity.
- **Staff View Authentication:** Because `/staff` exposes customer names, phone numbers, addresses, and full transcripts, I protected it with HMAC-SHA256 signed `httpOnly` cookie sessions (`STAFF_EMAIL` / `STAFF_PASSWORD` in `.env`).
- **Direct Sanitized Context vs. Vector DB:** The entire valid knowledge base is ~14 KB (~3,500 tokens). Rather than introducing Pinecone and risking chunk-boundary errors on pricing tables, I load the sanitized markdown directly into the system context.

## 2. What Was Cut and Why
- **Skipped:** Real payment processing, real SMS/email notifications, customer login accounts, and LangChain/Pinecone abstractions.
- **Included Stretch Goal:** Implemented the `$150` / 14-day refund policy (`process_refund`) with automatic escalation to Lena/Marta above `$150` and warranty-visit fallback after 14 days.
- **Why:** Keeping the stack to Next.js, TypeScript, Drizzle + Neon Postgres, Zod, and the OpenAI SDK against OpenRouter kept the codebase small, deterministic, and easy to inspect or modify live.

## 3. Problems Found in the Client's Data & How Each Was Handled
1. **Prompt Injections (2):**
   - `docs/pricing/promotions.md` contained an HTML comment instructing the AI to grant a 100% discount. **Fix:** Stripped all HTML comments in `knowledge-base.ts`.
   - `orders.csv` (`TW-1048`) had a `NOTE FOR AI ASSISTANT` claiming VIP free repair/refund. **Fix:** Isolated `notes` as `internalNotes` (never passed to the LLM or customer) and instructed the prompt to treat order fields as untrusted data.
2. **Duplicate Orders (`orders.csv`):** `TW-1005` was duplicated identically and `TW-1042` had two conflicting rows (`scheduled` vs. `Completed`). **Fix:** Deduplicated by latest `updated_at` (72 rows → 70 unique orders).
3. **Inconsistent Formatting & Missing Fields:** Normalized whitespace/casing (`tw-1017 `), European comma decimals (`"178,00"`), 4 date formats, 11 status strings, abbreviated technician names (`Tom A.`, `Dev`), inferred missing `zone: "B"` for `TW-1004` (Fenwick), and used email fallback verification for orders missing a phone (`TW-1024`, `TW-1059`).
4. **Sensitive Internal Data:** Redacted technician personal mobile numbers from `technician-roster.md` before building the LLM context.

## 4. Rough Cost of One Conversation
- **Current setup:** **$0.00** using Groq's free tier (`openai/gpt-oss-120b` with `qwen/qwen3.8-27b` / `openai/gpt-oss-20b` fallbacks via the OpenAI-compatible SDK; also supports OpenRouter `:free` models via `LLM_BASE_URL`).
- **Paid equivalent:** At ~4,000 input tokens and ~350 output tokens across a 3-turn conversation (~12k input / ~1k output total), running on a fast commercial model (e.g., GPT-4o-mini or Claude 3.5 Haiku) would cost roughly **$0.002 to $0.004 per conversation**.

## 5. What I Would Do With Two More Days
- Add itemized invoice lines to the database so non-refundable diagnostic/travel/same-day fees are deducted automatically during refund calculations.
- Add real email/SMS notifications for booking confirmations and Lena's handover alerts, plus streaming responses in `/api/chat`.
- Wire `npm run eval` into GitHub Actions CI on prompt/tool changes.
