import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { BookingError } from "../booking/payment-service";
import { Prisma } from "../../generated/prisma/client";
import { logger } from "../logger";
function message(error: unknown) {
  if (error instanceof z.ZodError)
    return error.issues
      .map((issue) =>
        issue.path.length
          ? `${issue.path.join(".")}: ${issue.message}`
          : issue.message,
      )
      .slice(0, 3)
      .join(" · ");
  if (error instanceof BookingError) return error.message;
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
    return "That name or slug is already used.";
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2003"
  )
    return "This item is in use by bookings, so it can’t be deleted. Deactivate it instead.";
  if (error instanceof Error && error.name === "AdminInputError")
    return error.message;
  logger.error({ err: error }, "Admin action failed");
  return "That didn’t work. Please check the details and try again.";
}
export class AdminInputError extends Error {
  name = "AdminInputError";
}
function withParam(path: string, key: string, value: string) {
  const url = new URL(path, "http://admin.local");
  url.searchParams.delete("ok");
  url.searchParams.delete("error");
  url.searchParams.set(key, value.slice(0, 300));
  return `${url.pathname}${url.search}${url.hash}`;
}
/**
 * Run an admin mutation, then return to `back` with an ok/error message. If
 * the mutation returns `{ goTo }`, success lands there instead.
 */
export async function act(
  back: string,
  fn: () => Promise<unknown>,
  ok = "Saved.",
): Promise<never> {
  let target: string;
  try {
    const result = await fn();
    const goTo =
      result && typeof result === "object" && "goTo" in result
        ? String((result as { goTo: unknown }).goTo)
        : back;
    target = withParam(goTo, "ok", ok);
  } catch (error) {
    unstable_rethrow(error);
    target = withParam(back, "error", message(error));
  }
  redirect(target);
}
/** Only same-site admin paths are allowed as return targets. */
export function backPath(form: FormData, fallback: string) {
  const value = String(form.get("back") ?? "");
  return /^\/admin(\/[\w\-/]*)?(\?[\w=&%\-.]*)?$/.test(value)
    ? value
    : fallback;
}
/** "49" / "49.50" / "1,200" (USD) → integer cents. */
export const usdInput = z
  .string()
  .trim()
  .transform((value) => value.replace(/[,\s$]/g, ""))
  .pipe(
    z
      .string()
      .regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter a USD amount like 49 or 49.50."),
  )
  .transform((value) => Math.round(Number(value) * 100));
export const optionalUsdInput = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .pipe(usdInput.nullable());
export function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}
export function checkbox(form: FormData, name: string) {
  return form.get(name) === "on";
}
export function centsToInput(cents: number | null | undefined) {
  return cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);
}
