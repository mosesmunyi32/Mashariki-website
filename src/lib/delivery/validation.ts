import { z } from "zod";
import { deliveryAreaSchema } from "./config";
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => {
    const compact = value.replace(/[ ()-]/g, "");
    return /^0[17]\d{8}$/.test(compact) ? `+254${compact.slice(1)}` : compact;
  })
  .pipe(
    z
      .string()
      .regex(
        /^\+[1-9]\d{7,14}$/,
        "Enter a valid phone number, for example +254712345678.",
      ),
  );
export const cartSchema = z
  .array(
    z
      .object({
        id: z.string().min(1).max(100),
        quantity: z.number().int().min(1).max(20),
      })
      .strict(),
  )
  .min(1, "Add a meal to your basket.")
  .max(30)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    "Duplicate basket item.",
  )
  .refine(
    (items) => items.reduce((count, item) => count + item.quantity, 0) <= 50,
    "Please order no more than 50 items online.",
  );
export const foodInputSchema = z.object({
  checkoutKey: z.uuid(),
  items: cartSchema,
  area: deliveryAreaSchema,
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.email().trim().toLowerCase().max(254),
  phone: phoneSchema,
  address: z
    .string()
    .trim()
    .min(8, "Enter your building, street, and delivery location.")
    .max(400),
  landmark: z.string().trim().max(200).default(""),
  notes: z.string().trim().max(500).default(""),
  termsAccepted: z.literal(true, "Please confirm the delivery terms."),
  website: z.string().max(0).default(""),
});
export type FoodInput = z.infer<typeof foodInputSchema>;
export const orderLookupSchema = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^MP[FR]-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/),
  email: z.email().trim().toLowerCase(),
});
export const foodLineSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().int().nonnegative(),
  lineTotal: z.number().int().nonnegative(),
});
export const foodLinesSchema = z.array(foodLineSchema);
export type FoodLine = z.infer<typeof foodLineSchema>;
