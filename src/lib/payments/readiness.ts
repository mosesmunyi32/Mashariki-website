import { foodProvider, providerEnvironment } from "./config";
import { PaymentProviderError } from "./types";
import { paystackSecret } from "../paystack/client";
function pesapalCredentials() {
  if (
    !process.env.PESAPAL_CONSUMER_KEY?.trim() ||
    !process.env.PESAPAL_CONSUMER_SECRET?.trim()
  )
    throw new PaymentProviderError(
      "Online payment is not configured yet.",
      true,
    );
}
function liveNotifications() {
  return Boolean(process.env.SMTP_HOST && process.env.ADMIN_NOTIFY_EMAILS);
}
/** Food delivery checkout. Live mode needs explicit launch flags (SPEC §18). */
export function assertFoodCheckoutReady() {
  const provider = foodProvider();
  const environment = providerEnvironment(provider);
  if (environment === "MOCK") return;
  if (provider === "PAYSTACK") paystackSecret();
  else pesapalCredentials();
  const usdEnabled =
    provider === "PAYSTACK"
      ? process.env.PAYSTACK_USD_ENABLED === "true"
      : process.env.PESAPAL_USD_ENABLED === "true";
  if (
    environment === "LIVE" &&
    (process.env.DELIVERY_LIVE_ENABLED !== "true" ||
      !usdEnabled ||
      !liveNotifications())
  )
    throw new PaymentProviderError(
      "Online orders are not open yet. Please contact Mashariki Pavilion.",
      true,
    );
}
/** Room booking checkout. Always Pesapal, in KES. */
export function assertRoomCheckoutReady() {
  const environment = providerEnvironment("PESAPAL");
  if (environment === "MOCK") return;
  pesapalCredentials();
  if (
    environment === "LIVE" &&
    (process.env.ROOM_BOOKING_LIVE_ENABLED !== "true" ||
      process.env.PESAPAL_USD_ENABLED !== "true" ||
      !liveNotifications())
  )
    throw new PaymentProviderError(
      "Online room booking is not open yet. Please contact Mashariki Pavilion.",
      true,
    );
}
