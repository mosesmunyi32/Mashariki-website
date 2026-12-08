import "dotenv/config";
import { z } from "zod";
import { db } from "../src/lib/db";
import {
  defaultDeliveryConfig,
  deliveryConfigSchema,
} from "../src/lib/delivery/config";
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--kes-per-usd")
    throw new Error(
      "Usage: npm run delivery:configure -- --kes-per-usd YOUR_APPROVED_RATE",
    );
  const rate = z
    .string()
    .regex(
      /^\d+(?:\.\d{1,2})?$/,
      "Use a positive decimal rate with at most two decimal places.",
    )
    .parse(args[1]);
  const [whole, fraction = ""] = rate.split(".");
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  const previous = await db.setting.findUnique({ where: { key: "delivery" } });
  const config = deliveryConfigSchema.parse({
    ...deliveryConfigSchema.parse(previous?.value ?? defaultDeliveryConfig),
    kesPerUsdHundredths: hundredths,
  });
  await db.setting.upsert({
    where: { key: "delivery" },
    update: { value: config },
    create: { key: "delivery", value: config },
  });
  console.info(
    "Saved the supplied KES-per-USD rate for food pricing. Existing orders keep their original totals. Live payments remain controlled by the separate launch flags.",
  );
}
main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Configuration failed",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
