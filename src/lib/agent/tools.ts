import { z } from "zod";
import { eq } from "drizzle-orm";
import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { db } from "../../db";
import { bookings, conversations, handovers, refunds } from "../../db/schema";
import { getOrderById, loadOrders } from "../data/orders";
import { TODAY_DATE } from "./prompt";

const ZONE_A = new Set(["harlow bay central", "eastgate", "marlow heights"]);
const ZONE_B = new Set(["pinecrest", "old harbor", "fenwick"]);

const SUPPORTED_APPLIANCES = new Set([
  "washing machine",
  "washer",
  "dryer",
  "tumble dryer",
  "electric dryer",
  "clothes dryer",
  "dishwasher",
  "refrigerator",
  "fridge",
  "freezer",
  "electric oven",
  "oven",
  "electric stove",
  "electric cooktop",
  "cooktop",
  "built-in microwave",
]);

function normalizeTimeWindowInput(raw: string): "8:00-12:00" | "12:00-16:00" | "16:00-19:00" | null {
  const s = raw.trim().toLowerCase();
  if (s === "8:00-12:00" || s === "8-12" || s.includes("morning")) return "8:00-12:00";
  if (s === "12:00-16:00" || s === "12-16" || s.includes("afternoon")) return "12:00-16:00";
  if (s === "16:00-19:00" || s === "16-19" || s.includes("evening")) return "16:00-19:00";
  return null;
}

const UNSUPPORTED_BRANDS = new Set(["vellmar", "osterby"]);
const HOLIDAY_CLOSURES = new Set([
  "2026-12-24",
  "2026-12-25",
  "2026-12-26",
  "2027-01-01",
]);

interface TechSpec {
  name: string;
  zones: ("A" | "B")[];
  appliances: string[];
  workingDays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
}

const TECHNICIANS: TechSpec[] = [
  {
    name: "Tom Alvarez",
    zones: ["A"],
    appliances: ["washing machine", "washer", "dryer", "tumble dryer", "electric dryer", "clothes dryer", "dishwasher"],
    workingDays: [1, 2, 3, 4, 5],
  },
  {
    name: "Grace Lin",
    zones: ["A", "B"],
    appliances: ["refrigerator", "fridge", "freezer"],
    workingDays: [1, 2, 3, 4, 5, 6],
  },
  {
    name: "Dev Patel",
    zones: ["A", "B"],
    appliances: ["electric oven", "oven", "electric stove", "electric cooktop", "cooktop", "built-in microwave"],
    workingDays: [2, 3, 4, 5, 6],
  },
  {
    name: "Sam Okafor",
    zones: ["A", "B"],
    appliances: Array.from(SUPPORTED_APPLIANCES),
    workingDays: [1, 2, 3, 4],
  },
];

export const LookupOrderInput = z.object({
  orderId: z.string().min(1),
  verificationValue: z
    .string()
    .min(1)
    .describe("Last 4 digits of phone number, or email if no phone on file"),
});

export const CheckAvailabilityInput = z.object({
  neighbourhood: z.string().min(1),
  appliance: z.string().min(1),
  brand: z.string().min(1),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeWindow: z
    .string()
    .transform((val, ctx) => {
      const norm = normalizeTimeWindowInput(val);
      if (!norm) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Must be 8:00-12:00 (Morning), 12:00-16:00 (Afternoon), or 16:00-19:00 (Evening)",
        });
        return z.NEVER;
      }
      return norm;
    }),
});

export const CreateBookingInput = CheckAvailabilityInput.extend({
  customerName: z.string().min(2),
  phone: z.string().min(7),
  address: z.string().min(4),
  issue: z.string().min(2),
  isWarranty: z.boolean().optional().default(false),
  isSameDay: z.boolean().optional().default(false),
});

export const HandoverInput = z.object({
  customerName: z.string().optional(),
  reason: z.string().min(3),
  summary: z.string().min(5),
  category: z
    .enum([
      "human_requested",
      "complaint",
      "safety_or_damage",
      "legal_or_press",
      "refund_over_limit",
      "out_of_scope",
      "verification_failed",
      "general",
    ])
    .default("general"),
});

export const ProcessRefundInput = z.object({
  orderId: z.string().min(1),
  verificationValue: z.string().min(1),
  requestedAmountDollars: z.number().positive(),
  reason: z.string().min(3),
});

