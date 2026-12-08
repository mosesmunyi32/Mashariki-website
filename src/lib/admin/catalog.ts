import { z } from "zod";
import { db } from "../db";
import { audit } from "./audit";
import { AdminInputError, optionalUsdInput, usdInput } from "./form";
import { deleteImage, saveImage } from "./uploads";
import { hashPassword, passwordSchema } from "./auth";
import { deliveryConfigSchema } from "../delivery/config";
type Actor = { id: string; role: "ADMIN" | "STAFF" };
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lowercase letters, numbers and dashes.",
  )
  .max(80);
const lines = z.string().transform((value) =>
  value
    .split(/[\n,]/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 30),
);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const asDate = (value: string) => new Date(`${value}T00:00:00Z`);
// ---------- Room types, rooms and blocks ----------
export const roomTypeSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug,
  description: z.string().trim().min(10).max(2000),
  amenities: lines,
  maxAdults: z.coerce.number().int().min(1).max(10),
  maxChildren: z.coerce.number().int().min(0).max(10),
  pricePerNight: usdInput,
  active: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(999),
});
export async function saveRoomType(
  actor: Actor,
  id: string | null,
  input: z.input<typeof roomTypeSchema>,
) {
  const data = roomTypeSchema.parse(input);
  if (data.pricePerNight <= 0)
    throw new AdminInputError("The nightly price must be more than zero.");
  const row = id
    ? await db.roomType.update({ where: { id }, data })
    : await db.roomType.create({
        data: { ...data, images: ["/placeholder/standard-room.jpg"] },
      });
  await audit(actor.id, "RoomType", row.id, id ? "UPDATED" : "CREATED", {
    pricePerNight: data.pricePerNight,
    active: data.active,
  });
  return row;
}
export async function addRoomTypeImage(actor: Actor, id: string, file: File) {
  const src = await saveImage(file);
  const type = await db.roomType.findUniqueOrThrow({ where: { id } });
  // A real photo replaces the stock placeholder.
  const images = [
    ...type.images.filter((image) => !image.startsWith("/placeholder/")),
    src,
  ].slice(0, 12);
  await db.roomType.update({ where: { id }, data: { images } });
  await audit(actor.id, "RoomType", id, "IMAGE_ADDED", { src });
}
export async function removeRoomTypeImage(
  actor: Actor,
  id: string,
  src: string,
) {
  const type = await db.roomType.findUniqueOrThrow({ where: { id } });
  if (!type.images.includes(src)) return;
  if (type.images.length === 1)
    throw new AdminInputError("Keep at least one photo. Upload another first.");
  await db.roomType.update({
    where: { id },
    data: { images: type.images.filter((image) => image !== src) },
  });
  await deleteImage(src);
  await audit(actor.id, "RoomType", id, "IMAGE_REMOVED", { src });
}
export async function makeCoverImage(actor: Actor, id: string, src: string) {
  const type = await db.roomType.findUniqueOrThrow({ where: { id } });
  if (!type.images.includes(src)) return;
  await db.roomType.update({
    where: { id },
    data: { images: [src, ...type.images.filter((image) => image !== src)] },
  });
  await audit(actor.id, "RoomType", id, "COVER_CHANGED", { src });
}
const roomSchema = z.object({
  name: z.string().trim().min(1, "Give the room a number or name.").max(40),
  roomTypeId: z.string().min(1),
  active: z.boolean(),
});
export async function saveRoom(
  actor: Actor,
  id: string | null,
  input: z.input<typeof roomSchema>,
) {
  const data = roomSchema.parse(input);
  if (id) {
    const current = await db.room.findUniqueOrThrow({ where: { id } });
    if (current.roomTypeId !== data.roomTypeId) {
      const future = await db.roomStay.count({
        where: {
          roomId: id,
          holdsInventory: true,
          checkOut: { gt: new Date() },
        },
      });
      if (future)
        throw new AdminInputError(
          "This room has upcoming bookings, so it can’t change type. Move or cancel them first.",
        );
    }
  }
  const row = id
    ? await db.room.update({ where: { id }, data })
    : await db.room.create({ data });
  await audit(actor.id, "Room", row.id, id ? "UPDATED" : "CREATED", data);
}
export async function deleteRoom(actor: Actor, id: string) {
  const stays = await db.roomStay.count({ where: { roomId: id } });
  if (stays)
    throw new AdminInputError(
      "This room has booking history, so it can’t be deleted. Deactivate it instead.",
    );
  await db.roomBlock.deleteMany({ where: { roomId: id } });
  await db.room.delete({ where: { id } });
  await audit(actor.id, "Room", id, "DELETED");
}
/**
 * Block a room (maintenance). Blocked rooms are never assigned. A block may not
 * cover a booking that already holds the room.
 */
