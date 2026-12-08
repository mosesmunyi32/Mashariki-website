"use server";
import { requireAdmin } from "@/lib/admin/session";
import { act, checkbox, field } from "@/lib/admin/form";
import {
  deleteMenuItem,
  saveCategory,
  saveMenuItem,
} from "@/lib/admin/catalog";
export async function saveCategoryAction(form: FormData) {
  const user = await requireAdmin();
  await act("/admin/menu", () =>
    saveCategory(user, field(form, "id") || null, {
      name: field(form, "name"),
      sortOrder: field(form, "sortOrder") || "0",
      active: field(form, "id") ? checkbox(form, "active") : true,
    }),
  );
}
export async function saveItemAction(form: FormData) {
  const user = await requireAdmin();
  const image = form.get("image");
  await act(`/admin/menu#cat-${field(form, "categoryId")}`, () =>
    saveMenuItem(
      user,
      field(form, "id") || null,
      {
        categoryId: field(form, "categoryId"),
        name: field(form, "name"),
        description: field(form, "description"),
        price: field(form, "price"),
        available: field(form, "id") ? checkbox(form, "available") : true,
        sortOrder: field(form, "sortOrder") || "0",
      },
      image instanceof File ? image : null,
    ),
  );
}
export async function deleteItemAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    "/admin/menu",
    () => deleteMenuItem(user, field(form, "id")),
    "Item deleted.",
  );
}
