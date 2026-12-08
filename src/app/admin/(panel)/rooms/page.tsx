import Link from "next/link";
import { db } from "@/lib/db";
import { formatUsd } from "@/lib/booking/money";
import { Flash } from "@/components/admin/flash";
import { RoomTypeFields } from "@/components/admin/room-type-fields";
import { createRoomTypeAction } from "./actions";
export const metadata = { title: "Rooms & prices" };
export default async function Rooms({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const types = await db.roomType.findMany({
    orderBy: { sortOrder: "asc" },
    include: { rooms: { orderBy: { name: "asc" } } },
  });
  return (
    <>
      <header className="admin-header">
        <h1>Rooms & prices</h1>
        <p>All prices are in US dollars.</p>
      </header>
      <Flash params={await searchParams} />
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Room type</th>
              <th>Price / night</th>
              <th>Guests</th>
              <th>Physical rooms</th>
              <th>On website</th>
            </tr>
          </thead>
          <tbody>
            {types.map((type) => (
              <tr key={type.id}>
                <td>
                  <Link href={`/admin/rooms/${type.id}`}>{type.name}</Link>
                </td>
                <td>{formatUsd(type.pricePerNight)}</td>
                <td>
                  {type.maxAdults} adults
                  {type.maxChildren ? ` + ${type.maxChildren} child` : ""}
                </td>
                <td>
                  {type.rooms.filter((room) => room.active).length} active
                  {type.rooms.some((room) => !room.active)
                    ? ` (${type.rooms.filter((room) => !room.active).length} inactive)`
                    : ""}
                  : {type.rooms.map((room) => room.name).join(", ") || "none"}
                </td>
                <td>{type.active ? "Yes" : "Hidden"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="admin-card">
        <summary>
          <h2>Add a room type</h2>
        </summary>
        <form action={createRoomTypeAction} className="admin-form">
          <RoomTypeFields />
          <button className="button button-small">Create room type</button>
        </form>
      </details>
    </>
  );
}
