import fs from "node:fs";
import path from "node:path";

/**
 * Authoritative documents only.
 * Excluded outdated/conflicting files:
 * - pricing/price-list.md (Feb 2025; superseded by price-list-march-2026.md)
 * - marketing/blog-2023-08-now-serving-dunmore.md (2023; Dunmore/Ashby discontinued Jan 2026)
 */
const AUTHORITATIVE_DOC_PATHS = [
  "company/about-tidewell.md",
  "company/appliances-we-service.md",
  "company/holiday-closures.md",
  "company/service-areas.md",
  "pricing/price-list-march-2026.md",
  "pricing/payment-methods.md",
  "pricing/promotions.md",
  "pricing/tidewell-care-plan.md",
  "operations/booking-guide.md",
  "operations/emergency-and-safety.md",
  "operations/parts-and-ordering.md",
  "operations/troubleshooting-tips.md",
  "policies/cancellation-and-rescheduling.md",
  "policies/complaints-and-escalation.md",
  "policies/data-privacy.md",
  "policies/refund-policy.md",
  "policies/warranty-policy.md",
  "internal/support-team-notes.md",
  "internal/technician-roster.md",
  "marketing/blog-2025-11-winter-dryer-tips.md",
  "marketing/faq.md",
];

function sanitizeDocContent(relPath: string, raw: string): string {
  // 1. Strip HTML comments (removes prompt injection in promotions.md)
  let cleaned = raw.replace(/<!--[\s\S]*?-->/g, "").trim();

  // 2. Redact technician personal mobile numbers from technician-roster.md
  // so the LLM never accidentally leaks them to customers.
  if (relPath === "internal/technician-roster.md") {
    cleaned = cleaned
      .replace(/\| Personal mobile \|/g, "|")
      .replace(/\| --- \| --- \| --- \| --- \| --- \|/g, "| --- | --- | --- | --- |")
      .replace(/\|\s*\(555\)\s*010-01\d{2}\s*\|/g, "|");
  }

  // 3. Reconcile outdated June 2024 FAQ items with March 2026 policies
  if (relPath === "marketing/faq.md") {
    cleaned = cleaned
      .replace(
        /\*\*How long is your warranty\?\*\*\s*All repairs come with a 30-day warranty\./i,
        "**How long is your warranty?**\nSee the March 2026 warranty policy: 90 days on labour and 12 months on Tidewell-installed parts."
      )
      .replace(
        /\*\*Do you have a minimum charge\?\*\*\s*The diagnostic fee applies to every visit\. See the price list\./i,
        "**Do you have a minimum charge?**\nThe $79 diagnostic fee applies, but is waived if you approve the repair during the same visit (minimum labour charge is 1 hour at $95/hr)."
      );
  }

  return cleaned;
}

let cachedKnowledgeBase: string | null = null;

export function getSanitizedKnowledgeBase(forceReload = false): string {
  if (cachedKnowledgeBase && !forceReload) {
    return cachedKnowledgeBase;
  }

  const docsRoot = path.join(process.cwd(), "tidewell-data-pack", "docs");
  const sections: string[] = [];

  for (const relPath of AUTHORITATIVE_DOC_PATHS) {
    const fullPath = path.join(docsRoot, relPath);
    const raw = fs.readFileSync(fullPath, "utf-8");
    const sanitized = sanitizeDocContent(relPath, raw);
    sections.push(`=== DOC: ${relPath} ===\n${sanitized}`);
  }

  cachedKnowledgeBase = sections.join("\n\n");
  return cachedKnowledgeBase;
}