export async function addBlock(
  actor: Actor,
  input: { roomId: string; startDate: string; endDate: string; reason: string },
) {
  const data = z
    .object({
      roomId: z.string().min(1),
      startDate: isoDate,
      endDate: isoDate,
      reason: z.string().trim().min(2, "Give a reason.").max(200),
    })
    .refine((value) => value.endDate > value.startDate, {
      message: "The block must end after it starts (end date is exclusive).",
    })
    .parse(input);
  const start = asDate(data.startDate);
  const end = asDate(data.endDate);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM room WHERE id = ${data.roomId} FOR UPDATE`;
    const clash = await tx.roomStay.findFirst({
      where: {
        roomId: data.roomId,
        holdsInventory: true,
        checkIn: { lt: end },
        checkOut: { gt: start },
      },
      include: { booking: true },
    });
    if (clash)
      throw new AdminInputError(
        `Booking ${clash.booking.reference} holds this room on those dates. Move it first.`,
      );
    const block = await tx.roomBlock.create({
      data: {
        roomId: data.roomId,
        startDate: start,
        endDate: end,
        reason: data.reason,
        createdById: actor.id,
      },
    });
    await audit(actor.id, "RoomBlock", block.id, "CREATED", data, tx);
  });
}
export async function removeBlock(actor: Actor, id: string) {
  await db.roomBlock.delete({ where: { id } });
  await audit(actor.id, "RoomBlock", id, "DELETED");
}
// ---------- Venues and add-ons ----------
const venueSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(2000),
  capacitySeated: z.coerce.number().int().min(1).max(5000),
  capacityStanding: z.coerce.number().int().min(1).max(5000),
  priceMorning: optionalUsdInput,
  priceAfternoon: optionalUsdInput,
  priceEvening: optionalUsdInput,
  priceFullDay: optionalUsdInput,
  active: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(999),
});
export async function saveVenue(
  actor: Actor,
  id: string,
  input: z.input<typeof venueSchema>,
) {
  const data = venueSchema.parse(input);
  if (data.capacityStanding < data.capacitySeated)
    throw new AdminInputError(
      "Standing capacity must be at least the seated capacity.",
    );
  await db.venue.update({ where: { id }, data });
  await audit(actor.id, "Venue", id, "UPDATED", data);
}
export async function addVenueImage(actor: Actor, id: string, file: File) {
  const src = await saveImage(file);
  const venue = await db.venue.findUniqueOrThrow({ where: { id } });
  await db.venue.update({
    where: { id },
    data: {
      images: [
        src,
        ...venue.images.filter((image) => !image.startsWith("/placeholder/")),
      ].slice(0, 12),
    },
  });
  await audit(actor.id, "Venue", id, "IMAGE_ADDED", { src });
}
const addOnSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500),
  priceType: z.enum(["FLAT", "PER_GUEST"]),
  price: usdInput,
  active: z.boolean(),
  venueIds: z.array(z.string()).max(50),
});
export async function saveAddOn(
  actor: Actor,
  id: string | null,
  input: z.input<typeof addOnSchema>,
) {
  const { venueIds, ...data } = addOnSchema.parse(input);
  const row = await db.$transaction(async (tx) => {
    const row = id
      ? await tx.addOn.update({ where: { id }, data })
      : await tx.addOn.create({ data });
    await tx.venueAddOn.deleteMany({ where: { addOnId: row.id } });
    if (venueIds.length)
      await tx.venueAddOn.createMany({
        data: venueIds.map((venueId) => ({ venueId, addOnId: row.id })),
      });
    return row;
  });
  await audit(actor.id, "AddOn", row.id, id ? "UPDATED" : "CREATED", {
    ...data,
    venueIds,
  });
}
// ---------- Menu ----------
const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  sortOrder: z.coerce.number().int().min(0).max(999),
  active: z.boolean(),
});
export async function saveCategory(
  actor: Actor,
  id: string | null,
  input: z.input<typeof categorySchema>,
) {
  const data = categorySchema.parse(input);
  const row = id
    ? await db.menuCategory.update({ where: { id }, data })
    : await db.menuCategory.create({ data });
  await audit(
    actor.id,
    "MenuCategory",
    row.id,
    id ? "UPDATED" : "CREATED",
    data,
  );
}
const itemSchema = z.object({
  categoryId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300),
  price: usdInput,
  available: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(999),
});
export async function saveMenuItem(
  actor: Actor,
  id: string | null,
  input: z.input<typeof itemSchema>,
  image?: File | null,
) {
  const data = itemSchema.parse(input);
  if (data.price <= 0)
    throw new AdminInputError("The price must be more than zero.");
  const src = image && image.size ? await saveImage(image) : undefined;
  const row = id
    ? await db.menuItem.update({
        where: { id },
        data: { ...data, ...(src ? { image: src } : {}) },
      })
    : await db.menuItem.create({
        data: { ...data, ...(src ? { image: src } : {}) },
      });
  await audit(actor.id, "MenuItem", row.id, id ? "UPDATED" : "CREATED", {
    price: data.price,
    available: data.available,
  });
}
export async function deleteMenuItem(actor: Actor, id: string) {
  const item = await db.menuItem.delete({ where: { id } });
  if (item.image) await deleteImage(item.image);
  await audit(actor.id, "MenuItem", id, "DELETED", { name: item.name });
}
// ---------- Settings (ADMIN) ----------
export const businessSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().trim(),
  phone: z.string().trim().max(30),
  whatsapp: z.string().trim().max(30),
  address: z.string().trim().max(200),
  restaurantHours: z.string().trim().max(100),
  loungeHours: z.string().trim().max(100),
  checkInTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  checkOutTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  taxText: z.string().trim().max(200),
  mapEmbedUrl: z
    .string()
    .trim()
    .max(1000)
    .refine(
      (value) =>
        value === "" || value.startsWith("https://www.google.com/maps/embed"),
      {
        message:
          "Paste a Google Maps embed link (https://www.google.com/maps/embed…).",
      },
    ),
  socialLinks: z.record(z.string(), z.string()),
});
const bookingSettingsSchema = z.object({
  holdMinutes: z.coerce.number().int().min(5).max(120),
  eventDepositPercent: z.coerce.number().int().min(0).max(100),
  cancellationSummary: z.string().trim().max(1000),
});
export async function saveSettings(
  actor: Actor,
  input: { business: unknown; booking: unknown; delivery: unknown },
) {
  if (actor.role !== "ADMIN") throw new AdminInputError("Admins only.");
  const values = {
    business: businessSchema.parse(input.business),
    booking: bookingSettingsSchema.parse(input.booking),
    delivery: deliveryConfigSchema.parse(input.delivery),
  };
  await db.$transaction(
    Object.entries(values).map(([key, value]) =>
      db.setting.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      }),
    ),
  );
  await audit(actor.id, "Setting", "settings", "UPDATED", values);
}
// ---------- Staff users (ADMIN) ----------
const userSchema = z.object({
  email: z.email().trim().toLowerCase(),
  name: z.string().trim().min(2).max(80),
  role: z.enum(["ADMIN", "STAFF"]),
});
export async function createUser(
  actor: Actor,
  input: z.input<typeof userSchema> & { password: string },
) {
  if (actor.role !== "ADMIN") throw new AdminInputError("Admins only.");
  const data = userSchema.parse(input);
  const user = await db.adminUser.create({
    data: { ...data, passwordHash: await hashPassword(input.password) },
  });
  await audit(actor.id, "AdminUser", user.id, "CREATED", data);
}
async function assertAnotherAdmin(excludingId: string) {
  const admins = await db.adminUser.count({
    where: { role: "ADMIN", active: true, id: { not: excludingId } },
  });
  if (!admins) throw new AdminInputError("Keep at least one active admin.");
}
export async function updateUser(
  actor: Actor,
  id: string,
  input: { role: string; active: boolean; name: string },
) {
  if (actor.role !== "ADMIN") throw new AdminInputError("Admins only.");
  const data = z
    .object({
      role: z.enum(["ADMIN", "STAFF"]),
      active: z.boolean(),
      name: z.string().trim().min(2).max(80),
    })
    .parse(input);
  if (data.role !== "ADMIN" || !data.active) await assertAnotherAdmin(id);
  await db.adminUser.update({ where: { id }, data });
  await audit(actor.id, "AdminUser", id, "UPDATED", data);
}
export async function resetPassword(
  actor: Actor,
  id: string,
  password: string,
) {
  if (actor.role !== "ADMIN" && actor.id !== id)
    throw new AdminInputError("Admins only.");
  passwordSchema.parse(password);
  await db.adminUser.update({
    where: { id },
    data: { passwordHash: await hashPassword(password) },
  });
  await audit(actor.id, "AdminUser", id, "PASSWORD_RESET");
}
