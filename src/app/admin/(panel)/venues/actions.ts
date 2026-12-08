"use server";
import { requireAdmin } from "@/lib/admin/session";
import { act, checkbox, field } from "@/lib/admin/form";
import { addVenueImage, saveAddOn, saveVenue } from "@/lib/admin/catalog";
export async function saveVenueAction(form: FormData) {
  const user = await requireAdmin();
  await act("/admin/venues", () =>
    saveVenue(user, field(form, "id"), {
      name: field(form, "name"),
      description: field(form, "description"),
      capacitySeated: field(form, "capacitySeated"),
      capacityStanding: field(form, "capacityStanding"),
      priceMorning: field(form, "priceMorning"),
      priceAfternoon: field(form, "priceAfternoon"),
      priceEvening: field(form, "priceEvening"),
      priceFullDay: field(form, "priceFullDay"),
      active: checkbox(form, "active"),
      sortOrder: field(form, "sortOrder") || "0",
    }),
  );
}
export async function venueImageAction(form: FormData) {
  const user = await requireAdmin();
  const file = form.get("image");
  await act(
    "/admin/venues",
    async () => {
      if (!(file instanceof File) || !file.size)
        throw new Error("Choose a photo.");
      await addVenueImage(user, field(form, "id"), file);
    },
    "Photo added.",
  );
}
export async function saveAddOnAction(form: FormData) {
  const user = await requireAdmin();
  await act("/admin/venues", () =>
    saveAddOn(user, field(form, "id") || null, {
      name: field(form, "name"),
      description: field(form, "description"),
      priceType: field(form, "priceType") as "FLAT" | "PER_GUEST",
      price: field(form, "price"),
      active: checkbox(form, "active"),
      venueIds: form.getAll("venueIds").map(String),
    }),
  );
}
