import "dotenv/config";
import { db } from "./lib/db";
import { logger } from "./lib/logger";
import { reconcileFoodPayments } from "./lib/booking/food-jobs";
import { sendOutboxBatch } from "./lib/email/outbox";
// Food payment reconciliation and transactional email delivery use this
// separate worker. Room/event jobs will be added with their milestones.
async function heartbeat() {
  try {
    await db.$queryRaw`SELECT 1`;
    await reconcileFoodPayments();
    await sendOutboxBatch();
    logger.info("Food payment and email worker cycle completed");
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
