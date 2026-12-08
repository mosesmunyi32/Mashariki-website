import Link from "next/link";
import { z } from "zod";
export const metadata = { title: "Payment not completed" };
export default async function PaymentCancelled({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const reference = z
    .string()
    .regex(/^MP[FR]-[A-HJ-NP-Z2-9]{6}$/)
    .safeParse((await searchParams).ref);
  const room = reference.success && reference.data.startsWith("MPR-");
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">PAYMENT NOT COMPLETED</span>
      <h1>
        {room
          ? "Your room is held for a little while."
          : "Your basket can wait."}
      </h1>
      <p>
        Open your saved {room ? "booking" : "order"} to check its status and
        resume payment while the hold is still valid.
      </p>
      <Link
        href={
          reference.success
            ? room
              ? `/booking/room/${reference.data}`
              : `/delivery/orders/${reference.data}`
            : "/booking/manage"
        }
        className="button"
      >
        {room ? "View booking & retry ↗" : "View order & retry ↗"}
      </Link>
    </main>
  );
}
