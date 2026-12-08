import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/catalog";
import { formatKes } from "@/lib/booking/money";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { rooms } = await getCatalog();
  const room = rooms.find((room) => room.slug === slug);
  return {
    title: room?.name ?? "Room not found",
    description: room?.description,
  };
}
export default async function RoomDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { rooms, business } = await getCatalog();
  const room = rooms.find((room) => room.slug === slug);
  if (!room) notFound();
  return (
    <main id="main-content" className="room-detail container">
      <Link href="/rooms" className="breadcrumb">
        ← All rooms & suites
      </Link>
      <div className="detail-grid">
        <div className="detail-photo">
          <Image
            src={room.images[0]}
            alt={`Illustrative ${room.name.toLowerCase()} interior`}
            fill
            priority
            sizes="(max-width: 800px) 100vw, 55vw"
          />
        </div>
        <div>
          <span className="eyebrow">YOUR SPACE TO SLOW DOWN</span>
          <h1>{room.name}</h1>
          <p>{room.description}</p>
          <p>
            Up to {room.maxAdults} adults
            {room.maxChildren > 0 ? ` and ${room.maxChildren} child` : ""}
          </p>
          <ul className="amenities">
            {room.amenities.map((amenity) => (
              <li key={amenity}>{amenity}</li>
            ))}
          </ul>
          <div className="detail-price">
            From <strong>{formatKes(room.pricePerNight)}</strong> / night
          </div>
          <p className="detail-policy">
            Check-in {business.checkInTime} · Check-out {business.checkOutTime}
            <br />
            {business.taxText}
          </p>
          <p className="preview-notice">Book from the best</p>
          <a href={`mailto:${business.email}`} className="button">
            Enquire about a stay <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </main>
  );
}
