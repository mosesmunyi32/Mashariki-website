import { db } from "@/lib/db";
import {
  defaultDeliveryConfig,
  runtimeDeliveryConfig,
  usdPrice,
  formatUsd,
} from "./config";
export async function getDeliveryCatalog() {
  const [categories, setting] = await Promise.all([
    db.menuCategory.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
      include: {
        items: { where: { available: true }, orderBy: { sortOrder: "asc" } },
      },
    }),
    db.setting.findUnique({ where: { key: "delivery" } }),
  ]);
  const config = runtimeDeliveryConfig(setting?.value ?? defaultDeliveryConfig);
  return {
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      items: category.items.map((item) => {
        const price = usdPrice(item.price, item.priceUsd, config);
        return {
          id: item.id,
          name: item.name,
          description: item.description,
          priceLabel: price === null ? null : formatUsd(price),
        };
      }),
    })),
    config,
  };
}