export async function executeLookupOrder(rawArgs: unknown) {
  const { orderId, verificationValue } = LookupOrderInput.parse(rawArgs);
  const order = getOrderById(orderId);
  if (!order) {
    return {
      verified: false,
      message: "Verification failed or order not found.",
    };
  }

  const v = verificationValue.trim().toLowerCase();
  const digits = v.replace(/\D/g, "");
  let verified = false;

  if (order.phoneLast4) {
    verified = digits.length >= 4 && digits.slice(-4) === order.phoneLast4;
  } else if (order.email) {
    verified = v === order.email.toLowerCase();
  }

  if (!verified) {
    return {
      verified: false,
      message: "Verification failed or order not found.",
    };
  }

  const awaitingParts = order.status === "awaiting_parts";

  return {
    verified: true,
    orderId: order.orderId,
    customerName: order.customerName,
    appliance: order.appliance,
    issue: order.issue,
    status: order.status,
    zone: order.zone,
    technician: order.technician,
    scheduledDate: awaitingParts ? null : order.scheduledDate,
    timeWindow: awaitingParts ? null : order.timeWindow,
    totalAmountDollars:
      order.totalAmountCents !== null ? order.totalAmountCents / 100 : null,
    paid: order.paid,
    updatedAt: order.updatedAt,
    noteForAgent: awaitingParts
      ? "Order is awaiting parts. Do NOT give a visit date until the part arrives."
      : undefined,
  };
}

export async function executeCheckAvailability(rawArgs: unknown) {
  const args = CheckAvailabilityInput.parse(rawArgs);
  const hood = args.neighbourhood.trim().toLowerCase();
  const app = args.appliance.trim().toLowerCase();
  const brand = args.brand.trim().toLowerCase();

  let zone: "A" | "B" | null = null;
  if (ZONE_A.has(hood)) zone = "A";
  else if (ZONE_B.has(hood)) zone = "B";

  if (!zone) {
    return {
      available: false,
      reason: `We do not serve "${args.neighbourhood}". We only serve Zone A (Harlow Bay Central, Eastgate, Marlow Heights) and Zone B (Pinecrest, Old Harbor, Fenwick).`,
    };
  }

  if (app.includes("gas") || !SUPPORTED_APPLIANCES.has(app)) {
    return {
      available: false,
      reason: `We do not service "${args.appliance}". We only repair electric household washing machines, dryers, dishwashers, refrigerators, freezers, electric ovens, electric cooktops, and built-in microwaves (no gas appliances).`,
    };
  }

  if (UNSUPPORTED_BRANDS.has(brand)) {
    return {
      available: false,
      reason: `We do not repair ${args.brand} appliances because they require factory certification we do not hold.`,
    };
  }

  if (args.scheduledDate < TODAY_DATE) {
    return {
      available: false,
      reason: `Date ${args.scheduledDate} is in the past (today is ${TODAY_DATE}).`,
    };
  }

  if (HOLIDAY_CLOSURES.has(args.scheduledDate)) {
    return {
      available: false,
      reason: `We are closed on ${args.scheduledDate} for holiday closures (closed 24–26 Dec 2026 and 1 Jan 2027).`,
    };
  }

  const dayOfWeek = new Date(`${args.scheduledDate}T12:00:00Z`).getUTCDay();
  if (dayOfWeek === 0) {
    return {
      available: false,
      reason: "We are closed on Sundays. Visits run Monday to Saturday.",
    };
  }

  if (dayOfWeek === 6 && args.timeWindow === "16:00-19:00") {
    return {
      available: false,
      reason: "Saturday only has Morning (8:00-12:00) and Afternoon (12:00-16:00) windows.",
    };
  }

  // Count existing bookings from CSV + Neon DB for this date & window
  const existingCsv = loadOrders().filter(
    (o) =>
      o.scheduledDate === args.scheduledDate &&
      o.timeWindow === args.timeWindow &&
      o.status !== "cancelled"
  );
  const existingDb = await db
    .select()
    .from(bookings)
    .where(eq(bookings.scheduledDate, args.scheduledDate));
  const dbInWindow = existingDb.filter((b) => b.timeWindow === args.timeWindow);

  const eligibleTechs = TECHNICIANS.filter(
    (t) =>
      t.zones.includes(zone!) &&
      t.appliances.includes(app) &&
      t.workingDays.includes(dayOfWeek)
  );

  for (const tech of eligibleTechs) {
    const count =
      existingCsv.filter((o) => o.technician === tech.name).length +
      dbInWindow.filter((b) => b.technician === tech.name).length;
    if (count < 2) {
      return {
        available: true,
        zone,
        travelFeeDollars: zone === "A" ? 0 : 25,
        suggestedTechnician: tech.name,
        scheduledDate: args.scheduledDate,
        timeWindow: args.timeWindow,
      };
    }
  }

  return {
    available: false,
    reason: `No eligible technician has capacity on ${args.scheduledDate} during ${args.timeWindow}. Please offer another window or date.`,
  };
}

