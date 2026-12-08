export function formatKes(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0)
    throw new RangeError("Money must be nonnegative integer cents");
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    currencyDisplay: "code",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
export function formatMoney(cents: number, currency: string): string {
  if (!Number.isSafeInteger(cents) || cents < 0)
    throw new RangeError("Money must be nonnegative integer cents");
  if (currency === "KES") return formatKes(cents);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(cents / 100);
}
export function formatUsd(cents: number): string {
  return formatMoney(cents, "USD");
}
