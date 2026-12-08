"use server";
import { z } from "zod";
import { createHmac } from "node:crypto";
import { redirect } from "next/navigation";
import { setMockPayment, assertMockPayments } from "@/lib/paystack/mock";
import { paystackSecret } from "@/lib/paystack/client";
import { refreshFoodPayment } from "@/lib/booking/food-service";
import { db } from "@/lib/db";
import { POST as webhook } from "@/app/api/paystack/webhook/route";
export async function completeMockPayment(form: FormData) {
  assertMockPayments();
  const input = z
    .object({ token: z.uuid(), outcome: z.enum(["pay", "fail", "cancel"]) })
    .parse({ token: form.get("token"), outcome: form.get("outcome") });
  const mock = await db.mockCardPayment.findUniqueOrThrow({
    where: { token: input.token },
  });
  if (input.outcome === "cancel")
    redirect(`/payment/cancelled?ref=${mock.reference.replace(/-\d+$/, "")}`);
  const reference = await setMockPayment(
    input.token,
    input.outcome === "pay" ? "COMPLETED" : "FAILED",
  );
  if (input.outcome === "pay") {
    // Exercise exactly the same signed webhook handler used by Paystack.
    const raw = JSON.stringify({
      event: "charge.success",
      data: { reference, amount: mock.amount, currency: mock.currency },
    });
    const signature = createHmac("sha512", paystackSecret())
      .update(raw)
      .digest("hex");
    const response = await webhook(
      new Request("http://localhost/api/paystack/webhook", {
        method: "POST",
        headers: { "x-paystack-signature": signature },
        body: raw,
      }),
    );
    if (!response.ok) throw new Error("Mock webhook could not be verified.");
  } else {
    const payment = await db.payment.findUniqueOrThrow({
      where: { merchantReference: reference },
    });
    await refreshFoodPayment(payment.id);
  }
  redirect(`/payment/callback?reference=${encodeURIComponent(reference)}`);
}
