import { z } from "zod";
import { db } from "@/lib/db";
import { refreshPayment } from "@/lib/booking/payment-service";
import { logger } from "@/lib/logger";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const notificationSchema = z.object({
  OrderTrackingId: z.string().trim().min(1).max(100),
  OrderMerchantReference: z.string().trim().max(50).default(""),
  OrderNotificationType: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(["IPNCHANGE", "CALLBACKURL", "RECURRING"]))
    .catch("IPNCHANGE"),
});
function reply(
  input: Partial<z.infer<typeof notificationSchema>>,
  status: 200 | 500,
) {
  // Pesapal expects HTTP 200 with this body; body status 500 asks it to retry.
  return Response.json(
    {
      orderNotificationType: input.OrderNotificationType ?? "IPNCHANGE",
      orderTrackingId: input.OrderTrackingId ?? "",
      orderMerchantReference: input.OrderMerchantReference ?? "",
      status,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
/**
 * Pesapal IPN (SPEC §7.6). The notification is only a hint: it is logged, then
 * the real status is fetched with GetTransactionStatus and applied through the
 * idempotent applyPaymentStatus.
 */
async function handle(raw: Record<string, unknown>) {
  const parsed = notificationSchema.safeParse(raw);
  if (!parsed.success) return reply({}, 200);
  const input = parsed.data;
  let notificationId: string | undefined;
  try {
    const notification = await db.paymentNotification.create({
      data: {
        orderTrackingId: input.OrderTrackingId,
        merchantReference: input.OrderMerchantReference,
        type: input.OrderNotificationType,
        rawQuery: JSON.parse(JSON.stringify(raw)),
      },
    });
    notificationId = notification.id;
    const payment = await db.payment.findFirst({
      where: { provider: "PESAPAL", orderTrackingId: input.OrderTrackingId },
    });
    if (!payment) {
      await db.paymentNotification.update({
        where: { id: notification.id },
        data: { result: "UNKNOWN_ORDER", processedAt: new Date() },
      });
      return reply(input, 200);
    }
    const result = await refreshPayment(payment.id);
    await db.paymentNotification.update({
      where: { id: notification.id },
      data: { result: `APPLIED:${result.status}`, processedAt: new Date() },
    });
    return reply(input, 200);
  } catch (error) {
    logger.error(
      { type: error instanceof Error ? error.name : "unknown" },
      "Pesapal IPN processing failed",
    );
    if (notificationId)
      await db.paymentNotification
        .update({
          where: { id: notificationId },
          data: { result: "ERROR" },
        })
        .catch(() => undefined);
    return reply(input, 500);
  }
}
export async function GET(request: Request) {
  return handle(Object.fromEntries(new URL(request.url).searchParams));
}
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 16384)
    return new Response("Payload too large", { status: 413 });
  let body: Record<string, unknown> = {};
  try {
    const text = await request.text();
    if (text.length > 16384)
      return new Response("Payload too large", { status: 413 });
    const type = request.headers.get("content-type") ?? "";
    body = type.includes("application/x-www-form-urlencoded")
      ? Object.fromEntries(new URLSearchParams(text))
      : (JSON.parse(text || "{}") as Record<string, unknown>);
  } catch {
    body = {};
  }
  // Fall back to the query string, which Pesapal also uses for GET IPNs.
  return handle({
    ...Object.fromEntries(new URL(request.url).searchParams),
    ...body,
  });
}
