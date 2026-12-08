import { z } from "zod";
import { db } from "@/lib/db";
import { getGuestSession } from "@/lib/security/guest-session";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { refreshFoodPayment } from "@/lib/booking/food-service";
export async function GET(request: Request) {
  try {
    await checkRateLimit("food-poll", 40);
    const reference = z
      .string()
      .regex(/^MPF-[A-Z2-9]{6}$/)
      .parse(new URL(request.url).searchParams.get("reference"));
    const session = await getGuestSession();
    const order = await db.booking.findFirst({
      where: { reference, id: { in: session.orderIds ?? [] }, type: "FOOD" },
      include: {
        payments: {
          where: { status: { in: ["INITIATED", "PENDING"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (!order)
      return Response.json({ error: "Order not found" }, { status: 404 });
    let status = order.status;
    if (order.payments[0]) {
      try {
        status = (await refreshFoodPayment(order.payments[0].id))
          .status as typeof status;
      } catch {
        /* Worker will reconcile a provider outage. */
      }
    }
    return Response.json(
      { status },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "Unable to check order" }, { status: 400 });
  }
}
