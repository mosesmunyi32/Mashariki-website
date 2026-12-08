import { cache } from "react";
import { db } from "@/lib/db";
import { z } from "zod";
const businessSchema = z.object({
  name: z.string(),
  email: z.string().email(),
  phone: z.string(),
  whatsapp: z.string(),
  address: z.string(),
  restaurantHours: z.string(),
  loungeHours: z.string(),
  checkInTime: z.string(),
  checkOutTime: z.string(),
  taxText: z.string(),
  mapEmbedUrl: z.string(),
  socialLinks: z.record(z.string(), z.string()),
});
export const getCatalog = cache(async () => {
  const [rooms, venues, setting] = await Promise.all([
    db.roomType.findMany({
      where: { active: true, rooms: { some: { active: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    db.venue.findMany({
      where: { active: true },
      orderBy: { sortOrder: "asc" },
    }),
    db.setting.findUniqueOrThrow({ where: { key: "business" } }),
  ]);
  return { rooms, venues, business: businessSchema.parse(setting.value) };
});
