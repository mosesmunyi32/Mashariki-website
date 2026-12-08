import type { CardGateway, ProviderName } from "./types";
import { PaymentProviderError } from "./types";
import { paystackGateway } from "../paystack/client";
import { pesapalGateway } from "../pesapal/client";
export function getCardGateway(provider: ProviderName): CardGateway {
  if (provider === "PESAPAL") return pesapalGateway;
  if (provider === "PAYSTACK") return paystackGateway;
  // KCB Pay by Link requires merchant approval, a configured notification
  // mechanism, and its own adapter. Never present an inactive gateway as ready.
  throw new PaymentProviderError(
    "This payment provider has not been enabled.",
    true,
  );
}
