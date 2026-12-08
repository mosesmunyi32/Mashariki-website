"use client";
import { usePathname } from "next/navigation";
/** Hides public site chrome (header, footer, WhatsApp) inside /admin. */
export function PublicOnly({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname?.startsWith("/admin/")) return null;
  return <>{children}</>;
}
