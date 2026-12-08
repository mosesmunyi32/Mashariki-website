import { describe, expect, it } from "vitest";
import { formatKes } from "@/lib/booking/money";
import { addDays, nairobiToday, rangesOverlap } from "@/lib/booking/dates";
describe("Nairobi date-only semantics", () => {
  it("changes day at midnight Nairobi, independently of the host timezone", () => {
    expect(nairobiToday(new Date("2026-10-30T20:59:59Z"))).toBe("2026-10-30");
    expect(nairobiToday(new Date("2026-10-30T21:00:00Z"))).toBe("2026-10-31");
  });
  it("adds days across year and leap-day boundaries without host-local arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("allows checkout/check-in on the same day, while detecting a shared night", () => {
    expect(
      rangesOverlap("2026-11-01", "2026-11-03", "2026-11-03", "2026-11-05"),
    ).toBe(false);
    expect(
      rangesOverlap("2026-11-01", "2026-11-03", "2026-11-02", "2026-11-04"),
    ).toBe(true);
  });
});
describe("KES display", () => {
  it("keeps cents and does not render whole-shilling prices 100 times too large", () => {
    expect(formatKes(650000)).toMatch(/6,500/);
    expect(formatKes(650025)).toMatch(/6,500\.25/);
    expect(formatKes(0)).toMatch(/0/);
  });
  it("rejects negative, fractional, and unsafe minor units", () => {
    for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      expect(() => formatKes(value)).toThrow(RangeError);
  });
});
