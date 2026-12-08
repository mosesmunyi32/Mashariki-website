import { randomInt } from "node:crypto";
import { db } from "../db";
import { Prisma } from "../../generated/prisma/client";
import {
  foodInputSchema,
  foodLinesSchema,
  type FoodInput,
} from "../delivery/validation";
import { priceFoodBasket, DeliveryError } from "../delivery/pricing";
import {
  defaultDeliveryConfig,
  runtimeDeliveryConfig,
} from "../delivery/config";
import { getCardGateway } from "../payments/gateway";
import { publicBaseUrl } from "../payments/types";
import {
  assertLiveCheckoutReady,
  PaystackError,
  paymentEnvironment,
} from "../paystack/client";
import { applyPaymentStatus } from "./apply-payment-status";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function foodReference() {
  return `MPF-${Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("")}`;
}
export async function quoteFood(
  input: FoodInput,
  tx: Prisma.TransactionClient = db,
) {
  const parsed = foodInputSchema.parse(input);
  const [menu, setting] = await Promise.all([
    tx.menuItem.findMany({
      where: {
        id: { in: parsed.items.map((item) => item.id) },
        available: true,
        category: { active: true },
      },
    }),
    tx.setting.findUnique({ where: { key: "delivery" } }),
  ]);
  return priceFoodBasket(
    parsed.items,
    menu,
    runtimeDeliveryConfig(setting?.value ?? defaultDeliveryConfig),
  );
}
export async function createFoodOrder(
  input: FoodInput,
  expectedTotal: number,
  authorizedIds: string[] = [],
) {
  const parsed = foodInputSchema.parse(input);
  assertLiveCheckoutReady();
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const existing = await tx.foodDelivery.findUnique({
          where: { checkoutKey: parsed.checkoutKey },
          include: { booking: true },
        });
        if (existing) {
          if (!authorizedIds.includes(existing.bookingId))
            throw new DeliveryError(
              "This checkout was already submitted. Look up your order using its reference and email.",
            );
          const previousItems = foodLinesSchema
            .parse(existing.items)
            .map((line) => `${line.id}:${line.quantity}`)
            .sort();
          const currentItems = parsed.items
            .map((line) => `${line.id}:${line.quantity}`)
            .sort();
          if (
            expectedTotal !== existing.booking.total ||
            JSON.stringify(previousItems) !== JSON.stringify(currentItems) ||
            parsed.area !== existing.area ||
            parsed.address !== existing.address ||
            parsed.landmark !== (existing.landmark ?? "") ||
            parsed.email !== existing.booking.email ||
            parsed.phone !== existing.booking.phone ||
            parsed.firstName !== existing.booking.firstName ||
            parsed.lastName !== existing.booking.lastName ||
            parsed.notes !== (existing.booking.notes ?? "")
          )
            throw new DeliveryError(
              "This saved order has different details. Open it or start a new checkout.",
            );
          return existing.booking;
        }
        const quote = await quoteFood(parsed, tx);
        if (quote.total !== expectedTotal)
          throw new DeliveryError(
            "The menu price changed. Please review your basket again before paying.",
          );
        const booking = await tx.booking.create({
          data: {
            reference: foodReference(),
            type: "FOOD",
            firstName: parsed.firstName,
            lastName: parsed.lastName,
            email: parsed.email,
            phone: parsed.phone,
            country: "KE",
            notes: parsed.notes,
            subtotal: quote.subtotal,
            total: quote.total,
            amountDueNow: quote.total,
            currency: "USD",
            holdExpiresAt: new Date(Date.now() + 20 * 60000),
            foodDelivery: {
              create: {
                checkoutKey: parsed.checkoutKey,
                environment: paymentEnvironment(),
                area: parsed.area,
                address: parsed.address,
                landmark: parsed.landmark,
                deliveryFee: quote.deliveryFee,
                kesPerUsdHundredths: quote.kesPerUsdHundredths,
                items: quote.lines,
              },
            },
          },
        });
        await tx.auditLog.create({
          data: {
            actorType: "GUEST",
            entity: "Booking",
            entityId: booking.id,
            action: "FOOD_ORDER_CREATED",
            data: { currency: "USD", total: quote.total, area: parsed.area },
          },
        });
        return booking;
      });
    } catch (error) {
      if (
        !(
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) ||
        attempt === 4
      )
        throw error;
    }
  }
  throw new DeliveryError("Please start a new order.");
}
export async function refreshFoodPayment(id: string) {
  const payment = await db.payment.findUniqueOrThrow({ where: { id } });
  if (payment.environment !== paymentEnvironment())
    throw new DeliveryError("This payment belongs to a different environment.");
  return applyPaymentStatus(
    payment.id,
    await getCardGateway(payment.provider).verify(payment.merchantReference),
  );
}
export async function startFoodPayment(bookingId: string) {
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${bookingId} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        foodDelivery: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
    });
    if (
      booking.type !== "FOOD" ||
      booking.status !== "PENDING_PAYMENT" ||
      !booking.holdExpiresAt ||
      booking.holdExpiresAt <= new Date()
    )
      throw new DeliveryError(
        "This checkout is no longer available. Check your order status or start a new order.",
      );
    if (booking.foodDelivery?.environment !== paymentEnvironment())
      throw new DeliveryError(
        "A test order cannot be paid in a different environment. Please start a new order.",
      );
    const pending = booking.payments.find((payment) =>
      ["INITIATED", "PENDING"].includes(payment.status),
    );
    if (pending) {
      if (!pending.redirectUrl)
        throw new DeliveryError(
          "Your payment is being checked. Please refresh your order shortly.",
        );
      return { booking, payment: pending, existing: true };
    }
    const payment = await tx.payment.create({
      data: {
        bookingId,
        merchantReference: `${booking.reference}-${booking.payments.length + 1}`,
        purpose: "FULL",
        provider: "PAYSTACK",
        environment: paymentEnvironment(),
        amount: booking.total,
        currency: "USD",
      },
    });
    return { booking, payment, existing: false };
  });
  if (result.existing) return result.payment.redirectUrl!;
  try {
    const gateway = getCardGateway("PAYSTACK");
    const response = await gateway.initialize({
      reference: result.payment.merchantReference,
      email: result.booking.email,
      amount: result.payment.amount,
      currency: "USD",
      callbackUrl: `${publicBaseUrl()}/payment/callback`,
      cancelUrl: `${publicBaseUrl()}/payment/cancelled?ref=${result.booking.reference}`,
    });
    await applyPaymentStatus(
      result.payment.id,
      {
        provider: "PAYSTACK",
        reference: result.payment.merchantReference,
        status: "PENDING",
        amount: result.payment.amount,
        currency: "USD",
      },
      { redirectUrl: response.redirectUrl },
    );
    return response.redirectUrl;
  } catch (error) {
    if (error instanceof PaystackError && error.definite)
      await applyPaymentStatus(result.payment.id, {
        provider: "PAYSTACK",
        reference: result.payment.merchantReference,
        status: "FAILED",
        amount: result.payment.amount,
        currency: "USD",
        description: "Payment initialization failed.",
      });
    throw new DeliveryError(
      "Payment could not be started. Your order is saved; open it below to retry or check its status.",
    );
  }
}
export async function expireFoodOrder(id: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM booking WHERE id = ${id} FOR UPDATE`;
    const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
    if (
      booking.type !== "FOOD" ||
      booking.status !== "PENDING_PAYMENT" ||
      !booking.holdExpiresAt ||
      booking.holdExpiresAt > new Date()
    )
      return;
    await tx.booking.update({ where: { id }, data: { status: "EXPIRED" } });
    await tx.auditLog.create({
      data: {
        actorType: "SYSTEM",
        entity: "Booking",
        entityId: id,
        action: "PENDING_PAYMENT_TO_EXPIRED",
        data: {},
      },
    });
  });
}
