"use server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin/session";
import { act, field, usdInput } from "@/lib/admin/form";
import {
  advanceDelivery,
  advanceStay,
  cancelBooking,
  confirmManually,
  refundPayment,
  resendConfirmation,
} from "@/lib/booking/admin-service";
import { refreshPayment } from "@/lib/booking/payment-service";
import { db } from "@/lib/db";
const id = (form: FormData) =>
  z.string().min(1).max(40).parse(field(form, "id"));
const back = (form: FormData) => `/admin/bookings/${id(form)}`;
export async function confirmAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    back(form),
    () => confirmManually(id(form), user, field(form, "note")),
    "Booking confirmed.",
  );
}
export async function cancelAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    back(form),
    () => cancelBooking(id(form), user, field(form, "note")),
    "Booking cancelled and inventory released.",
  );
}
export async function advanceStayAction(form: FormData) {
  const user = await requireAdmin();
  await act(back(form), () => advanceStay(id(form), user), "Stay updated.");
}
export async function advanceDeliveryAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    back(form),
    () => advanceDelivery(id(form), user),
    "Delivery status updated.",
  );
}
export async function resendAction(form: FormData) {
  const user = await requireAdmin();
  await act(
    back(form),
    () => resendConfirmation(id(form), user),
    "Confirmation email queued.",
  );
}
export async function refreshAction(form: FormData) {
  await requireAdmin();
  await act(
    back(form),
    async () => {
      const payment = await db.payment.findFirstOrThrow({
        where: { id: field(form, "paymentId"), bookingId: id(form) },
      });
      await refreshPayment(payment.id);
    },
    "Payment status checked with the provider.",
  );
}
export async function refundAction(form: FormData) {
  const user = await requireAdmin("ADMIN");
  await act(
    back(form),
    async () => {
      const payment = await db.payment.findFirstOrThrow({
        where: { id: field(form, "paymentId"), bookingId: id(form) },
      });
      await refundPayment(payment.id, user, {
        amount: usdInput.parse(field(form, "amount")),
        remarks: field(form, "remarks"),
      });
    },
    "Refund accepted by Pesapal. It now awaits Pesapal’s approval and processing.",
  );
}
