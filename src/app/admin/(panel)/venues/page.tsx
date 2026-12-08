import { db } from "@/lib/db";
import { centsToInput } from "@/lib/admin/form";
import { Flash } from "@/components/admin/flash";
import { saveAddOnAction, saveVenueAction, venueImageAction } from "./actions";
export const metadata = { title: "Venues & add-ons" };
const sessions = [
  ["priceMorning", "Morning"],
  ["priceAfternoon", "Afternoon"],
  ["priceEvening", "Evening"],
  ["priceFullDay", "Full day"],
] as const;
export default async function Venues({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [venues, addOns] = await Promise.all([
    db.venue.findMany({ orderBy: { sortOrder: "asc" } }),
    db.addOn.findMany({ orderBy: { name: "asc" }, include: { venues: true } }),
  ]);
  const addOnForm = (addOn?: (typeof addOns)[number]) => (
    <form action={saveAddOnAction} className="admin-form">
      {addOn && <input type="hidden" name="id" value={addOn.id} />}
      <div className="admin-grid">
        <label>
          Name
          <input
            name="name"
            required
            maxLength={80}
            defaultValue={addOn?.name}
          />
        </label>
        <label>
          Price (USD)
          <input
            name="price"
            required
            inputMode="decimal"
            defaultValue={centsToInput(addOn?.price)}
          />
        </label>
        <label>
          Charged
          <select name="priceType" defaultValue={addOn?.priceType ?? "FLAT"}>
            <option value="FLAT">Once per event</option>
            <option value="PER_GUEST">Per guest</option>
          </select>
        </label>
      </div>
      <label>
        Description
        <input
          name="description"
          maxLength={500}
          defaultValue={addOn?.description}
        />
      </label>
      <fieldset className="admin-check-row">
        <legend>Available at</legend>
        {venues.map((venue) => (
          <label key={venue.id} className="admin-check">
            <input
              type="checkbox"
              name="venueIds"
              value={venue.id}
              defaultChecked={
                addOn
                  ? addOn.venues.some((link) => link.venueId === venue.id)
                  : true
              }
            />{" "}
            {venue.name}
          </label>
        ))}
        <label className="admin-check">
          <input
            type="checkbox"
            name="active"
            defaultChecked={addOn?.active ?? true}
          />{" "}
          Active
        </label>
      </fieldset>
      <button className="button button-small button-outline">
        {addOn ? "Save add-on" : "Create add-on"}
      </button>
    </form>
  );
  return (
    <>
      <header className="admin-header">
        <h1>Venues & add-ons</h1>
        <p>Session prices in USD. Leave a session blank if it isn’t offered.</p>
      </header>
      <Flash params={await searchParams} />
      {venues.map((venue) => (
        <section className="admin-card" key={venue.id}>
          <h2>{venue.name}</h2>
          <form action={saveVenueAction} className="admin-form">
            <input type="hidden" name="id" value={venue.id} />
            <div className="admin-grid">
              <label>
                Name
                <input
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={venue.name}
                />
              </label>
              <label>
                Seated capacity
                <input
                  name="capacitySeated"
                  type="number"
                  min={1}
                  required
                  defaultValue={venue.capacitySeated}
                />
              </label>
              <label>
                Standing capacity
                <input
                  name="capacityStanding"
                  type="number"
                  min={1}
                  required
                  defaultValue={venue.capacityStanding}
                />
              </label>
              {sessions.map(([name, label]) => (
                <label key={name}>
                  {label} (USD)
                  <input
                    name={name}
                    inputMode="decimal"
                    defaultValue={centsToInput(venue[name])}
                  />
                </label>
              ))}
              <label>
                Sort order
                <input
                  name="sortOrder"
                  type="number"
                  min={0}
                  max={999}
                  defaultValue={venue.sortOrder}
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
                defaultValue={venue.description}
              />
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={venue.active}
              />{" "}
              Shown on the website
            </label>
            <button className="button button-small">Save venue</button>
          </form>
          <form
            action={venueImageAction}
            className="admin-form admin-inline-form"
          >
            <input type="hidden" name="id" value={venue.id} />
            <label>
              Replace the main photo (JPEG, PNG or WebP, up to 5 MB)
              <input
                type="file"
                name="image"
                accept="image/jpeg,image/png,image/webp"
                required
              />
            </label>
            <button className="button button-small button-outline">
              Upload
            </button>
          </form>
        </section>
      ))}
      <section className="admin-card">
        <h2>Add-ons</h2>
        {addOns.map((addOn) => (
          <div key={addOn.id} className="admin-room">
            {addOnForm(addOn)}
          </div>
        ))}
        <details>
          <summary>New add-on</summary>
          {addOnForm()}
        </details>
      </section>
    </>
  );
}
