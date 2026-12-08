import { compare, hash } from "bcryptjs";
import { z } from "zod";
import { db } from "../db";
import { getAdminSession } from "./session";
// A real bcrypt hash of a random value, so unknown emails cost the same time.
const DUMMY_HASH =
  "$2b$12$4.G4KD9lzLdevr/Y115xGOJLs6drIumUNP90/V18MaUpzZaoPP8ny";
export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(72, "Use at most 72 characters.");
export function hashPassword(password: string) {
  return hash(passwordSchema.parse(password), 12);
}
const store = globalThis as unknown as {
  adminLoginFailures?: Map<string, { count: number; until: number }>;
};
const loginFailures = (store.adminLoginFailures ??= new Map());
/** Locks an email for 15 minutes after 5 failed attempts. */
function lockedOut(email: string) {
  const record = loginFailures.get(email);
  return Boolean(record && record.count >= 5 && record.until > Date.now());
}
function recordFailure(email: string) {
  const record = loginFailures.get(email);
  const fresh = !record || record.until <= Date.now();
  loginFailures.set(email, {
    count: fresh ? 1 : record.count + 1,
    until: Date.now() + 15 * 60000,
  });
  if (loginFailures.size > 5000)
    for (const [key, value] of loginFailures)
      if (value.until <= Date.now()) loginFailures.delete(key);
}
/** Returns true on success. Error messages stay generic (SPEC §4.2). */
export async function signIn(emailInput: string, password: string) {
  const email = emailInput.trim().toLowerCase().slice(0, 200);
  if (lockedOut(email)) return false;
  const user = await db.adminUser.findUnique({ where: { email } });
  const valid = await compare(
    password.slice(0, 72),
    user?.passwordHash ?? DUMMY_HASH,
  );
  if (!user || !user.active || !valid) {
    recordFailure(email);
    return false;
  }
  loginFailures.delete(email);
  const session = await getAdminSession();
  session.adminId = user.id;
  session.issuedAt = Date.now();
  await session.save();
  await db.adminUser.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await db.auditLog.create({
    data: {
      actorType: "ADMIN",
      actorId: user.id,
      entity: "AdminUser",
      entityId: user.id,
      action: "LOGIN",
      data: {},
    },
  });
  return true;
}
export async function signOut() {
  const session = await getAdminSession();
  session.destroy();
}
