import { config } from "dotenv";
config({ path: ".env.local" });

import { eq } from "drizzle-orm";
import { db } from "../src/db";
import {
  conversations,
  messages,
  bookings,
  handovers,
  refunds,
} from "../src/db/schema";

async function main() {
  console.log("Testing Neon Postgres + Drizzle ORM connection...");

  // 1. Insert conversation
  const [conv] = await db
    .insert(conversations)
    .values({ customerName: "Test Customer", status: "active" })
    .returning();
  console.log("Created conversation:", conv.id);

  // 2. Insert message
  const [msg] = await db
    .insert(messages)
    .values({
      conversationId: conv.id,
      role: "user",
      content: "Hello, how much is a diagnostic visit?",
    })
    .returning();
  console.log("Created message:", msg.id);

  // 3. Insert booking
  const bookingRef = `TW-TEST-${Date.now()}`;
  const [booking] = await db
    .insert(bookings)
    .values({
      bookingRef,
      conversationId: conv.id,
      customerName: "Test Customer",
      phone: "555-010-9999",
      address: "10 Test Street, Eastgate",
      neighbourhood: "Eastgate",
      zone: "A",
      appliance: "washing machine",
      brand: "Bosch",
      issue: "not draining",
      technician: "Tom Alvarez",
      scheduledDate: "2026-12-03",
      timeWindow: "8:00-12:00",
      isWarranty: false,
      isSameDay: false,
    })
    .returning();
  console.log("Created booking:", booking.bookingRef);

  // 4. Insert handover
  const [handover] = await db
    .insert(handovers)
    .values({
      conversationId: conv.id,
      customerName: "Test Customer",
      reason: "Test handover",
      summary: "Customer asked for a manager.",
      category: "escalation",
    })
    .returning();
  console.log("Created handover:", handover.id);

  // 5. Insert refund
  const [refund] = await db
    .insert(refunds)
    .values({
      conversationId: conv.id,
      orderId: "TW-9999",
      amountCents: 9500,
      reason: "Test refund <= $150",
      status: "approved",
    })
    .returning();
  console.log("Created refund:", refund.id);

  // 6. Verify reads
  const fetchedMsgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conv.id));
  if (fetchedMsgs.length !== 1) {
    throw new Error(`Expected 1 message, got ${fetchedMsgs.length}`);
  }

  // 7. Clean up test records
  await db.delete(bookings).where(eq(bookings.id, booking.id));
  await db.delete(refunds).where(eq(refunds.id, refund.id));
  await db.delete(conversations).where(eq(conversations.id, conv.id));

  console.log("DB CRUD test PASSED and test rows cleaned up.");
}

main().catch((err) => {
  console.error("DB test FAILED:", err);
  process.exit(1);
});
