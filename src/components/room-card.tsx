import Image from "next/image";
import Link from "next/link";
import { formatUsd } from "@/lib/booking/money";
type Room = {
  slug: string;
  name: string;
  description: string;
  images: string[];
  maxAdults: number;
  maxChildren: number;
  pricePerNight: number;
  amenities: string[];
};
export function RoomCard({ room, index = 0 }: { room: Room; index?: number }) {
  return (
    <article className="room-card">
      <Link
        className="room-image"
        href={`/rooms/${room.slug}`}
        aria-label={`Explore ${room.name}`}
      >
        <Image
          src={room.images[0] ?? "/placeholder/standard-room.jpg"}
          unoptimized={(
            room.images[0] ?? "/placeholder/standard-room.jpg"
          ).startsWith("/media/")}
          alt={`Illustrative ${room.name.toLowerCase()} interior; property photography to follow`}
          fill
          sizes="(max-width: 700px) 100vw, (max-width: 1000px) 50vw, 33vw"
        />
        <span className="image-number">0{index + 1} / STAY</span>
      </Link>
      <div className="room-card-body">
        <div className="room-card-title">
          <h3>
            <Link href={`/rooms/${room.slug}`}>{room.name}</Link>
          </h3>
          <span className="room-arrow" aria-hidden="true">
            ↗
          </span>
        </div>
        <p className="room-capacity">
          Up to {room.maxAdults} adults
          {room.maxChildren > 0 ? ` + ${room.maxChildren} child` : ""}
          <span aria-hidden="true"> · </span>
          {room.amenities.slice(0, 2).join(" · ")}
        </p>
        <div className="room-price">
          <span>
            From <strong>{formatUsd(room.pricePerNight)}</strong> / night
          </span>
          <Link href={`/rooms/${room.slug}`} aria-label={`View ${room.name}`}>
            Explore <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
