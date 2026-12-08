"use server";
import { requireAdmin } from "@/lib/admin/session";
import { act, checkbox, field } from "@/lib/admin/form";
import { createUser, resetPassword, updateUser } from "@/lib/admin/catalog";
export async function createUserAction(form: FormData) {
  const user = await requireAdmin("ADMIN");
  await act(
    "/admin/users",
    () =>
      createUser(user, {
        email: field(form, "email"),
        name: field(form, "name"),
        role: field(form, "role") as "ADMIN" | "STAFF",
        password: field(form, "password"),
      }),
    "Staff account created.",
  );
}
export async function updateUserAction(form: FormData) {
  const user = await requireAdmin("ADMIN");
  await act("/admin/users", () =>
    updateUser(user, field(form, "id"), {
      name: field(form, "name"),
      role: field(form, "role"),
      active: checkbox(form, "active"),
    }),
  );
}
export async function resetPasswordAction(form: FormData) {
  const user = await requireAdmin("ADMIN");
  await act(
    "/admin/users",
    () => resetPassword(user, field(form, "id"), field(form, "password")),
    "Password changed.",
  );
}
