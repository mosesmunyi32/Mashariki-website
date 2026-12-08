"use server";
import { requireAdmin } from "@/lib/admin/session";
import { act, field, usdInput } from "@/lib/admin/form";
import { saveSettings } from "@/lib/admin/catalog";
import { testConnection } from "@/lib/pesapal/client";
import { audit } from "@/lib/admin/audit";
import { redirect } from "next/navigation";
export async function saveSettingsAction(form: FormData) {
  const user = await requireAdmin("ADMIN");
  const social = Object.fromEntries(
    ["facebook", "instagram", "tiktok", "x"]
      .map((key) => [key, field(form, `social_${key}`).trim()])
      .filter(([, value]) => value && /^https:\/\//.test(value)),
  );
  await act("/admin/settings", () =>
    saveSettings(user, {
      business: {
        name: field(form, "name"),
        email: field(form, "email"),
        phone: field(form, "phone"),
        whatsapp: field(form, "whatsapp"),
        address: field(form, "address"),
        restaurantHours: field(form, "restaurantHours"),
        loungeHours: field(form, "loungeHours"),
        checkInTime: field(form, "checkInTime"),
        checkOutTime: field(form, "checkOutTime"),
        taxText: field(form, "taxText"),
        mapEmbedUrl: field(form, "mapEmbedUrl"),
        socialLinks: social,
      },
      booking: {
        holdMinutes: field(form, "holdMinutes"),
        eventDepositPercent: field(form, "eventDepositPercent"),
        cancellationSummary: field(form, "cancellationSummary"),
      },
      delivery: {
        currency: "USD",
        deliveryFee: usdInput.parse(field(form, "deliveryFee")),
        minimumOrder: usdInput.parse(field(form, "minimumOrder") || "0"),
      },
    }),
  );
}
export async function testPesapalAction() {
  const user = await requireAdmin("ADMIN");
  const result = await testConnection();
  await audit(user.id, "Pesapal", result.mode, "TEST_CONNECTION", {
    ok: result.ok,
  });
  redirect(
    `/admin/settings?${result.ok ? "ok" : "error"}=${encodeURIComponent(`Pesapal ${result.mode}: ${result.message}`.slice(0, 300))}`,
  );
}