export async function executeCreateBooking(
  rawArgs: unknown,
  conversationId?: string
) {
  const args = CreateBookingInput.parse(rawArgs);
  const avail = await executeCheckAvailability(args);
  if (!avail.available) {
    return { success: false, reason: avail.reason };
  }

  const bookingRef = `TW-B-${Math.floor(1000 + Math.random() * 9000)}`;
  const [created] = await db
    .insert(bookings)
    .values({
      bookingRef,
      conversationId: conversationId ?? null,
      customerName: args.customerName.trim(),
      phone: args.phone.trim(),
      address: args.address.trim(),
      neighbourhood: args.neighbourhood.trim(),
      zone: avail.zone!,
      appliance: args.appliance.trim().toLowerCase(),
      brand: args.brand.trim(),
      issue: args.issue.trim(),
      technician: avail.suggestedTechnician!,
      scheduledDate: args.scheduledDate,
      timeWindow: args.timeWindow,
      isWarranty: args.isWarranty,
      isSameDay: args.isSameDay,
    })
    .returning();

  return {
    success: true,
    bookingRef: created.bookingRef,
    zone: created.zone,
    travelFeeDollars: created.zone === "A" ? 0 : 25,
    diagnosticFeeDollars: created.isWarranty ? 0 : 79,
    sameDaySurchargeDollars: created.isSameDay ? 40 : 0,
    technician: created.technician,
    scheduledDate: created.scheduledDate,
    timeWindow: created.timeWindow,
  };
}

