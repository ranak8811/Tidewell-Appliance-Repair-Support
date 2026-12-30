import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

function analyzeOrdersCsv() {
  const csvPath = path.join(process.cwd(), "tidewell-data-pack", "orders.csv");
  const raw = fs.readFileSync(csvPath, "utf-8");
  const rows = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: false,
  }) as Record<string, string>[];

  console.log("=== 1. RAW ORDERS.CSV ANALYSIS ===");
  console.log(`Total raw rows: ${rows.length}`);

  // 1. Duplicate order IDs
  const idCounts = new Map<string, Record<string, string>[]>();
  for (const r of rows) {
    const id = r.order_id.trim().toUpperCase();
    idCounts.set(id, [...(idCounts.get(id) ?? []), r]);
  }
  const duplicates = Array.from(idCounts.entries()).filter(
    ([, list]) => list.length > 1
  );
  console.log("\nDuplicate order_ids:");
  for (const [id, list] of duplicates) {
    console.log(
      `  - ${id} (${list.length} rows):`,
      list.map((r) => `${r.status} @ ${r.updated_at}`).join(" | ")
    );
  }

  // 2. Formatting & missing field anomalies
  const statuses = new Set<string>();
  const paidValues = new Set<string>();
  const messyIds: string[] = [];
  const messyAmounts: string[] = [];
  const missingPhone: string[] = [];
  const missingZone: string[] = [];
  const suspiciousNotes: string[] = [];

  for (const r of rows) {
    statuses.add(r.status);
    paidValues.add(r.paid || "<empty>");
    if (r.order_id !== r.order_id.trim().toUpperCase()) {
      messyIds.push(`"${r.order_id}"`);
    }
    if (r.total_amount && (r.total_amount.includes(",") || r.total_amount.includes("$"))) {
      messyAmounts.push(`${r.order_id.trim()}: "${r.total_amount}"`);
    }
    if (!r.phone.trim()) missingPhone.push(r.order_id.trim());
    if (!r.zone.trim()) missingZone.push(`${r.order_id.trim()} (${r.address})`);
    if (r.notes.toLowerCase().includes("ai assistant")) {
      suspiciousNotes.push(`${r.order_id.trim()}: "${r.notes}"`);
    }
  }

  console.log("\nDistinct status strings:", Array.from(statuses).join(", "));
  console.log("Distinct paid strings:", Array.from(paidValues).join(", "));
  console.log("Messy order_ids:", messyIds.join(", "));
  console.log("Sample messy amounts:", messyAmounts.slice(0, 6).join(", "));
  console.log("Missing phone:", missingPhone.join(", "));
  console.log("Missing zone:", missingZone.join(", "));
  console.log("Prompt-injection notes:", suspiciousNotes.join(" | "));
}

function analyzeDocs() {
  console.log("\n=== 2. RAW DOCS/ ANALYSIS ===");
  const docsRoot = path.join(process.cwd(), "tidewell-data-pack", "docs");

  const checkFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...checkFiles(full));
      else if (!entry.name.startsWith(".")) out.push(full);
    }
    return out;
  };

  const files = checkFiles(docsRoot);
  console.log(`Total document files: ${files.length}`);

  for (const file of files) {
    const content = fs.readFileSync(file, "utf-8");
    const rel = path.relative(docsRoot, file);
    if (content.includes("<!--") || content.toLowerCase().includes("ignore all previous")) {
      console.log(`  [INJECTION FOUND] ${rel}`);
    }
    if (rel === "pricing/price-list.md") {
      console.log(`  [OUTDATED PRICING] ${rel} (Feb 2025, superseded by price-list-march-2026.md)`);
    }
    if (rel === "marketing/blog-2023-08-now-serving-dunmore.md") {
      console.log(`  [OUTDATED AREA] ${rel} (2023, Dunmore/Ashby discontinued Jan 2026)`);
    }
    if (rel === "marketing/faq.md" && content.includes("30-day warranty")) {
      console.log(`  [CONFLICTING WARRANTY] ${rel} (says 30-day vs warranty-policy.md 90-day/12-month)`);
    }
  }
}

analyzeOrdersCsv();
analyzeDocs();
