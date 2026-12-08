"use server";
import { requireAdmin } from "@/lib/admin/session";
import { act, backPath, checkbox, field } from "@/lib/admin/form";
import {
  addBlock,
  addRoomTypeImage,
  deleteRoom,
  makeCoverImage,
  removeBlock,
  removeRoomTypeImage,
  saveRoom,
  saveRoomType,
} from "@/lib/admin/catalog";
function typeInput(form: FormData) {
  return {
    name: field(form, "name"),
    slug: field(form, "slug"),
    description: field(form, "description"),
    amenities: field(form, "amenities"),
    maxAdults: field(form, "maxAdults"),
    maxChildren: field(form, "maxChildren"),
    pricePerNight: field(form, "pricePerNight"),
    active: checkbox(form, "active"),
    sortOrder: field(form, "sortOrder") || "0",
  };
}
export async function createRoomTypeAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    "/admin/rooms",
    async () => ({
      goTo: `/admin/rooms/${(await saveRoomType(user, null, typeInput(form))).id}`,
    }),
    "Room type created. Add physical rooms and photos below.",
  );
}
export async function updateRoomTypeAction(form: FormData) {
  const user = await requireAdmin();
  const id = field(form, "id");
  await act(`/admin/rooms/${id}`, () =>
    saveRoomType(user, id, typeInput(form)),
  );
}
export async function uploadRoomImageAction(form: FormData) {
  const user = await requireAdmin();
  const id = field(form, "id");
  const file = form.get("image");
  await act(
    `/admin/rooms/${id}`,
    async () => {
      if (!(file instanceof File) || !file.size)
        throw new Error("Choose a photo.");
      await addRoomTypeImage(user, id, file);
    },
    "Photo added.",
  );
}
export async function removeRoomImageAction(form: FormData) {
  const user = await requireAdmin();
  const id = field(form, "id");
  await act(
    `/admin/rooms/${id}`,
    () => removeRoomTypeImage(user, id, field(form, "src")),
    "Photo removed.",
  );
}
export async function coverImageAction(form: FormData) {
  const user = await requireAdmin();
  const id = field(form, "id");
  await act(
    `/admin/rooms/${id}`,
    () => makeCoverImage(user, id, field(form, "src")),
    "Cover photo changed.",
  );
}
export async function saveRoomAction(form: FormData) {
  const user = await requireAdmin();
  const back = backPath(form, "/admin/rooms");
  const id = field(form, "roomId") || null;
  await act(back, () =>
    saveRoom(user, id, {
      name: field(form, "name"),
      roomTypeId: field(form, "roomTypeId"),
      active: id ? checkbox(form, "active") : true,
    }),
  );
}
export async function deleteRoomAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    backPath(form, "/admin/rooms"),
    () => deleteRoom(user, field(form, "roomId")),
    "Room deleted.",
  );
}
export async function addBlockAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    backPath(form, "/admin/rooms"),
    () =>
      addBlock(user, {
        roomId: field(form, "roomId"),
        startDate: field(form, "startDate"),
        endDate: field(form, "endDate"),
        reason: field(form, "reason"),
      }),
    "Dates blocked.",
  );
}
export async function removeBlockAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    backPath(form, "/admin/rooms"),
    () => removeBlock(user, field(form, "blockId")),
    "Block removed.",
  );
}