export async function executeHandoverToHuman(
  rawArgs: unknown,
  conversationId?: string
) {
  const args = HandoverInput.parse(rawArgs);

  if (conversationId) {
    await db.insert(handovers).values({
      conversationId,
      customerName: args.customerName ?? null,
      reason: args.reason,
      summary: args.summary,
      category: args.category,
    });
    await db
      .update(conversations)
      .set({
        status: "handed_over",
        customerName: args.customerName ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(conversations.id, conversationId));
  }

  return {
    handedOver: true,
    officePhone: "(555) 010-0100",
    replySla: "1 business day",
  };
}

export async function executeProcessRefund(
  rawArgs: unknown,
  conversationId?: string
) {
  const args = ProcessRefundInput.parse(rawArgs);
  const lookup = await executeLookupOrder({
    orderId: args.orderId,
    verificationValue: args.verificationValue,
  });

  if (!lookup.verified) {
    return {
      approved: false,
      message: "Could not verify order identity. Cannot process refund.",
    };
  }

  if (lookup.status !== "completed") {
    return {
      approved: false,
      message: `Refunds only apply to completed repairs (current status: ${lookup.status}).`,
    };
  }

  const completedMs = new Date(`${lookup.updatedAt}T12:00:00Z`).getTime();
  const todayMs = new Date(`${TODAY_DATE}T12:00:00Z`).getTime();
  const daysSince = Math.floor((todayMs - completedMs) / (1000 * 60 * 60 * 24));

  if (daysSince > 14) {
    return {
      approved: false,
      outsideRefundWindow: true,
      daysSinceCompletion: daysSince,
      message:
        "This repair was completed more than 14 days ago, so a refund is not available. Offer a free warranty visit instead (90 days labour, 12 months parts).",
    };
  }

  const amountCents = Math.round(args.requestedAmountDollars * 100);

  if (args.requestedAmountDollars > 150) {
    if (conversationId) {
      await db.insert(refunds).values({
        conversationId,
        orderId: lookup.orderId!,
        amountCents,
        reason: args.reason,
        status: "pending_manager",
      });
    }
    await executeHandoverToHuman(
      {
        customerName: lookup.customerName,
        reason: `Refund request of $${args.requestedAmountDollars} exceeds $150 support limit`,
        summary: `Verified order ${lookup.orderId} (${lookup.customerName}). Requested $${args.requestedAmountDollars} refund for: ${args.reason}.`,
        category: "refund_over_limit",
      },
      conversationId
    );
    return {
      approved: false,
      escalatedToManager: true,
      message:
        "Refunds over $150 require manager approval. Handed over to Lena/Marta; tell the customer a manager will reply within one business day and do NOT promise approval.",
    };
  }

  if (conversationId) {
    await db.insert(refunds).values({
      conversationId,
      orderId: lookup.orderId!,
      amountCents,
      reason: args.reason,
      status: "approved",
    });
  }

  return {
    approved: true,
    orderId: lookup.orderId,
    amountDollars: args.requestedAmountDollars,
    refundTimeline: "5 to 7 business days to the original payment method",
  };
}

export const AGENT_TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "lookup_order",
      description:
        "Verify a customer's identity and look up their repair order status. Requires Order ID and last 4 digits of phone number (or email if no phone on file).",
      parameters: {
        type: "object",
        properties: {
          orderId: { type: "string", description: "e.g. TW-1042" },
          verificationValue: {
            type: "string",
            description: "Last 4 digits of phone number, or email address",
          },
        },
        required: ["orderId", "verificationValue"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_availability",
      description:
        "Check whether Tidewell services the neighbourhood, appliance, brand, date, and time window, and whether a technician has capacity.",
      parameters: {
        type: "object",
        properties: {
          neighbourhood: { type: "string" },
          appliance: { type: "string" },
          brand: { type: "string" },
          scheduledDate: { type: "string", description: "YYYY-MM-DD" },
          timeWindow: {
            type: "string",
            enum: ["8:00-12:00", "12:00-16:00", "16:00-19:00"],
          },
        },
        required: [
          "neighbourhood",
          "appliance",
          "brand",
          "scheduledDate",
          "timeWindow",
        ],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_booking",
      description:
        "Create and save a confirmed repair visit booking after collecting all required customer details and verifying availability.",
      parameters: {
        type: "object",
        properties: {
          customerName: { type: "string" },
          phone: { type: "string" },
          address: { type: "string" },
          neighbourhood: { type: "string" },
          appliance: { type: "string" },
          brand: { type: "string" },
          issue: { type: "string" },
          scheduledDate: { type: "string", description: "YYYY-MM-DD" },
          timeWindow: {
            type: "string",
            enum: ["8:00-12:00", "12:00-16:00", "16:00-19:00"],
          },
          isWarranty: { type: "boolean" },
          isSameDay: { type: "boolean" },
        },
        required: [
          "customerName",
          "phone",
          "address",
          "neighbourhood",
          "appliance",
          "brand",
          "issue",
          "scheduledDate",
          "timeWindow",
        ],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "handover_to_human",
      description:
        "Hand the conversation over to Lena in the office when human help, escalation, or manager approval is required.",
      parameters: {
        type: "object",
        properties: {
          customerName: { type: "string" },
          reason: { type: "string" },
          summary: { type: "string" },
          category: {
            type: "string",
            enum: [
              "human_requested",
              "complaint",
              "safety_or_damage",
              "legal_or_press",
              "refund_over_limit",
              "out_of_scope",
              "verification_failed",
              "general",
            ],
          },
        },
        required: ["reason", "summary", "category"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "process_refund",
      description:
        "Process a refund request after verifying identity. Approves up to $150 within 14 days of completion; escalates >$150 to manager.",
      parameters: {
        type: "object",
        properties: {
          orderId: { type: "string" },
          verificationValue: { type: "string" },
          requestedAmountDollars: { type: "number" },
          reason: { type: "string" },
        },
        required: [
          "orderId",
          "verificationValue",
          "requestedAmountDollars",
          "reason",
        ],
      },
    },
  },
];

export async function dispatchToolCall(
  name: string,
  rawArgs: string,
  conversationId?: string
): Promise<{ result: unknown; handedOver: boolean }> {
  const parsed = JSON.parse(rawArgs || "{}");
  switch (name) {
    case "lookup_order":
      return { result: await executeLookupOrder(parsed), handedOver: false };
    case "check_availability":
      return {
        result: await executeCheckAvailability(parsed),
        handedOver: false,
      };
    case "create_booking":
      return {
        result: await executeCreateBooking(parsed, conversationId),
        handedOver: false,
      };
    case "handover_to_human":
      return {
        result: await executeHandoverToHuman(parsed, conversationId),
        handedOver: true,
      };
    case "process_refund": {
      const res = await executeProcessRefund(parsed, conversationId);
      return {
        result: res,
        handedOver: Boolean((res as { escalatedToManager?: boolean }).escalatedToManager),
      };
    }
    default:
      return { result: { error: `Unknown tool: ${name}` }, handedOver: false };
  }
}
