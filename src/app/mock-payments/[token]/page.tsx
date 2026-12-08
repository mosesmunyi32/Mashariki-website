import { notFound } from "next/navigation";
import { z } from "zod";
import { assertMockPayments } from "@/lib/paystack/mock";
import { db } from "@/lib/db";
import { formatUsd } from "@/lib/delivery/config";
import { completeMockPayment } from "./actions";
export const metadata = { title: "Demo card payment" };
export default async function MockCheckout({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  try {
    assertMockPayments();
  } catch {
    notFound();
  }
  const parsed = z.uuid().safeParse((await params).token);
  if (!parsed.success) notFound();
  const mock = await db.mockCardPayment.findUnique({
    where: { token: parsed.data },
  });
  if (!mock) notFound();
  return (
    <main id="main-content" className="payment-demo container">
      <div className="checkout-panel">
        <span className="eyebrow">TEST ENVIRONMENT</span>
        <h1>Demo card checkout</h1>
        <p>
          This simulates Paystack. No real payment will be taken and no food
          will be delivered. Do not enter card details here.
        </p>
        <div className="payment-demo-total">{formatUsd(mock.amount)}</div>
        <p>Reference: {mock.reference}</p>
        <form action={completeMockPayment}>
          <input type="hidden" name="token" value={mock.token} />
          <button name="outcome" value="pay" className="button">
            Simulate successful card payment
          </button>
          <button name="outcome" value="fail" className="text-link">
            Simulate failed payment
          </button>
          <button name="outcome" value="cancel" className="text-link">
            Cancel payment
          </button>
        </form>
      </div>
    </main>
  );
}
