const tones: Record<string, string> = {
  CONFIRMED: "good",
  CHECKED_IN: "good",
  COMPLETED: "muted",
  DELIVERED: "muted",
  PENDING_PAYMENT: "wait",
  PENDING: "wait",
  INITIATED: "wait",
  NEEDS_ATTENTION: "alert",
  FAILED: "alert",
  REVERSED: "alert",
  REJECTED: "alert",
  EXPIRED: "muted",
  CANCELLED: "muted",
  REFUNDED: "muted",
};
export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`admin-badge tone-${tones[status] ?? "wait"}`}>
      {status.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}
