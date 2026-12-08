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
import { foodProvider, paymentEnvironment } from "../payments/config";
import { assertFoodCheckoutReady } from "../payments/readiness";
import { refreshPayment, startPayment } from "./payment-service";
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
  assertFoodCheckoutReady();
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
  return refreshPayment(id);
}
export async function startFoodPayment(bookingId: string) {
  return startPayment(bookingId, {
    type: "FOOD",
    provider: foodProvider(),
    description: (reference) =>
      `Mashariki Pavilion food delivery (${reference})`,
    unavailable:
      "This checkout is no longer available. Check your order status or start a new order.",
    environmentMismatch:
      "A test order cannot be paid in a different environment. Please start a new order.",
    failed:
      "Payment could not be started. Your order is saved; open it below to retry or check its status.",
  });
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
