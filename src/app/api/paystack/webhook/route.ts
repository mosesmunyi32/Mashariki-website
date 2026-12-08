import { z } from "zod";
import { db } from "@/lib/db";
import {
  verifyPaystackSignature,
  verifyLegacyPaystackSignature,
} from "@/lib/paystack/signature";
import { paystackSecret } from "@/lib/paystack/client";
import { refreshFoodPayment } from "@/lib/booking/food-service";
import { logger } from "@/lib/logger";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 65536)
    return new Response("Payload too large", { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) return new Response("Invalid event", { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 65536) {
      await reader.cancel();
      return new Response("Payload too large", { status: 413 });
    }
    chunks.push(chunk.value);
  }
  const raw = Buffer.concat(chunks);
  const modern = request.headers.get("paystack-signature");
  let authenticated = false;
  try {
    authenticated =
      modern !== null
        ? verifyPaystackSignature(raw, modern, [
            process.env.PAYSTACK_WEBHOOK_SECRET ?? "",
            process.env.PAYSTACK_WEBHOOK_SECRET_PREVIOUS ?? "",
          ])
        : !process.env.PAYSTACK_WEBHOOK_SECRET &&
          verifyLegacyPaystackSignature(
            raw,
            request.headers.get("x-paystack-signature"),
            paystackSecret(),
          );
  } catch {
    return new Response("Webhook is not configured", { status: 503 });
  }
  if (!authenticated) return new Response("Invalid signature", { status: 401 });
  try {
    const event = z
      .object({
        event: z.string().max(100),
        data: z
          .object({ reference: z.string().max(100).optional() })
          .passthrough()
          .optional(),
      })
      .parse(JSON.parse(raw.toString("utf8")));
    if (event.event !== "charge.success") return new Response("OK");
    const reference = z
      .string()
      .regex(/^MPF-[A-Z2-9]{6}-\d+$/)
      .parse(event.data?.reference);
    const notification = await db.paymentWebhook.create({
      data: { provider: "PAYSTACK", reference, eventType: event.event },
    });
    const payment = await db.payment.findUnique({
      where: { merchantReference: reference },
    });
    if (!payment || payment.provider !== "PAYSTACK") {
      await db.paymentWebhook.update({
        where: { id: notification.id },
        data: { result: "UNKNOWN_REFERENCE", processedAt: new Date() },
      });
      return new Response("Unknown transaction acknowledged");
    }
    await refreshFoodPayment(payment.id);
    await db.paymentWebhook.update({
      where: { id: notification.id },
      data: { result: "VERIFIED", processedAt: new Date() },
    });
    return new Response("OK");
  } catch (error) {
    logger.error(
      { type: error instanceof Error ? error.name : "unknown" },
      "Paystack webhook processing failed",
    );
    return new Response("Could not verify payment", {
      status:
        error instanceof z.ZodError || error instanceof SyntaxError ? 400 : 500,
    });
  }
}
