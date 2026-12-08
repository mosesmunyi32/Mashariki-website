import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { refreshPayment } from "@/lib/booking/payment-service";
import { checkRateLimit } from "@/lib/security/rate-limit";
export const metadata = {
  title: "Confirming payment",
  robots: { index: false, follow: false },
};
const merchantReference = z.string().regex(/^MP[FR]-[A-HJ-NP-Z2-9]{6}-\d+$/);
function bookingPath(type: string, reference: string) {
  return type === "ROOM"
    ? `/booking/room/${reference}`
    : `/delivery/orders/${reference}`;
}
/**
 * Browser return from the payment provider (SPEC §7.5). The query string is
 * never trusted: we look the payment up, confirm its status with the provider
 * on the server, then show the private booking page, which polls if needed.
 */
export default async function PaymentCallback({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const pesapal = z
    .object({
      OrderTrackingId: z.string().min(1).max(100),
      OrderMerchantReference: merchantReference,
    })
    .safeParse(params);
  const paystack = merchantReference.safeParse(params.reference);
  const payment = pesapal.success
    ? await db.payment.findFirst({
        where: {
          provider: "PESAPAL",
          orderTrackingId: pesapal.data.OrderTrackingId,
          merchantReference: pesapal.data.OrderMerchantReference,
        },
        include: { booking: true },
      })
    : paystack.success
      ? await db.payment.findFirst({
          where: { merchantReference: paystack.data, provider: "PAYSTACK" },
          include: { booking: true },
        })
      : null;
  if (payment) {
    try {
      await checkRateLimit("payment-callback", 20);
      await refreshPayment(payment.id);
    } catch {
      /* The private booking page polls and the worker retries. */
    }
    redirect(bookingPath(payment.booking.type, payment.booking.reference));
  }
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">CHECK YOUR PAYMENT</span>
      <h1>Find your booking.</h1>
      <p>
        Use your booking or order reference and email to view its payment
        status.
      </p>
      <Link href="/booking/manage" className="button">
        Find my booking ↗
      </Link>
    </main>
  );
}
