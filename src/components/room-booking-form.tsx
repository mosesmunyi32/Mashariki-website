"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useHydrated } from "./use-hydrated";
import { bookRoom, retryRoomPayment } from "@/app/book/room/actions";
export function RoomBookingForm({
  search,
  roomType,
  total,
  mock,
}: {
  search: {
    checkIn: string;
    checkOut: string;
    adults: number;
    children: number;
  };
  roomType: string;
  total: number;
  mock: boolean;
}) {
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [savedReference, setSavedReference] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="food-fields"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const guest = {
          firstName: String(form.get("firstName") ?? ""),
          lastName: String(form.get("lastName") ?? ""),
          email: String(form.get("email") ?? ""),
          phone: String(form.get("phone") ?? ""),
          country: String(form.get("country") ?? "KE"),
          arrivalTime: String(form.get("arrivalTime") ?? ""),
          notes: String(form.get("notes") ?? ""),
          termsAccepted: form.get("termsAccepted") === "on",
          website: String(form.get("website") ?? ""),
        };
        setError("");
        startTransition(async () => {
          try {
            const result = await bookRoom({ search, roomType, guest }, total);
            if (result.redirectUrl) window.location.assign(result.redirectUrl);
            else {
              setError(result.error ?? "Please try again.");
              setSavedReference(result.reference);
            }
          } catch {
            setError("Your request could not be completed. Please try again.");
          }
        });
      }}
    >
      <div className="field-pair">
        <label>
          First name
          <input
            name="firstName"
            autoComplete="given-name"
            maxLength={80}
            required
          />
        </label>
        <label>
          Last name
          <input
            name="lastName"
            autoComplete="family-name"
            maxLength={80}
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
          maxLength={200}
          required
        />
      </label>
      <div className="field-pair">
        <label>
          Phone number
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+254712345678"
            maxLength={24}
            required
          />
        </label>
        <label>
          Country
          <select name="country" autoComplete="country" defaultValue="KE">
            <option value="KE">Kenya</option>
            <option value="UG">Uganda</option>
            <option value="TZ">Tanzania</option>
            <option value="RW">Rwanda</option>
            <option value="ET">Ethiopia</option>
            <option value="ZA">South Africa</option>
            <option value="NG">Nigeria</option>
            <option value="GB">United Kingdom</option>
            <option value="US">United States</option>
            <option value="DE">Germany</option>
            <option value="IN">India</option>
            <option value="CN">China</option>
            <option value="AE">United Arab Emirates</option>
            <option value="ZZ">Other</option>
          </select>
        </label>
      </div>
      <label>
        Arrival time <span>(optional)</span>
        <input name="arrivalTime" type="time" />
      </label>
      <label>
        Special requests <span>(optional)</span>
        <textarea name="notes" maxLength={500} />
      </label>
      <label className="honeypot" aria-hidden="true">
        Leave this field empty
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className="terms-checkbox">
        <input name="termsAccepted" type="checkbox" required />
        <span>
          I accept the{" "}
          <Link href="/policies/booking" target="_blank">
            booking terms and cancellation policy
          </Link>
          . Rooms are paid in full, in USD.
        </span>
      </label>
      {error && (
        <div role="alert" className="form-error">
          {error}
          {savedReference && (
            <p>
              <Link href={`/booking/room/${savedReference}`}>
                Open booking {savedReference} ↗
              </Link>
            </p>
          )}
        </div>
      )}
      <button className="button" disabled={!hydrated || pending}>
        {pending ? "Holding your room…" : "Pay with Pesapal"}
        <span aria-hidden="true">↗</span>
      </button>
      <p className="checkout-help">
        {mock
          ? "Demo mode: payment is simulated and no room is reserved."
          : "You’ll pay securely on Pesapal by M-Pesa or card. We hold your room for a few minutes while you pay, and confirm it once payment is verified."}
      </p>
    </form>
  );
}
export function RoomRetry({ reference }: { reference: string }) {
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button"
        disabled={!hydrated || pending}
        onClick={() => {
          setError("");
          startTransition(async () => {
            try {
              const result = await retryRoomPayment(reference);
              if (result.redirectUrl)
                window.location.assign(result.redirectUrl);
              else setError(result.error ?? "Please try again.");
            } catch {
              setError("Please try again shortly.");
            }
          });
        }}
      >
        {pending ? "Checking payment…" : "Continue to payment"}
        <span aria-hidden="true">↗</span>
      </button>
    </div>
  );
}
