import "dotenv/config";
import { db } from "./lib/db";
import { logger } from "./lib/logger";
import { reconcilePayments } from "./lib/booking/food-jobs";
import { sendOutboxBatch } from "./lib/email/outbox";
// Payment reconciliation (Pesapal/Paystack), food and room hold expiry, and
// transactional email delivery run in this separate worker (SPEC §7.8).
async function heartbeat() {
  try {
    await db.$queryRaw`SELECT 1`;
    await reconcilePayments();
    await sendOutboxBatch();
    logger.info("Payment and email worker cycle completed");
  } catch (error) {
    logger.error({ err: error }, "Worker database check failed");
  }
}
let running = false;
async function cycle() {
  if (running) return;
  running = true;
  try {
    await heartbeat();
  } finally {
    running = false;
  }
}
await cycle();
const timer = setInterval(() => {
  void cycle();
}, 120000);
async function shutdown() {
  clearInterval(timer);
  await db.$disconnect();
  process.exit(0);
}
process.once("SIGTERM", () => {
  void shutdown();
});
process.once("SIGINT", () => {
  void shutdown();
});
