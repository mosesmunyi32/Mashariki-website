import { headers } from "next/headers";
import { createHash } from "node:crypto";
const globalLimits = globalThis as unknown as {
  foodRateLimits?: Map<string, { count: number; expires: number }>;
};
const limits = (globalLimits.foodRateLimits ??= new Map());
export async function checkRateLimit(action: string, limit = 10) {
  const requestHeaders = await headers();
  const ip =
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = createHash("sha256").update(`${action}:${ip}`).digest("hex");
  const now = Date.now();
  if (limits.size > 10000)
    for (const [key, value] of limits) {
      if (value.expires <= now) limits.delete(key);
    }
  const record = limits.get(key);
  if (record && record.expires > now) {
    if (record.count >= limit)
      throw new Error("Too many requests. Please try again in a minute.");
    record.count++;
  } else {
    if (limits.size > 20000) throw new Error("Please try again shortly.");
    limits.set(key, { count: 1, expires: now + 60000 });
  }
}
