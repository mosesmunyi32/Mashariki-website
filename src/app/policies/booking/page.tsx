import Link from "next/link";
import { z } from "zod";
import { db } from "@/lib/db";
export const metadata = { title: "Room booking terms" };
export const dynamic = "force-dynamic";
export default async function BookingTerms() {
  const setting = await db.setting.findUnique({ where: { key: "booking" } });
  const booking = z
    .object({ holdMinutes: z.number(), cancellationSummary: z.string() })
    .partial()
    .safeParse(setting?.value);
  const holdMinutes = (booking.success && booking.data.holdMinutes) || 20;
  return (
    <main id="main-content" className="delivery-policy container">
      <span className="eyebrow">ROOM BOOKINGS</span>
      <h1>Before you book.</h1>
      <h2>Payment</h2>
      <p>
        Rooms are paid in full online, in US dollars, through Pesapal’s secure
        hosted checkout (M-Pesa or card). We never see or store your card number
        or M-Pesa PIN.
      </p>
      <h2>Holding your room</h2>
      <p>
        When you continue to payment we hold a room for {holdMinutes} minutes.
        If payment isn’t confirmed in that time, the hold ends and the room is
        released. Your booking is confirmed only after we verify your payment
        with Pesapal, and we email you a confirmation.
      </p>
      <h2>Cancellations and changes</h2>
      <p>
        {(booking.success && booking.data.cancellationSummary) ||
          "Contact Mashariki Pavilion with your booking reference to change or cancel a stay."}{" "}
        Refunds, where applicable, are made to the original payment method.
      </p>
      <h2>Your details</h2>
      <p>
        We use your name, email, phone number and requests to process payment,
        manage your stay, and contact you about your booking. Your booking is
        visible through a private session or with its reference and matching
        email address.
      </p>
      <Link href="/rooms" className="button">
        Back to rooms ↗
      </Link>
    </main>
  );
}
