import type { CardGateway } from "./types";
import { paystackGateway } from "../paystack/client";
export function getCardGateway(
  provider: "PAYSTACK" | "PESAPAL" | "KCB_CYBERSOURCE" = "PAYSTACK",
): CardGateway {
  if (provider === "PAYSTACK") return paystackGateway;
  // KCB Pay by Link requires merchant approval, a configured notification
  // mechanism, and its own adapter. Never present an inactive gateway as ready.
  throw new Error("This payment provider has not been enabled.");
}
