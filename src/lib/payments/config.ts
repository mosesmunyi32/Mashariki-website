import { z } from "zod";
import { PaymentProviderError } from "./types";
export type Environment = "MOCK" | "TEST" | "LIVE";
/** Provider for food checkout. Pesapal is the default; Paystack is optional. */
export function foodProvider(): "PESAPAL" | "PAYSTACK" {
  const value = z
    .enum(["pesapal", "paystack"])
    .parse((process.env.PAYMENT_PROVIDER ?? "pesapal").trim().toLowerCase());
  return value === "paystack" ? "PAYSTACK" : "PESAPAL";
}
export function pesapalMode() {
  const mode = z
    .enum(["mock", "sandbox", "live"])
    .parse(process.env.PESAPAL_ENV ?? "mock");
  if (mode === "mock" && process.env.NODE_ENV === "production")
    throw new PaymentProviderError("Mock payments are disabled in production.");
  return mode;
}
export function paystackMode() {
  const mode = z
    .enum(["mock", "test", "live"])
    .parse(process.env.PAYSTACK_MODE ?? "mock");
  if (mode === "mock" && process.env.NODE_ENV === "production")
    throw new PaymentProviderError("Mock payments are disabled in production.");
  return mode;
}
export function providerEnvironment(
  provider: "PESAPAL" | "PAYSTACK" | "KCB_CYBERSOURCE",
): Environment {
  if (provider === "PESAPAL")
    return ({ mock: "MOCK", sandbox: "TEST", live: "LIVE" } as const)[
      pesapalMode()
    ];
  if (provider === "PAYSTACK")
    return ({ mock: "MOCK", test: "TEST", live: "LIVE" } as const)[
      paystackMode()
    ];
  throw new PaymentProviderError("This payment provider has not been enabled.");
}
/** Environment of the active food provider (kept for existing callers). */
export function paymentEnvironment(): Environment {
  return providerEnvironment(foodProvider());
}
/** True only when every configured provider runs against real money. */
export function isLiveMessaging() {
  try {
    return (
      providerEnvironment(foodProvider()) === "LIVE" &&
      providerEnvironment("PESAPAL") === "LIVE"
    );
  } catch {
    return false;
  }
}
export function isMockProvider(provider: "PESAPAL" | "PAYSTACK" | string) {
  if (process.env.NODE_ENV === "production") return false;
  if (provider === "PESAPAL")
    return (process.env.PESAPAL_ENV ?? "mock") === "mock";
  if (provider === "PAYSTACK")
    return (process.env.PAYSTACK_MODE ?? "mock") === "mock";
  return false;
}
