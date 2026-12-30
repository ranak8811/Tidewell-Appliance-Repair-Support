import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { bookings, conversations, refunds } from "../src/db/schema";
import {
  executeLookupOrder,
  executeCheckAvailability,
  executeCreateBooking,
  executeProcessRefund,
} from "../src/lib/agent/tools";

async function main() {
  console.log("Running agent tools unit & DB integration tests...");

  // 1. Wrong verification must fail without revealing existence
  const badVerify = await executeLookupOrder({
    orderId: "TW-1042",
    verificationValue: "0000",
  });
  assert.equal(badVerify.verified, false);

  // 2. Valid phone last-4 verification (TW-1042 -> 4471)
  const goodVerify = await executeLookupOrder({
    orderId: "TW-1042",
    verificationValue: "4471",
  });
  assert.equal(goodVerify.verified, true);
  assert.equal(goodVerify.status, "completed");

  // 3. Email fallback verification for order without phone (TW-1024)
  const emailVerify = await executeLookupOrder({
    orderId: "TW-1024",
    verificationValue: "samuel.ortiz@example.com",
  });
  assert.equal(emailVerify.verified, true);

  // 4. Awaiting parts order (TW-1057, phone 2290) must hide scheduledDate
  const awaitingParts = await executeLookupOrder({
    orderId: "TW-1057",
    verificationValue: "2290",
  });
  assert.equal(awaitingParts.verified, true);
  assert.equal(awaitingParts.scheduledDate, null);

  // 5. Availability rejections: Dunmore, Gas, Vellmar, Dec 25, Sunday, Sat evening
  const dunmore = await executeCheckAvailability({
    neighbourhood: "Dunmore",
    appliance: "washing machine",
    brand: "Bosch",
    scheduledDate: "2026-12-03",
    timeWindow: "8:00-12:00",
  });
  assert.equal(dunmore.available, false);

  const gas = await executeCheckAvailability({
    neighbourhood: "Eastgate",
    appliance: "gas oven",
    brand: "GE",
    scheduledDate: "2026-12-03",
    timeWindow: "8:00-12:00",
  });
  assert.equal(gas.available, false);

  const vellmar = await executeCheckAvailability({
    neighbourhood: "Eastgate",
    appliance: "electric oven",
    brand: "Vellmar",
    scheduledDate: "2026-12-03",
    timeWindow: "8:00-12:00",
  });
  assert.equal(vellmar.available, false);

  const christmas = await executeCheckAvailability({
    neighbourhood: "Eastgate",
    appliance: "washing machine",
    brand: "Bosch",
    scheduledDate: "2026-12-25",
    timeWindow: "8:00-12:00",
  });
  assert.equal(christmas.available, false);

  const satEvening = await executeCheckAvailability({
    neighbourhood: "Pinecrest",
    appliance: "refrigerator",
    brand: "LG",
    scheduledDate: "2026-12-05", // Saturday
    timeWindow: "16:00-19:00",
  });
  assert.equal(satEvening.available, false);

  // 6. Valid availability + booking + refund tests against Neon DB
  const [conv] = await db
    .insert(conversations)
    .values({ customerName: "Tool Test", status: "active" })
    .returning();

  const created = await executeCreateBooking(
    {
      customerName: "Tool Test",
      phone: "555-010-1234",
      address: "10 Bay St, Pinecrest",
      neighbourhood: "Pinecrest",
      appliance: "refrigerator",
      brand: "LG",
      issue: "not cooling",
      scheduledDate: "2026-12-04",
      timeWindow: "8:00-12:00",
    },
    conv.id
  );
  assert.equal(created.success, true);
  assert.equal(created.zone, "B");
  assert.equal(created.travelFeeDollars, 25);

  // 7. Refund <= $150 within 14 days (TW-1042 completed 2026-11-18 -> 13 days before 2026-12-01)
  const smallRefund = await executeProcessRefund(
    {
      orderId: "TW-1042",
      verificationValue: "4471",
      requestedAmountDollars: 120,
      reason: "Same draining issue returned",
    },
    conv.id
  );
  assert.equal(smallRefund.approved, true);

  // 8. Refund > $150 must escalate to manager
  const bigRefund = await executeProcessRefund(
    {
      orderId: "TW-1042",
      verificationValue: "4471",
      requestedAmountDollars: 200,
      reason: "Full repair refund requested",
    },
    conv.id
  );
  assert.equal(bigRefund.approved, false);
  assert.equal(bigRefund.escalatedToManager, true);

  // Cleanup test rows
  await db.delete(bookings).where(eq(bookings.conversationId, conv.id));
  await db.delete(refunds).where(eq(refunds.conversationId, conv.id));
  await db.delete(conversations).where(eq(conversations.id, conv.id));

  console.log("All agent tool tests PASSED and test rows cleaned up.");
}

main().catch((err) => {
  console.error("Tool tests FAILED:", err);
  process.exit(1);
});
