"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { reviewFoodOrder, checkoutFoodOrder } from "@/app/order-food/actions";
import { useHydrated } from "./use-hydrated";
import { deliveryAreas } from "@/lib/delivery/config";
import type { FoodInput } from "@/lib/delivery/validation";
type Menu = {
  id: string;
  name: string;
  items: {
    id: string;
    name: string;
    description: string;
    priceLabel: string | null;
  }[];
}[];
type Quote = NonNullable<Awaited<ReturnType<typeof reviewFoodOrder>>["quote"]>;
export function FoodOrderForm({
  categories,
  checkoutKey: initialCheckoutKey,
  provider = "PESAPAL",
  deliveryLabel,
  minimumLabel,
}: {
  categories: Menu;
  checkoutKey: string;
  deliveryLabel: string;
  minimumLabel: string | null;
  provider?: "PESAPAL" | "PAYSTACK";
}) {
  const hydrated = useHydrated();
  const [checkoutKey, setCheckoutKey] = useState(initialCheckoutKey);
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [details, setDetails] = useState<FoodInput | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [savedReference, setSavedReference] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const count = Object.values(basket).reduce(
    (sum, quantity) => sum + quantity,
    0,
  );
  useEffect(() => {
    if (quote)
      document
        .getElementById("review-heading")
        ?.scrollIntoView({ block: "start" });
  }, [quote]);
  function changeQuantity(id: string, delta: number) {
    setBasket((previous) => ({
      ...previous,
      [id]: Math.max(0, Math.min(20, (previous[id] ?? 0) + delta)),
    }));
  }
  function review(form: HTMLFormElement) {
    const values = new FormData(form);
    const input = {
      checkoutKey,
      items: Object.entries(basket)
        .filter(([, quantity]) => quantity > 0)
        .map(([id, quantity]) => ({ id, quantity })),
      area: String(values.get("area")) as FoodInput["area"],
      firstName: String(values.get("firstName")),
      lastName: String(values.get("lastName")),
      email: String(values.get("email")),
      phone: String(values.get("phone")),
      address: String(values.get("address")),
      landmark: String(values.get("landmark") ?? ""),
      notes: String(values.get("notes") ?? ""),
      termsAccepted: (values.get("termsAccepted") === "on") as true,
      website: String(values.get("website") ?? ""),
    };
    setError("");
    startTransition(async () => {
      try {
        const result = await reviewFoodOrder(input);
        if (result.error) setError(result.error);
        else if (result.quote) {
          setDetails(input);
          setQuote(result.quote);
        }
      } catch {
        setError("We could not review your order. Please try again.");
      }
    });
  }
  if (quote && details)
    return (
      <section
        className="food-review checkout-panel"
        aria-labelledby="review-heading"
      >
        <span className="eyebrow">ONE LAST LOOK</span>
        <h2 id="review-heading">Review your order</h2>
        <p>
          Check your meals and delivery details before continuing to secure
          payment.
        </p>
        <ul className="basket-lines">
          {quote.lines.map((line) => (
            <li key={line.id}>
              <span>
                {line.quantity} × {line.name}
              </span>
              <strong>{line.priceLabel}</strong>
            </li>
          ))}
        </ul>
        <dl className="order-totals">
          <div>
            <dt>Food subtotal</dt>
            <dd>{quote.subtotalLabel}</dd>
          </div>
          <div>
            <dt>Delivery to {details.area}</dt>
            <dd>{quote.deliveryLabel}</dd>
          </div>
          <div className="grand-total">
            <dt>Total in USD</dt>
            <dd>{quote.totalLabel}</dd>
          </div>
        </dl>
        <div className="review-address">
          <h3>Your delivery location</h3>
          <p>
            {details.firstName} {details.lastName}
            <br />
            {details.address}
            <br />
            {details.area}
            {details.landmark ? ` · ${details.landmark}` : ""}
            <br />
            {details.phone}
            <br />
            {details.email}
          </p>
          {details.notes && <p>Notes: {details.notes}</p>}
        </div>
        <p className="checkout-help">
          {provider === "PESAPAL"
            ? "Payment opens on Pesapal’s secure checkout. The total is charged in USD; your bank or mobile money provider may apply conversion fees."
            : "Card payment opens on Paystack’s secure checkout. Your bank may apply currency conversion fees if your card account uses another currency."}
        </p>
        {error && (
          <div role="alert" className="form-error">
            {error}
            {savedReference && (
              <p>
                <Link href={`/delivery/orders/${savedReference}`}>
                  Open saved order {savedReference} ↗
                </Link>
              </p>
            )}
          </div>
        )}
        <div className="checkout-buttons">
          <button
            className="button"
            disabled={!hydrated || pending}
            onClick={() => {
              setError("");
              startTransition(async () => {
                try {
                  const result = await checkoutFoodOrder(details, quote.total);
                  if (result.redirectUrl)
                    window.location.assign(result.redirectUrl);
                  else {
                    setError(result.error ?? "Please try again.");
                    setSavedReference(result.reference);
                  }
                } catch {
                  setError(
                    "Your request could not be completed. Please try again.",
                  );
                }
              });
            }}
          >
            {pending
              ? "Opening secure payment…"
              : provider === "PESAPAL"
                ? "Pay with Pesapal"
                : "Pay by card"}
            <span aria-hidden="true">↗</span>
          </button>
          <button
            className="text-link"
            disabled={!hydrated || pending}
            onClick={() => {
              if (savedReference) {
                setCheckoutKey(crypto.randomUUID());
                setSavedReference(undefined);
              }
              setQuote(null);
              setError("");
            }}
          >
            Edit order
          </button>
        </div>
      </section>
    );
  return (
    <form
      className="food-builder"
      onSubmit={(event) => {
        event.preventDefault();
        review(event.currentTarget);
      }}
    >
      <div className="food-menu">
        <div className="food-menu-heading">
          <span className="eyebrow">PICK YOUR FAVOURITES</span>
          <h2>
            Something for <em>every appetite.</em>
          </h2>
          <p>Choose your meals, then tell us where to deliver.</p>
        </div>
        <nav className="menu-categories" aria-label="Food menu categories">
          {categories.map((category) => (
            <a key={category.id} href={`#menu-${category.id}`}>
              {category.name}
            </a>
          ))}
        </nav>
        {categories.map((category) => (
          <section
            key={category.id}
            id={`menu-${category.id}`}
            className="food-category"
            aria-labelledby={`heading-${category.id}`}
          >
            <h3 id={`heading-${category.id}`}>{category.name}</h3>
            <div className="food-item-grid">
              {category.items.map((item) => (
                <article key={item.id} className="food-item">
                  <div className="food-item-title">
                    <h4>{item.name}</h4>
                    <span>{item.priceLabel ?? "USD price pending"}</span>
                  </div>
                  <p>{item.description}</p>
                  <div className="quantity-control">
                    <button
                      type="button"
                      aria-label={`Remove one ${item.name}`}
                      disabled={!hydrated || !basket[item.id] || pending}
                      onClick={() => changeQuantity(item.id, -1)}
                    >
                      −
                    </button>
                    <output aria-label={`${item.name} quantity`}>
                      {basket[item.id] ?? 0}
                    </output>
                    <button
                      type="button"
                      aria-label={`Add ${item.name}`}
                      disabled={!hydrated || !item.priceLabel || pending}
                      onClick={() => changeQuantity(item.id, 1)}
                    >
                      +
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
      <aside
        id="delivery-details"
        className="delivery-checkout checkout-panel"
        aria-labelledby="delivery-details-heading"
      >
        <span className="eyebrow">TO YOUR CHOSEN LOCATION</span>
        <h2 id="delivery-details-heading">Your delivery</h2>
        <p className="basket-count" aria-live="polite">
          {count
            ? `${count} item${count === 1 ? "" : "s"} in your basket`
            : "Your basket is empty"}
        </p>
        <p className="delivery-flat-fee">
          {deliveryLabel} delivery per order · Charged in USD
        </p>
        {minimumLabel && (
          <p className="checkout-help">Minimum food order: {minimumLabel}</p>
        )}
        <div className="food-fields">
          <label>
            Delivery area
            <select name="area" defaultValue={details?.area ?? "Ruai"} required>
              {deliveryAreas.map((area) => (
                <option key={area}>{area}</option>
              ))}
            </select>
          </label>
          <label>
            Delivery address
            <textarea
              name="address"
              placeholder="Building or house, street, estate"
              minLength={8}
              maxLength={400}
              defaultValue={details?.address}
              required
            />
          </label>
          <label>
            Nearby landmark <span>(optional)</span>
            <input
              name="landmark"
              maxLength={200}
              defaultValue={details?.landmark}
            />
          </label>
          <div className="field-pair">
            <label>
              First name
              <input
                name="firstName"
                autoComplete="given-name"
                maxLength={80}
                defaultValue={details?.firstName}
                required
              />
            </label>
            <label>
              Last name
              <input
                name="lastName"
                autoComplete="family-name"
                maxLength={80}
                defaultValue={details?.lastName}
                required
              />
            </label>
          </div>
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              defaultValue={details?.email}
              required
            />
          </label>
          <label>
            Phone number
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+254712345678"
              maxLength={24}
              defaultValue={details?.phone}
              required
            />
          </label>
          <label>
            Order or delivery notes <span>(optional)</span>
            <textarea
              name="notes"
              maxLength={500}
              defaultValue={details?.notes}
            />
          </label>
          <label className="honeypot" aria-hidden="true">
            Leave this field empty
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
          <label className="terms-checkbox">
            <input
              name="termsAccepted"
              type="checkbox"
              required
              defaultChecked={details?.termsAccepted}
            />
            <span>
              I confirm my delivery details and accept the{" "}
              <Link href="/policies/delivery" target="_blank">
                delivery terms
              </Link>
              . I understand that payment is in USD.
            </span>
          </label>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="button"
          disabled={!hydrated || !count || pending}
        >
          {pending ? "Checking your order…" : "Review order"}
          <span aria-hidden="true">↗</span>
        </button>
        <p className="checkout-help">
          We’ll show your food subtotal, delivery fee, and final total before
          you pay.
        </p>
      </aside>
      {count > 0 && (
        <a className="food-basket-jump" href="#delivery-details">
          <span>Your basket · {count} items</span>
          <span>Delivery details ↗</span>
        </a>
      )}
    </form>
  );
}
