import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { StaySearch } from "@/components/stay-search";
import { RoomBookingForm } from "@/components/room-booking-form";
import {
  findAvailableRoomTypes,
  roomSearchSchema,
} from "@/lib/booking/room-service";
import { formatUsd } from "@/lib/booking/money";
import { addDays, nairobiToday } from "@/lib/booking/dates";
import { providerEnvironment } from "@/lib/payments/config";
export const metadata: Metadata = {
  title: "Book a room",
  description:
    "Check availability and book your room at Mashariki Pavilion. Pay securely with Pesapal.",
};
export const dynamic = "force-dynamic";
function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
function longDate(value: string) {
  return new Intl.DateTimeFormat("en-KE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
export default async function BookRoom({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const roomType = first(params.roomType)?.match(/^[a-z0-9-]{1,80}$/)?.[0];
  const searched = Boolean(first(params.checkIn) || first(params.checkOut));
  // Without dates (e.g. from a room page), default to tonight in Nairobi.
  const today = nairobiToday();
  const search = roomSearchSchema.safeParse({
    checkIn: first(params.checkIn) ?? today,
    checkOut: first(params.checkOut) ?? addDays(today, 1),
    adults: first(params.adults) ?? 2,
    children: first(params.children) ?? 0,
  });
  const available = search.success
    ? await findAvailableRoomTypes(search.data)
    : [];
  const selected = available.find((room) => room.slug === roomType);
  const mock = providerEnvironment("PESAPAL") === "MOCK";
  const query = (slug: string) =>
    search.success
      ? `/book/room?${new URLSearchParams({
          checkIn: search.data.checkIn,
          checkOut: search.data.checkOut,
          adults: String(search.data.adults),
          children: String(search.data.children),
          roomType: slug,
        })}#guest-details`
      : "/book/room";
  return (
    <main id="main-content" className="book-room-page">
      <section className="page-intro container">
        <Link href="/rooms" className="breadcrumb">
          Home / Stay / Book
        </Link>
        <span className="eyebrow">RESERVE YOUR ROOM</span>
        <h1>
          Book your stay.
          <br />
          <em>We’ll take it from here.</em>
        </h1>
        <p>
          Choose your dates and guests to see which rooms are free. Prices shown
          are the total for your whole stay.
        </p>
      </section>
      <div className="container">
        {mock && (
          <p className="preview-notice" role="note">
            <strong>Demo booking.</strong> Payments are simulated and no room is
            reserved.
          </p>
        )}
        <StaySearch
          checkIn={search.success ? search.data.checkIn : first(params.checkIn)}
          checkOut={
            search.success ? search.data.checkOut : first(params.checkOut)
          }
          adults={search.success ? search.data.adults : 2}
          kids={search.success ? search.data.children : 0}
          roomType={roomType}
        />
        {searched && !search.success && (
          <div className="form-error form-issues" role="alert">
            {search.error.issues[0]?.message ??
              "Please check your dates and guests."}
          </div>
        )}
        {search.success && (
          <>
            <h2 className="room-results-title">
              {available.length
                ? `${available.length} room type${available.length === 1 ? "" : "s"} available`
                : "No rooms are free for those dates"}
            </h2>
            {!available.length && (
              <p className="checkout-help">
                Try different dates or fewer guests, or contact us and we’ll
                help you find a stay.
              </p>
            )}
            <div className="room-options">
              {available.map((room) => (
                <article
                  key={room.id}
                  className={`room-option${room.slug === selected?.slug ? " is-selected" : ""}`}
                >
                  <div className="room-option-photo">
                    <Image
                      src={room.images[0] ?? "/placeholder/standard-room.jpg"}
                      unoptimized={(
                        room.images[0] ?? "/placeholder/standard-room.jpg"
                      ).startsWith("/media/")}
                      alt={`Illustrative ${room.name.toLowerCase()} interior`}
                      fill
                      sizes="(max-width: 900px) 100vw, 220px"
                    />
                  </div>
                  <div>
                    <h2>{room.name}</h2>
                    <p>
                      Up to {room.maxAdults} adults
                      {room.maxChildren > 0
                        ? ` + ${room.maxChildren} child`
                        : ""}{" "}
                      · {room.amenities.slice(0, 3).join(" · ")}
                    </p>
                    {room.roomsLeft <= 2 && (
                      <p>Only {room.roomsLeft} left for these dates.</p>
                    )}
                  </div>
                  <div className="room-option-price">
                    <span>
                      {formatUsd(room.pricePerNight)} × {room.nights} night
                      {room.nights === 1 ? "" : "s"}
                    </span>
                    <strong>{formatUsd(room.total)}</strong>
                    {room.slug === selected?.slug ? (
                      <span>Selected</span>
                    ) : (
                      <Link
                        className="button button-small"
                        href={query(room.slug)}
                        aria-label={`Select ${room.name}`}
                      >
                        Select <span aria-hidden="true">↗</span>
                      </Link>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {search.success && roomType && !selected && available.length > 0 && (
          <p className="form-error" role="alert">
            That room type isn’t available for these dates. Please choose
            another.
          </p>
        )}
        {search.success && selected && (
          <section
            id="guest-details"
            className="room-checkout"
            aria-labelledby="review-heading"
          >
            <div className="checkout-panel">
              <span className="eyebrow">YOUR STAY</span>
              <h2 id="review-heading">Review your booking</h2>
              <dl className="order-totals">
                <div>
                  <dt>Room</dt>
                  <dd>{selected.name}</dd>
                </div>
                <div>
                  <dt>Check-in</dt>
                  <dd>{longDate(search.data.checkIn)}</dd>
                </div>
                <div>
                  <dt>Check-out</dt>
                  <dd>{longDate(search.data.checkOut)}</dd>
                </div>
                <div>
                  <dt>Guests</dt>
                  <dd>
                    {search.data.adults} adult
                    {search.data.adults === 1 ? "" : "s"}
                    {search.data.children
                      ? `, ${search.data.children} child${search.data.children === 1 ? "" : "ren"}`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt>
                    {formatUsd(selected.pricePerNight)} × {selected.nights}{" "}
                    night{selected.nights === 1 ? "" : "s"}
                  </dt>
                  <dd>{formatUsd(selected.total)}</dd>
                </div>
                <div className="grand-total">
                  <dt>Total due now (USD)</dt>
                  <dd>{formatUsd(selected.total)}</dd>
                </div>
              </dl>
            </div>
            <div className="checkout-panel">
              <span className="eyebrow">YOUR DETAILS</span>
              <h2>Who’s staying?</h2>
              <RoomBookingForm
                search={search.data}
                roomType={selected.slug}
                total={selected.total}
                mock={mock}
              />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
