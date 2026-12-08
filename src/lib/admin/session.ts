import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getIronSession } from "iron-session";
import { db } from "../db";
import type { Role } from "../../generated/prisma/client";
type AdminSessionData = { adminId?: string; issuedAt?: number };
const EIGHT_HOURS = 8 * 60 * 60;
function sessionPassword() {
  const password = process.env.SESSION_SECRET;
  if (
    !password ||
    password.length < 32 ||
    (process.env.NODE_ENV === "production" &&
      /^(replace-|change-me)/.test(password))
  )
    throw new Error("Configure a unique SESSION_SECRET before using admin.");
  return password;
}
export async function getAdminSession() {
  return getIronSession<AdminSessionData>(await cookies(), {
    password: sessionPassword(),
    cookieName: "mashariki-admin",
    ttl: EIGHT_HOURS,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
    },
  });
}
export type AdminUserView = {
  id: string;
  email: string;
  name: string;
  role: Role;
};
/** The signed-in, still-active staff member, or null. Sessions end after 8 h. */
export async function currentAdmin(): Promise<AdminUserView | null> {
  const session = await getAdminSession();
  if (
    !session.adminId ||
    !session.issuedAt ||
    Date.now() - session.issuedAt > EIGHT_HOURS * 1000
  )
    return null;
  const user = await db.adminUser.findUnique({
    where: { id: session.adminId },
    select: { id: true, email: true, name: true, role: true, active: true },
  });
  if (!user?.active) return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
/**
 * Guard for every admin page and server action. Unauthenticated users go to
 * the login page; STAFF asking for an ADMIN-only area get a 403 page.
 */
export async function requireAdmin(role: Role = "STAFF") {
  const user = await currentAdmin();
  if (!user) redirect("/admin/login");
  if (role === "ADMIN" && user.role !== "ADMIN") redirect("/admin/forbidden");
  return user;
}
