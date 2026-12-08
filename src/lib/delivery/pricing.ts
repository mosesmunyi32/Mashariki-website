import { type DeliveryConfig, usdPrice } from "./config";
import { cartSchema, type FoodLine } from "./validation";
export class DeliveryError extends Error {}
export function priceFoodBasket(
  input: unknown,
  menu: { id: string; name: string; price: number; priceUsd: number | null }[],
  config: DeliveryConfig,
) {
  const items = cartSchema.parse(input);
  const lines: FoodLine[] = items.map((item) => {
    const dish = menu.find((dish) => dish.id === item.id);
    if (!dish)
      throw new DeliveryError(
        "An item is no longer available. Please update your basket.",
      );
    const unitPrice = usdPrice(dish.price, dish.priceUsd, config);
    if (unitPrice === null)
      throw new DeliveryError(
        "USD menu prices are being confirmed. Please check back before placing an order.",
      );
    if (!Number.isSafeInteger(unitPrice) || unitPrice <= 0)
      throw new DeliveryError(
        "This item is not available for online checkout.",
      );
    return {
      id: dish.id,
      name: dish.name,
      quantity: item.quantity,
      unitPrice,
      lineTotal: unitPrice * item.quantity,
    };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (subtotal < config.minimumOrder)
    throw new DeliveryError(
      "Your basket is below the minimum food order amount.",
    );
  const total = subtotal + config.deliveryFee;
  if (!Number.isSafeInteger(total) || total > 10000000)
    throw new DeliveryError("Please contact us for an order of this size.");
  return {
    lines,
    subtotal,
    deliveryFee: config.deliveryFee,
    total,
    currency: "USD" as const,
    kesPerUsdHundredths: config.kesPerUsdHundredths,
  };
}
