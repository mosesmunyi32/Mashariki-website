"use server";
import { z } from "zod";
import { createHmac } from "node:crypto";
import { redirect } from "next/navigation";
import { setMockPayment } from "@/lib/paystack/mock";
import { paystackSecret } from "@/lib/paystack/client";
import { isMockProvider } from "@/lib/payments/config";
import { refreshPayment } from "@/lib/booking/payment-service";
import { db } from "@/lib/db";
import { POST as paystackWebhook } from "@/app/api/paystack/webhook/route";
import { GET as pesapalIpn } from "@/app/api/pesapal/ipn/route";
export async function completeMockPayment(form: FormData) {
  const input = z
    .object({ token: z.uuid(), outcome: z.enum(["pay", "fail", "cancel"]) })
    .parse({ token: form.get("token"), outcome: form.get("outcome") });
  const mock = await db.mockCardPayment.findUniqueOrThrow({
    where: { token: input.token },
  });
  const payment = await db.payment.findUniqueOrThrow({
    where: { merchantReference: mock.reference },
  });
  if (!isMockProvider(payment.provider))
    throw new Error("Mock payments are unavailable.");
  if (input.outcome === "cancel")
    redirect(`/payment/cancelled?ref=${mock.reference.replace(/-\d+$/, "")}`);
  if (mock.status !== "COMPLETED")
    await db.mockCardPayment.update({
      where: { token: input.token },
      data: { status: input.outcome === "pay" ? "COMPLETED" : "FAILED" },
    });
  if (payment.provider === "PESAPAL") {
    // Exercise the same IPN handler and callback Pesapal uses.
    const query = new URLSearchParams({
      OrderTrackingId: mock.token,
      OrderMerchantReference: mock.reference,
      OrderNotificationType: "IPNCHANGE",
    });
    const response = await pesapalIpn(
      new Request(`http://localhost/api/pesapal/ipn?${query}`),
    );
    if ((await response.json()).status !== 200)
      throw new Error("Mock IPN could not be processed.");
    query.set("OrderNotificationType", "CALLBACKURL");
    redirect(`/payment/callback?${query}`);
  }
  await setMockPayment(
    input.token,
    input.outcome === "pay" ? "COMPLETED" : "FAILED",
  );
  if (input.outcome === "pay") {
    // Exercise exactly the same signed webhook handler used by Paystack.
    const raw = JSON.stringify({
      event: "charge.success",
      data: {
        reference: mock.reference,
        amount: mock.amount,
        currency: mock.currency,
      },
    });
    const signature = createHmac("sha512", paystackSecret())
      .update(raw)
      .digest("hex");
    const response = await paystackWebhook(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": signature },
        body: raw,
      }),
    );
    if (!response.ok) throw new Error("Mock webhook could not be verified.");
  } else await refreshPayment(payment.id);
  redirect(`/payment/callback?reference=${encodeURIComponent(mock.reference)}`);
}
