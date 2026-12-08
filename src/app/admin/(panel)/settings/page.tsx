import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { centsToInput } from "@/lib/admin/form";
import { getCatalog } from "@/lib/catalog";
import { Flash } from "@/components/admin/flash";
import { pesapalMode, foodProvider } from "@/lib/payments/config";
import { ipnUrl } from "@/lib/pesapal/client";
import {
  runtimeDeliveryConfig,
  defaultDeliveryConfig,
} from "@/lib/delivery/config";
import { saveSettingsAction, testPesapalAction } from "./actions";
export const metadata = { title: "Settings" };
function safe<T>(fn: () => T, fallback: T) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin("ADMIN");
  const [{ business }, bookingRow, deliveryRow, pesapalRow, currencyRow] =
    await Promise.all([
      getCatalog(),
      db.setting.findUnique({ where: { key: "booking" } }),
      db.setting.findUnique({ where: { key: "delivery" } }),
      db.setting.findUnique({ where: { key: "pesapal" } }),
      db.setting.findUnique({ where: { key: "currency" } }),
    ]);
  const booking = z
    .object({
      holdMinutes: z.number(),
      eventDepositPercent: z.number(),
      cancellationSummary: z.string(),
    })
    .catch({
      holdMinutes: 20,
      eventDepositPercent: 50,
      cancellationSummary: "",
    })
    .parse(bookingRow?.value);
  const delivery = safe(
    () => runtimeDeliveryConfig(deliveryRow?.value),
    defaultDeliveryConfig,
  );
  const mode = safe(() => pesapalMode(), "not configured" as const);
  const stored = z
    .record(z.string(), z.object({ ipnId: z.string(), url: z.string() }))
    .catch({})
    .parse(pesapalRow?.value ?? {});
  const ipn =
    process.env.PESAPAL_IPN_ID?.trim() ||
    (mode === "sandbox" || mode === "live" ? stored[mode]?.ipnId : undefined);
  const rate = z
    .object({ convertedFromKesRate: z.number() })
    .safeParse(currencyRow?.value);
  return (
    <>
      <header className="admin-header">
        <h1>Settings</h1>
      </header>
      <Flash params={await searchParams} />
      <section className="admin-card">
        <h2>Pesapal</h2>
        <dl className="admin-dl">
          <dt>Environment</dt>
          <dd>
            {mode}
            {mode === "mock"
              ? " (simulated payments, not allowed in production)"
              : ""}
          </dd>
          <dt>Food checkout provider</dt>
          <dd>{safe(() => foodProvider(), "PESAPAL").toLowerCase()}</dd>
          <dt>Registered IPN id</dt>
          <dd>
            {ipn ??
              "Not registered yet (registers on first payment or with “Test connection”)"}
          </dd>
          <dt>IPN URL</dt>
          <dd>{safe(() => ipnUrl(), "PUBLIC_BASE_URL is invalid")}</dd>
          <dt>Currency</dt>
          <dd>
            USD
            {rate.success
              ? ` (prices converted from KES at ${rate.data.convertedFromKesRate} KES = 1 USD)`
              : ""}
          </dd>
          <dt>Live switches</dt>
          <dd>
            USD enabled:{" "}
            {process.env.PESAPAL_USD_ENABLED === "true" ? "yes" : "no"} · Rooms
            live:{" "}
            {process.env.ROOM_BOOKING_LIVE_ENABLED === "true" ? "yes" : "no"} ·
            Food live:{" "}
            {process.env.DELIVERY_LIVE_ENABLED === "true" ? "yes" : "no"}
          </dd>
        </dl>
        <p className="admin-muted">
          Keys and environment are set in the server’s .env file, never here.
        </p>
        <form action={testPesapalAction}>
          <button className="button button-small button-outline">
            Test connection
          </button>
        </form>
      </section>
      <form action={saveSettingsAction} className="admin-form">
        <section className="admin-card">
          <h2>Business details</h2>
          <div className="admin-grid">
            <label>
              Name
              <input name="name" required defaultValue={business.name} />
            </label>
            <label>
              Email
              <input
                name="email"
                type="email"
                required
                defaultValue={business.email}
              />
            </label>
            <label>
              Phone
              <input
                name="phone"
                defaultValue={business.phone}
                placeholder="+254…"
              />
            </label>
            <label>
              WhatsApp
              <input
                name="whatsapp"
                defaultValue={business.whatsapp}
                placeholder="+254…"
              />
            </label>
            <label>
              Restaurant hours
              <input
                name="restaurantHours"
                defaultValue={business.restaurantHours}
              />
            </label>
            <label>
              Lounge hours
              <input name="loungeHours" defaultValue={business.loungeHours} />
            </label>
            <label>
              Check-in time
              <input
                name="checkInTime"
                type="time"
                required
                defaultValue={business.checkInTime}
              />
            </label>
            <label>
              Check-out time
              <input
                name="checkOutTime"
                type="time"
                required
                defaultValue={business.checkOutTime}
              />
            </label>
          </div>
          <label>
            Address
            <input name="address" defaultValue={business.address} />
          </label>
          <label>
            Tax note
            <input name="taxText" defaultValue={business.taxText} />
          </label>
          <label>
            Google Maps embed link
            <input
              name="mapEmbedUrl"
              defaultValue={business.mapEmbedUrl}
              placeholder="https://www.google.com/maps/embed?pb=…"
            />
          </label>
          <div className="admin-grid">
            {["facebook", "instagram", "tiktok", "x"].map((key) => (
              <label key={key}>
                {key === "x"
                  ? "X (Twitter)"
                  : key[0].toUpperCase() + key.slice(1)}{" "}
                link
                <input
                  name={`social_${key}`}
                  type="url"
                  defaultValue={business.socialLinks[key] ?? ""}
                  placeholder="https://"
                />
              </label>
            ))}
          </div>
        </section>
        <section className="admin-card">
          <h2>Bookings & delivery</h2>
          <div className="admin-grid">
            <label>
              Room hold while paying (minutes)
              <input
                name="holdMinutes"
                type="number"
                min={5}
                max={120}
                required
                defaultValue={booking.holdMinutes}
              />
            </label>
            <label>
              Event deposit (%)
              <input
                name="eventDepositPercent"
                type="number"
                min={0}
                max={100}
                required
                defaultValue={booking.eventDepositPercent}
              />
            </label>
            <label>
              Delivery fee (USD)
              <input
                name="deliveryFee"
                required
                inputMode="decimal"
                defaultValue={centsToInput(delivery.deliveryFee)}
              />
            </label>
            <label>
              Minimum food order (USD)
              <input
                name="minimumOrder"
                inputMode="decimal"
                defaultValue={centsToInput(delivery.minimumOrder)}
              />
            </label>
          </div>
          <label>
            Cancellation policy (shown on the booking terms page)
            <textarea
              name="cancellationSummary"
              maxLength={1000}
              defaultValue={booking.cancellationSummary}
            />
          </label>
        </section>
        <button className="button">Save settings</button>
      </form>
    </>
  );
}
