import nodemailer from "nodemailer";
import { db } from "../db";
import { logger } from "../logger";
import type { Prisma } from "../../generated/prisma/client";
import { isLiveMessaging } from "../payments/config";
export function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
}
export async function queueEmail(
  tx: Prisma.TransactionClient,
  key: string,
  to: string[],
  subject: string,
  text: string,
  testOnly = !isLiveMessaging(),
) {
  if (!to.length) return;
  if (testOnly) {
    subject = `[TEST] ${subject}`;
    text = `TEST MESSAGE — no real payment, booking, or delivery.\n\n${text}`;
  }
  await tx.emailOutbox.upsert({
    where: { deduplicationKey: key },
    update: {},
    create: {
      deduplicationKey: key,
      testOnly,
      to,
      subject,
      text,
      html: `<div style="font-family:Arial,sans-serif;background:#FAF7F2;color:#1B1714;padding:32px"><h1 style="font-family:Georgia,serif">Mashariki Pavilion</h1><div style="white-space:pre-wrap;line-height:1.7">${escapeHtml(text)}</div></div>`,
    },
  });
}
export function adminRecipients() {
  return (process.env.ADMIN_NOTIFY_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}
export async function sendOutboxBatch() {
  if (!process.env.SMTP_HOST) return;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_PORT === "465",
    ...(process.env.SMTP_USER
      ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }
      : {}),
    disableFileAccess: true,
    disableUrlAccess: true,
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  // Test-only messages are flagged per payment environment when queued.
  const allowTestMail = process.env.SMTP_SEND_TEST_EMAILS === "true";
  for (let index = 0; index < 20; index++) {
    const message = await db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM email_outbox WHERE status = 'PENDING' AND (NOT test_only OR ${allowTestMail}) AND attempts < 3 AND next_attempt_at <= now() ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1`;
      if (!rows[0]) return null;
      return tx.emailOutbox.update({
        where: { id: rows[0].id },
        data: {
          attempts: { increment: 1 },
          nextAttemptAt: new Date(Date.now() + 5 * 60000),
        },
      });
    });
    if (!message) break;
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        messageId: `<${message.id}@masharikipavilion.co.ke>`,
      });
      await db.emailOutbox.update({
        where: { id: message.id },
        data: { status: "SENT", sentAt: new Date(), lastError: null },
      });
    } catch (error) {
      logger.error(
        { err: error, outboxId: message.id },
        "Delivery email failed",
      );
      await db.emailOutbox.update({
        where: { id: message.id },
        data: {
          status: message.attempts >= 3 ? "FAILED" : "PENDING",
          lastError: "SMTP delivery failed",
        },
      });
    }
  }
}
