"use server";
import { z } from "zod";
import { foodInputSchema, orderLookupSchema } from "@/lib/delivery/validation";
import {
  createFoodOrder,
  quoteFood,
  startFoodPayment,
  refreshFoodPayment,
} from "@/lib/booking/food-service";
import { formatUsd } from "@/lib/delivery/config";
import { getGuestSession, authorizeOrder } from "@/lib/security/guest-session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
function inputError(error: unknown) {
  if (error instanceof z.ZodError)
    return error.issues[0]?.message ?? "Please check your order details.";
  logger.warn(
    { type: error instanceof Error ? error.name : "unknown" },
    "Food checkout request failed",
  );
  if (
    error instanceof Error &&
    ["DeliveryError", "Error"].includes(error.name) &&
    !/database|prisma|SESSION_SECRET/i.test(error.message)
  )
    return error.message;
  return "We could not process your request. Please try again shortly.";
}
export async function reviewFoodOrder(input: unknown) {
  try {
    await checkRateLimit("food-review", 30);
    const parsed = foodInputSchema.parse(input);
    const quote = await quoteFood(parsed);
    return {
      quote: {
        total: quote.total,
        lines: quote.lines.map((line) => ({
          ...line,
          priceLabel: formatUsd(line.lineTotal),
        })),
        subtotalLabel: formatUsd(quote.subtotal),
        deliveryLabel: formatUsd(quote.deliveryFee),
        totalLabel: formatUsd(quote.total),
      },
    };
  } catch (error) {
    return { error: inputError(error) };
  }
}
export async function checkoutFoodOrder(
  input: unknown,
  expectedTotal: unknown,
) {
  let reference: string | undefined;
  try {
    await checkRateLimit("food-checkout");
    const session = await getGuestSession();
    const booking = await createFoodOrder(
      foodInputSchema.parse(input),
      z.number().int().positive().parse(expectedTotal),
      session.orderIds ?? [],
    );
    reference = booking.reference;
    await authorizeOrder(booking.id);
    if (booking.status === "CONFIRMED")
      return { redirectUrl: `/delivery/orders/${booking.reference}` };
    return { redirectUrl: await startFoodPayment(booking.id) };
  } catch (error) {
    return { error: inputError(error), reference };
  }
}
export async function retryFoodPayment(reference: unknown) {
  try {
    await checkRateLimit("food-retry");
    const ref = z
      .string()
      .regex(/^MPF-[A-Z2-9]{6}$/)
      .parse(reference);
    const session = await getGuestSession();
    const booking = await db.booking.findFirst({
      where: {
        reference: ref,
        id: { in: session.orderIds ?? [] },
        type: "FOOD",
      },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!booking)
      throw new Error("Look up your order using its reference and email.");
    const payment = booking.payments[0];
    if (payment && ["PENDING", "INITIATED"].includes(payment.status)) {
      try {
        const result = await refreshFoodPayment(payment.id);
        if (result.status === "CONFIRMED")
          return { redirectUrl: `/delivery/orders/${ref}` };
      } catch {
        /* Keep an unverified payment pending. */
      }
    }
    return { redirectUrl: await startFoodPayment(booking.id) };
  } catch (error) {
    return { error: inputError(error) };
  }
}
export async function lookupFoodOrder(
  _previous: { error?: string },
  form: FormData,
) {
  try {
    await checkRateLimit("food-lookup");
    const input = orderLookupSchema.parse({
      reference: form.get("reference"),
      email: form.get("email"),
    });
    const booking = await db.booking.findFirst({
      where: {
        reference: input.reference,
        email: input.email,
        type: { in: ["FOOD", "ROOM"] },
      },
      select: { id: true, reference: true, type: true },
    });
    if (!booking)
      return {
        error:
          "We couldn’t find that booking. Please check the reference and email address.",
      };
    await authorizeOrder(booking.id);
    return {
      redirectUrl:
        booking.type === "ROOM"
          ? `/booking/room/${booking.reference}`
          : `/delivery/orders/${booking.reference}`,
    };
  } catch {
    return {
      error:
        "We couldn’t find that order. Please check the reference and email address, or try again shortly.",
    };
  }
}
