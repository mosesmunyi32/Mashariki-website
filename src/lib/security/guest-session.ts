import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
export async function getGuestSession() {
  const password = process.env.SESSION_SECRET;
  if (
    !password ||
    password.length < 32 ||
    (process.env.NODE_ENV === "production" &&
      /^(replace-|change-me)/.test(password))
  )
    throw new Error(
      "Configure a unique SESSION_SECRET before enabling checkout.",
    );
  return getIronSession<{ orderIds?: string[] }>(await cookies(), {
    password,
    cookieName: "mashariki-guest",
    ttl: 8 * 60 * 60,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  });
}
export async function authorizeOrder(id: string) {
  const session = await getGuestSession();
  session.orderIds = [...new Set([id, ...(session.orderIds ?? [])])].slice(
    0,
    8,
  );
  await session.save();
}
