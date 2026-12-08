import { addDays, nairobiToday } from "@/lib/booking/dates";
export function StaySearch({
  checkIn,
  checkOut,
  adults = 2,
  kids = 0,
  roomType,
}: {
  checkIn?: string;
  checkOut?: string;
  adults?: number;
  kids?: number;
  roomType?: string;
}) {
  const today = nairobiToday();
  return (
    <form
      action="/book/room"
      className="stay-search"
      aria-label="Plan your stay"
    >
      <div className="search-intro">
        <span className="eyebrow">MAKE YOURSELF AT HOME</span>
        <span>Your stay begins here.</span>
      </div>
      {roomType && <input type="hidden" name="roomType" value={roomType} />}
      <label>
        CHECK IN
        <input
          aria-label="Check-in date"
          name="checkIn"
          type="date"
          min={today}
          max={addDays(today, 365)}
          defaultValue={checkIn ?? today}
          required
        />
      </label>
      <label>
        CHECK OUT
        <input
          aria-label="Check-out date"
          name="checkOut"
          type="date"
          min={addDays(today, 1)}
          max={addDays(today, 395)}
          defaultValue={checkOut ?? addDays(today, 1)}
          required
        />
      </label>
      <label>
        GUESTS
        <select name="adults" aria-label="Adults" defaultValue={String(adults)}>
          <option value="1">1 adult</option>
          <option value="2">2 adults</option>
          <option value="3">3 adults</option>
          <option value="4">4 adults</option>
        </select>
      </label>
      <label>
        CHILDREN
        <select
          name="children"
          aria-label="Children"
          defaultValue={String(kids)}
        >
          <option value="0">No children</option>
          <option value="1">1 child</option>
          <option value="2">2 children</option>
        </select>
      </label>
      <button type="submit" className="button">
        Check availability <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
