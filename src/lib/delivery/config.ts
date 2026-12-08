import { z } from "zod";
export const deliveryAreas = ["Ruai", "Utawala", "Nairobi", "Ruiru"] as const;
export const deliveryAreaSchema = z.enum(deliveryAreas);
export const deliveryConfigSchema = z.object({
  currency: z.literal("USD"),
  deliveryFee: z.number().int().min(0).max(100000),
  minimumOrder: z.number().int().min(0).max(1000000),
  kesPerUsdHundredths: z.number().int().min(100).max(1000000).nullable(),
});
export const defaultDeliveryConfig = {
  currency: "USD" as const,
  deliveryFee: 200,
  minimumOrder: 0,
  // A rate must be approved by the owner. Never relabel KES prices as USD.
  kesPerUsdHundredths: null,
};
export type DeliveryConfig = z.infer<typeof deliveryConfigSchema>;
export function formatUsd(cents: number) {
  if (!Number.isSafeInteger(cents) || cents < 0)
    throw new RangeError("Invalid money");
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    currencyDisplay: "code",
  }).format(cents / 100);
}
export function usdPrice(
  kesCents: number,
  explicitUsdCents: number | null,
  config: DeliveryConfig,
): number | null {
  if (explicitUsdCents !== null) return explicitUsdCents;
  if (config.kesPerUsdHundredths === null) return null;
  // Integer half-up rounding to a USD cent. Original KES prices stay intact.
  return Math.floor(
    (kesCents * 100 + config.kesPerUsdHundredths / 2) /
      config.kesPerUsdHundredths,
  );
}

export function runtimeDeliveryConfig(raw: unknown): DeliveryConfig {
  const config = deliveryConfigSchema.parse(raw);
  if (
    config.kesPerUsdHundredths === null &&
    process.env.PAYSTACK_MODE === "mock" &&
    process.env.DELIVERY_DEMO_PRICING === "true" &&
    process.env.NODE_ENV !== "production"
  ) {
    // Illustrative test rate only. It is never persisted as an approved rate.
    return { ...config, kesPerUsdHundredths: 13000 };
  }
  return config;
}
