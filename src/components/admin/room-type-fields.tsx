import { centsToInput } from "@/lib/admin/form";
type RoomType = {
  name: string;
  slug: string;
  description: string;
  amenities: string[];
  maxAdults: number;
  maxChildren: number;
  pricePerNight: number;
  active: boolean;
  sortOrder: number;
};
export function RoomTypeFields({ type }: { type?: RoomType }) {
  return (
    <>
      <div className="admin-grid">
        <label>
          Name
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={type?.name}
          />
        </label>
        <label>
          Web address (slug)
          <input
            name="slug"
            required
            maxLength={80}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="deluxe-room"
            defaultValue={type?.slug}
          />
        </label>
        <label>
          Price per night (USD)
          <input
            name="pricePerNight"
            required
            inputMode="decimal"
            placeholder="49.00"
            defaultValue={centsToInput(type?.pricePerNight)}
          />
        </label>
        <label>
          Max adults
          <input
            name="maxAdults"
            type="number"
            min={1}
            max={10}
            required
            defaultValue={type?.maxAdults ?? 2}
          />
        </label>
        <label>
          Max children
          <input
            name="maxChildren"
            type="number"
            min={0}
            max={10}
            required
            defaultValue={type?.maxChildren ?? 0}
          />
        </label>
        <label>
          Sort order
          <input
            name="sortOrder"
            type="number"
            min={0}
            max={999}
            defaultValue={type?.sortOrder ?? 0}
          />
        </label>
      </div>
      <label>
        Description
        <textarea
          name="description"
          required
          minLength={10}
          maxLength={2000}
          defaultValue={type?.description}
        />
      </label>
      <label>
        Amenities (one per line)
        <textarea
          name="amenities"
          maxLength={1500}
          defaultValue={type?.amenities.join("\n")}
        />
      </label>
      <label className="admin-check">
        <input
          type="checkbox"
          name="active"
          defaultChecked={type?.active ?? true}
        />{" "}
        Bookable on the website
      </label>
    </>
  );
}
