import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { getGuestSession } from "@/lib/security/guest-session";
import { refreshFoodPayment } from "@/lib/booking/food-service";
import { checkRateLimit } from "@/lib/security/rate-limit";
export const metadata = { title: "Confirming payment" };
export default async function PaymentCallback({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = z
    .string()
    .regex(/^MPF-[A-Z2-9]{6}-\d+$/)
    .safeParse((await searchParams).reference);
  if (parsed.success) {
    const session = await getGuestSession();
    const payment = await db.payment.findFirst({
      where: {
        merchantReference: parsed.data,
        provider: "PAYSTACK",
        bookingId: { in: session.orderIds ?? [] },
      },
      include: { booking: true },
    });
    if (payment) {
      try {
        await checkRateLimit("food-callback", 20);
        await refreshFoodPayment(payment.id);
      } catch {
        /* The private order page polls and the worker retries. */
      }
      redirect(`/delivery/orders/${payment.booking.reference}`);
    }
  }
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">CHECK YOUR PAYMENT</span>
      <h1>Find your order.</h1>
      <p>Use your order reference and email to view its payment status.</p>
      <Link href="/booking/manage" className="button">
        Find my order ↗
      </Link>
    </main>
  );
}
