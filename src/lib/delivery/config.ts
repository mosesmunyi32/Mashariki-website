import { z } from "zod";
export const deliveryAreas = ["Ruai", "Utawala", "Nairobi", "Ruiru"] as const;
export const deliveryAreaSchema = z.enum(deliveryAreas);
export const deliveryConfigSchema = z.object({
  currency: z.literal("USD"),
  deliveryFee: z.number().int().min(0).max(100000),
  minimumOrder: z.number().int().min(0).max(1000000),
});
export const defaultDeliveryConfig = {
  currency: "USD" as const,
  deliveryFee: 200,
  minimumOrder: 0,
};
export type DeliveryConfig = z.infer<typeof deliveryConfigSchema>;
export { formatUsd } from "../booking/money";
/** Menu prices are stored in USD cents. */
export function runtimeDeliveryConfig(raw: unknown): DeliveryConfig {
  return deliveryConfigSchema.parse(raw);
}
