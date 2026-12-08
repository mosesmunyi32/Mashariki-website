import Link from "next/link";
import { requireAdmin } from "@/lib/admin/session";
import { logout } from "../login/actions";
import { providerEnvironment } from "@/lib/payments/config";
export const metadata = {
  title: { default: "Admin", template: "%s | Mashariki admin" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
const links: [string, string, "ADMIN" | "STAFF"][] = [
  ["Dashboard", "/admin", "STAFF"],
  ["Bookings & orders", "/admin/bookings", "STAFF"],
  ["Calendar", "/admin/calendar", "STAFF"],
  ["Rooms & prices", "/admin/rooms", "STAFF"],
  ["Venues & add-ons", "/admin/venues", "STAFF"],
  ["Menu", "/admin/menu", "STAFF"],
  ["Settings", "/admin/settings", "ADMIN"],
  ["Staff users", "/admin/users", "ADMIN"],
];
function environmentLabel() {
  try {
    return {
      MOCK: "Demo payments",
      TEST: "Pesapal sandbox",
      LIVE: "Live payments",
    }[providerEnvironment("PESAPAL")];
  } catch {
    return "Payments not configured";
  }
}
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin();
  return (
    <div className="admin-shell">
      <aside className="admin-nav">
        <Link href="/admin" className="admin-brand">
          Mashariki <span>admin</span>
        </Link>
        <nav aria-label="Admin">
          {links
            .filter(([, , role]) => role === "STAFF" || user.role === "ADMIN")
            .map(([label, href]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
        </nav>
        <div className="admin-user">
          <span className="admin-env">{environmentLabel()}</span>
          <strong>{user.name}</strong>
          <span>
            {user.email} · {user.role.toLowerCase()}
          </span>
          <form action={logout}>
            <button className="text-link">Sign out</button>
          </form>
          <Link href="/" className="text-link">
            View website ↗
          </Link>
        </div>
      </aside>
      <main id="main-content" className="admin-main">
        {children}
      </main>
    </div>
  );
}
