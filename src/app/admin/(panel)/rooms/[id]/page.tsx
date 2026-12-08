import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { nairobiToday } from "@/lib/booking/dates";
import { Flash } from "@/components/admin/flash";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { RoomTypeFields } from "@/components/admin/room-type-fields";
import {
  addBlockAction,
  coverImageAction,
  deleteRoomAction,
  removeBlockAction,
  removeRoomImageAction,
  saveRoomAction,
  updateRoomTypeAction,
  uploadRoomImageAction,
} from "../actions";
export const metadata = { title: "Edit room type" };
const day = (date: Date) => date.toISOString().slice(0, 10);
export default async function RoomTypeEditor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const today = new Date(`${nairobiToday()}T00:00:00Z`);
  const [type, allTypes] = await Promise.all([
    db.roomType.findUnique({
      where: { id },
      include: {
        rooms: {
          orderBy: { name: "asc" },
          include: {
            blocks: {
              where: { endDate: { gt: today } },
              orderBy: { startDate: "asc" },
            },
            stays: {
              where: { holdsInventory: true, checkOut: { gt: today } },
              orderBy: { checkIn: "asc" },
              take: 5,
              include: { booking: true },
            },
          },
        },
      },
    }),
    db.roomType.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  if (!type) notFound();
  const back = `/admin/rooms/${type.id}`;
  return (
    <>
      <header className="admin-header">
        <div>
          <Link href="/admin/rooms" className="text-link">
            ← Rooms & prices
          </Link>
          <h1>{type.name}</h1>
        </div>
        <Link
          href={`/rooms/${type.slug}`}
          className="text-link"
          target="_blank"
        >
          View on website ↗
        </Link>
      </header>
      <Flash params={await searchParams} />
      <section className="admin-card">
        <h2>Details & price</h2>
        <form action={updateRoomTypeAction} className="admin-form">
          <input type="hidden" name="id" value={type.id} />
          <RoomTypeFields type={type} />
          <button className="button button-small">Save changes</button>
        </form>
        <p className="admin-muted">
          Price changes apply to new bookings only; existing bookings keep the
          rate they were booked at.
        </p>
      </section>
      <section className="admin-card">
        <h2>Photos</h2>
        <div className="admin-photos">
          {type.images.map((src, index) => (
            <figure key={src}>
              <div className="admin-photo">
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes="200px"
                  unoptimized={src.startsWith("/media/")}
                />
              </div>
              <figcaption>
                {index === 0 ? (
                  <strong>Cover photo</strong>
                ) : (
                  <form action={coverImageAction}>
                    <input type="hidden" name="id" value={type.id} />
                    <input type="hidden" name="src" value={src} />
                    <button className="text-link">Make cover</button>
                  </form>
                )}
                <form action={removeRoomImageAction}>
                  <input type="hidden" name="id" value={type.id} />
                  <input type="hidden" name="src" value={src} />
                  <ConfirmButton
                    message="Remove this photo?"
                    className="text-link"
                  >
                    Remove
                  </ConfirmButton>
                </form>
              </figcaption>
            </figure>
          ))}
        </div>
        <form
          action={uploadRoomImageAction}
          className="admin-form admin-inline-form"
        >
          <input type="hidden" name="id" value={type.id} />
          <label>
            Add a photo (JPEG, PNG or WebP, up to 5 MB)
            <input
              type="file"
              name="image"
              accept="image/jpeg,image/png,image/webp"
              required
            />
          </label>
          <button className="button button-small">Upload</button>
        </form>
      </section>
      <section className="admin-card">
        <h2>Physical rooms</h2>
        <p className="admin-muted">
          Each physical room can be booked once per night. Guests are assigned a
          free room automatically.
        </p>
        {type.rooms.map((room) => (
          <div key={room.id} className="admin-room">
            <form
              action={saveRoomAction}
              className="admin-form admin-inline-form"
            >
              <input type="hidden" name="roomId" value={room.id} />
              <input type="hidden" name="back" value={back} />
              <label>
                Room
                <input
                  name="name"
                  defaultValue={room.name}
                  required
                  maxLength={40}
                />
              </label>
              <label>
                Type
                <select name="roomTypeId" defaultValue={room.roomTypeId}>
                  {allTypes.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-check">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={room.active}
                />{" "}
                Active
              </label>
              <button className="button button-small button-outline">
                Save
              </button>
            </form>
            <div className="admin-room-meta">
              <span>
                Upcoming bookings:{" "}
                {room.stays.length
                  ? room.stays.map((stay) => (
                      <Link
                        key={stay.bookingId}
                        href={`/admin/bookings/${stay.bookingId}`}
                      >
                        {stay.booking.reference} ({day(stay.checkIn)}→
                        {day(stay.checkOut)}){" "}
                      </Link>
                    ))
                  : "none"}
              </span>
              {room.blocks.map((block) => (
                <form
                  key={block.id}
                  action={removeBlockAction}
                  className="admin-block"
                >
                  <input type="hidden" name="blockId" value={block.id} />
                  <input type="hidden" name="back" value={back} />
                  Blocked {day(block.startDate)} → {day(block.endDate)}:{" "}
                  {block.reason} <button className="text-link">Unblock</button>
                </form>
              ))}
              <form
                action={addBlockAction}
                className="admin-form admin-inline-form"
              >
                <input type="hidden" name="roomId" value={room.id} />
                <input type="hidden" name="back" value={back} />
                <label>
                  Block from
                  <input type="date" name="startDate" required />
                </label>
                <label>
                  until (not including)
                  <input type="date" name="endDate" required />
                </label>
                <label>
                  Reason
                  <input
                    name="reason"
                    required
                    maxLength={200}
                    placeholder="Maintenance"
                  />
                </label>
                <button className="button button-small button-outline">
                  Block dates
                </button>
              </form>
              {!room.stays.length && (
                <form action={deleteRoomAction}>
                  <input type="hidden" name="roomId" value={room.id} />
                  <input type="hidden" name="back" value={back} />
                  <ConfirmButton
                    message={`Delete room ${room.name}? Rooms with booking history can only be deactivated.`}
                    className="text-link"
                  >
                    Delete room
                  </ConfirmButton>
                </form>
              )}
            </div>
          </div>
        ))}
        <form action={saveRoomAction} className="admin-form admin-inline-form">
          <input type="hidden" name="roomTypeId" value={type.id} />
          <input type="hidden" name="back" value={back} />
          <label>
            Add a room
            <input name="name" required maxLength={40} placeholder="e.g. 205" />
          </label>
          <button className="button button-small">Add room</button>
        </form>
      </section>
    </>
  );
}
