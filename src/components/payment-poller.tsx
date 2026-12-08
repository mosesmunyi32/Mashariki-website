"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
export function PaymentPoller({ reference }: { reference: string }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    let stopped = false;
    let count = 0;
    const controller = new AbortController();
    async function check() {
      if (stopped) return;
      try {
        const response = await fetch(
          `/api/payments/status?reference=${encodeURIComponent(reference)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (response.ok) {
          const result = await response.json();
          if (result.status !== "PENDING_PAYMENT") {
            router.refresh();
            return;
          }
        }
      } catch {
        /* Retain the pending message through a temporary outage. */
      }
      count++;
      if (count >= 20) {
        if (!stopped) setTimedOut(true);
        return;
      }
      timer = setTimeout(check, 3000);
    }
    let timer = setTimeout(check, 3000);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [reference, router]);
  return (
    <p className="checkout-help" role="status">
      {timedOut
        ? "Payment is still processing. You can return with your order reference and email; we’ll email you after confirmation."
        : "Checking with the payment provider. Your order is confirmed only once payment is verified."}
    </p>
  );
}
