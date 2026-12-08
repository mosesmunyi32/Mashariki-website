import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { getCatalog } from "@/lib/catalog";
import { RoomCard } from "@/components/room-card";
import { StaySearch } from "@/components/stay-search";
export const metadata: Metadata = {
  title: "Rooms & Suites",
  description:
    "Explore Standard and Deluxe rooms, Premium and Executive suites at Mashariki Pavilion.",
};
const searchSchema = z.object({
  adults: z.coerce.number().int().min(1).max(4).default(2),
});
export default async function Rooms({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = searchSchema.safeParse(await searchParams);
  const { rooms } = await getCatalog();
  const matchingRooms = search.success
    ? rooms.filter((room) => room.maxAdults >= search.data.adults)
    : rooms;
  return (
    <main id="main-content">
      <section className="page-intro container">
        <Link href="/" className="breadcrumb">
          Home / Stay
        </Link>
        <span className="eyebrow">MAKE YOURSELF AT HOME</span>
        <h1>
          A restful night.
          <br />
          <em>A fresh beginning.</em>
        </h1>
        <p>
          Explore our rooms and suites. Find a little space that feels like
          yours.
        </p>
      </section>
      <div className="container">
        <StaySearch />
        <p className="preview-notice">book from the best</p>
        <div className="room-grid catalog-grid">
          {matchingRooms.map((room, index) => (
            <RoomCard key={room.id} room={room} index={index} />
          ))}
        </div>
      </div>
    </main>
  );
}
