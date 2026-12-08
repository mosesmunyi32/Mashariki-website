import { notFound } from "next/navigation";
import { z } from "zod";
import { isMockProvider } from "@/lib/payments/config";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/booking/money";
import { completeMockPayment } from "./actions";
export const metadata = {
  title: "Demo payment",
  robots: { index: false, follow: false },
};
export default async function MockCheckout({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const parsed = z.uuid().safeParse((await params).token);
  if (!parsed.success) notFound();
  const mock = await db.mockCardPayment.findUnique({
    where: { token: parsed.data },
  });
  if (!mock) notFound();
  const payment = await db.payment.findUnique({
    where: { merchantReference: mock.reference },
  });
  if (!payment || !isMockProvider(payment.provider)) notFound();
  const pesapal = payment.provider === "PESAPAL";
  return (
    <main id="main-content" className="payment-demo container">
      <div className="checkout-panel">
        <span className="eyebrow">TEST ENVIRONMENT</span>
        <h1>{pesapal ? "Demo Pesapal checkout" : "Demo card checkout"}</h1>
        <p>
          This simulates {pesapal ? "Pesapal (M-Pesa or card)" : "Paystack"}. No
          real payment will be taken and nothing will be booked or delivered. Do
          not enter card or M-Pesa details here.
        </p>
        <div className="payment-demo-total">
          {formatMoney(mock.amount, mock.currency)}
        </div>
        <p>Reference: {mock.reference}</p>
        <form action={completeMockPayment}>
          <input type="hidden" name="token" value={mock.token} />
          <button name="outcome" value="pay" className="button">
            Simulate successful payment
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
