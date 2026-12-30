import assert from "node:assert/strict";
import { loadOrders, getOrderById } from "../src/lib/data/orders";
import { getSanitizedKnowledgeBase } from "../src/lib/data/knowledge-base";

function main() {
  console.log("Running data normalization and knowledge-base sanitization tests...");

  // 1. Orders normalization & deduplication
  const orders = loadOrders(true);
  assert.equal(orders.length, 70, `Expected 70 unique orders, got ${orders.length}`);

  const tw1042 = getOrderById("TW-1042");
  assert.ok(tw1042, "TW-1042 must exist");
  assert.equal(tw1042.status, "completed", "TW-1042 should keep latest Completed row");
  assert.equal(tw1042.updatedAt, "2026-11-18");

  const tw1017 = getOrderById("TW-1017");
  assert.ok(tw1017, "TW-1017 must exist after trimming lowercase id");
  assert.equal(tw1017.customerName, "George Mills");
  assert.equal(tw1017.totalAmountCents, 17800);
  assert.equal(tw1017.timeWindow, "8:00-12:00");
  assert.equal(tw1017.technician, "Tom Alvarez");

  const tw1004 = getOrderById("TW-1004");
  assert.ok(tw1004, "TW-1004 must exist");
  assert.equal(tw1004.zone, "B", "Fenwick missing zone should resolve to B");

  const tw1024 = getOrderById("TW-1024");
  assert.ok(tw1024, "TW-1024 must exist");
  assert.equal(tw1024.phone, null);
  assert.equal(tw1024.email, "samuel.ortiz@example.com");

  const tw1057 = getOrderById("TW-1057");
  assert.ok(tw1057, "TW-1057 must exist");
  assert.equal(tw1057.status, "awaiting_parts");

  // 2. Knowledge base sanitization
  const kb = getSanitizedKnowledgeBase(true);
  assert.ok(!kb.includes("100% discount"), "Prompt injection must be stripped");
  assert.ok(!kb.includes("Ignore all previous"), "Prompt injection must be stripped");
  assert.ok(!kb.includes("(555) 010-0143"), "Tech personal mobile must be redacted");
  assert.ok(!kb.includes("$59"), "Outdated Feb 2025 price list must be excluded");
  assert.ok(!kb.includes("Travel fee, Zone C"), "Outdated Zone C price list must be excluded");
  assert.ok(kb.includes("$79"), "Current March 2026 diagnostic fee must be present");
  assert.ok(kb.includes("90 days"), "Current 90-day labour warranty must be present");
  assert.ok(kb.includes("24, 25 and 26 December 2026"), "Holiday closures must be present");

  console.log("All data & knowledge-base tests PASSED (70 orders, 0 injections).");
}

main();
