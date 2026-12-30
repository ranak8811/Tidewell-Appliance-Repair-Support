import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";

export const OrderStatusSchema = z.enum([
  "completed",
  "scheduled",
  "in_progress",
  "cancelled",
  "awaiting_parts",
]);

export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const NormalizedOrderSchema = z.object({
  orderId: z.string(),
  customerName: z.string(),
  phone: z.string().nullable(),
  phoneLast4: z.string().nullable(),
  email: z.string().nullable(),
  address: z.string(),
  neighbourhood: z.string().nullable(),
  zone: z.enum(["A", "B"]).nullable(),
  appliance: z.string(),
  issue: z.string(),
  status: OrderStatusSchema,
  technician: z.string().nullable(),
  scheduledDate: z.string().nullable(), // YYYY-MM-DD
  timeWindow: z.string().nullable(), // 8:00-12:00 | 12:00-16:00 | 16:00-19:00
  totalAmountCents: z.number().int().nullable(),
  paid: z.boolean().nullable(),
  updatedAt: z.string(), // YYYY-MM-DD
  internalNotes: z.string().nullable(),
});

export type NormalizedOrder = z.infer<typeof NormalizedOrderSchema>;

const ZONE_BY_NEIGHBOURHOOD: Record<string, "A" | "B"> = {
  "harlow bay central": "A",
  eastgate: "A",
  "marlow heights": "A",
  pinecrest: "B",
  "old harbor": "B",
  fenwick: "B",
};

const TECHNICIAN_ALIASES: Record<string, string> = {
  "tom a.": "Tom Alvarez",
  "tom alvarez": "Tom Alvarez",
  "grace lin": "Grace Lin",
  dev: "Dev Patel",
  "dev patel": "Dev Patel",
  "sam okafor": "Sam Okafor",
};

const MONTHS: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function normalizeName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((part) =>
      part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : ""
    )
    .join(" ");
}

function normalizeStatus(raw: string): OrderStatus {
  const s = raw.trim().toLowerCase();
  if (s === "completed" || s === "done") return "completed";
  if (s === "scheduled") return "scheduled";
  if (s === "in-progress" || s === "in progress") return "in_progress";
  if (s === "canceled" || s === "cancelled") return "cancelled";
  if (s === "awaiting parts" || s === "awaiting_parts") return "awaiting_parts";
  throw new Error(`Unknown order status: ${raw}`);
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // MM/DD/YYYY
  const slashMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const [, mm, dd, yyyy] = slashMatch;
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  // "12 Nov 2026" or "2 Dec 2026"
  const dmyMatch = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
  if (dmyMatch) {
    const [, dd, mon, yyyy] = dmyMatch;
    const mm = MONTHS[mon.toLowerCase()];
    if (mm) return `${yyyy}-${mm}-${dd.padStart(2, "0")}`;
  }

  // "Sep 14, 2026"
  const mdyMatch = s.match(/^([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4})$/);
  if (mdyMatch) {
    const [, mon, dd, yyyy] = mdyMatch;
    const mm = MONTHS[mon.toLowerCase()];
    if (mm) return `${yyyy}-${mm}-${dd.padStart(2, "0")}`;
  }

  throw new Error(`Unrecognized date format: ${raw}`);
}

function normalizeTimeWindow(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (s === "8-12" || s === "8:00-12:00") return "8:00-12:00";
  if (s === "12-16" || s === "12:00-16:00") return "12:00-16:00";
  if (s === "16-19" || s === "16:00-19:00") return "16:00-19:00";
  return s;
}

function normalizeAmountCents(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  // Strip currency symbol and spaces; convert European comma decimal "178,00" -> "178.00"
  const cleaned = s.replace(/[$\s]/g, "").replace(",", ".");
  const num = Number.parseFloat(cleaned);
  if (Number.isNaN(num)) {
    throw new Error(`Invalid amount: ${raw}`);
  }
  return Math.round(num * 100);
}

function normalizePaid(raw: string): boolean | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s === "yes" || s === "y" || s === "true") return true;
  if (s === "no" || s === "n" || s === "false") return false;
  return null;
}

function extractNeighbourhood(address: string): string | null {
  const parts = address.split(",");
  if (parts.length < 2) return null;
  return parts[parts.length - 1].trim();
}

function normalizeZone(
  rawZone: string,
  neighbourhood: string | null
): "A" | "B" | null {
  const z = rawZone.trim().toUpperCase();
  if (z === "A" || z === "B") return z;
  if (neighbourhood) {
    return ZONE_BY_NEIGHBOURHOOD[neighbourhood.toLowerCase()] ?? null;
  }
  return null;
}

function normalizeTechnician(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  return TECHNICIAN_ALIASES[s.toLowerCase()] ?? s;
}

let cachedOrders: NormalizedOrder[] | null = null;

export function loadOrders(forceReload = false): NormalizedOrder[] {
  if (cachedOrders && !forceReload) {
    return cachedOrders;
  }

  const csvPath = path.join(process.cwd(), "tidewell-data-pack", "orders.csv");
  const content = fs.readFileSync(csvPath, "utf-8");

  const records = parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: false,
  }) as Record<string, string>[];

  const byId = new Map<string, NormalizedOrder>();

  for (const row of records) {
    const orderId = row.order_id.trim().toUpperCase();
    const phone = row.phone.trim() || null;
    const digits = phone ? phone.replace(/\D/g, "") : "";
    const phoneLast4 = digits.length >= 4 ? digits.slice(-4) : null;
    const email = row.email.trim().toLowerCase() || null;
    const address = row.address.trim();
    const neighbourhood = extractNeighbourhood(address);
    const updatedAt = normalizeDate(row.updated_at);
    if (!updatedAt) {
      throw new Error(`Missing updated_at for order ${orderId}`);
    }

    const normalized = NormalizedOrderSchema.parse({
      orderId,
      customerName: normalizeName(row.customer_name),
      phone,
      phoneLast4,
      email,
      address,
      neighbourhood,
      zone: normalizeZone(row.zone, neighbourhood),
      appliance: row.appliance.trim().toLowerCase(),
      issue: row.issue.trim(),
      status: normalizeStatus(row.status),
      technician: normalizeTechnician(row.technician),
      scheduledDate: normalizeDate(row.scheduled_date),
      timeWindow: normalizeTimeWindow(row.time_window),
      totalAmountCents: normalizeAmountCents(row.total_amount),
      paid: normalizePaid(row.paid),
      updatedAt,
      internalNotes: row.notes.trim() || null,
    });

    const existing = byId.get(orderId);
    if (!existing) {
      byId.set(orderId, normalized);
    } else {
      // Keep the row with the latest updatedAt; if tied, prefer completed
      if (
        normalized.updatedAt > existing.updatedAt ||
        (normalized.updatedAt === existing.updatedAt &&
          normalized.status === "completed" &&
          existing.status !== "completed")
      ) {
        byId.set(orderId, normalized);
      }
    }
  }

  cachedOrders = Array.from(byId.values());
  return cachedOrders;
}

export function getOrderById(orderId: string): NormalizedOrder | null {
  const target = orderId.trim().toUpperCase();
  return loadOrders().find((o) => o.orderId === target) ?? null;
}
