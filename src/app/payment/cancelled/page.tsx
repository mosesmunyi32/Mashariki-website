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
    .regex(/^MPF-[A-Z2-9]{6}$/)
    .safeParse((await searchParams).ref);
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">PAYMENT NOT COMPLETED</span>
      <h1>Your basket can wait.</h1>
      <p>
        Open your saved order to check its status and resume payment while
        checkout is still valid.
      </p>
      <Link
        href={
          reference.success
            ? `/delivery/orders/${reference.data}`
            : "/booking/manage"
        }
        className="button"
      >
        View order & retry ↗
      </Link>
    </main>
  );
}
