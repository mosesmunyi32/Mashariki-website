"use server";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/lib/admin/auth";
import { checkRateLimit } from "@/lib/security/rate-limit";
export async function login(
  _previous: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  try {
    await checkRateLimit("admin-login", 10);
  } catch {
    return { error: "Too many attempts. Please wait a minute and try again." };
  }
  const ok = await signIn(
    String(form.get("email") ?? ""),
    String(form.get("password") ?? ""),
  );
  if (!ok) return { error: "Incorrect email or password." };
  redirect("/admin");
}
export async function logout() {
  await signOut();
  redirect("/admin/login");
}
