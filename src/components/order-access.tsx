"use client";
import { useState, useTransition } from "react";
import { useHydrated } from "./use-hydrated";
import { lookupFoodOrder, retryFoodPayment } from "@/app/order-food/actions";
export function OrderLookup({ reference = "" }: { reference?: string }) {
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="food-fields"
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setError("");
        startTransition(async () => {
          try {
            const result = await lookupFoodOrder({}, values);
            if (result.redirectUrl) window.location.assign(result.redirectUrl);
            else setError(result.error ?? "Please check your details.");
          } catch {
            setError("Please try again shortly.");
          }
        });
      }}
    >
      <label>
        Booking or order reference
        <input
          name="reference"
          placeholder="MPR-XXXXXX or MPF-XXXXXX"
          defaultValue={reference}
          autoCapitalize="characters"
          maxLength={10}
          required
        />
      </label>
      <label>
        Email address
        <input name="email" type="email" autoComplete="email" required />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button" disabled={!hydrated || pending}>
        {pending ? "Finding booking…" : "Find my booking"}
        <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
export function OrderRetry({ reference }: { reference: string }) {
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
              const result = await retryFoodPayment(reference);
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
