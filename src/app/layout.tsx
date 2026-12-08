import type { Metadata } from "next";
import localFont from "next/font/local";
import { Header } from "@/components/header";
import { PublicOnly } from "@/components/public-only";
import { Footer } from "@/components/footer";
import { getCatalog } from "@/lib/catalog";
import "./globals.css";
import "./admin.css";
const serif = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-serif",
  display: "swap",
});
const sans = localFont({
  src: [
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2",
      weight: "400",
    },
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2",
      weight: "500",
    },
    {
      path: "../../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2",
      weight: "600",
    },
  ],
  variable: "--font-sans",
  display: "swap",
});
export const metadata: Metadata = {
  metadataBase: new URL(process.env.PUBLIC_BASE_URL ?? "http://localhost:3000"),
  title: {
    default: "Mashariki Pavilion | Stay, Dine & Celebrate",
    template: "%s | Mashariki Pavilion",
  },
  description:
    "Discover warm East African hospitality at Mashariki Pavilion. Explore our rooms, restaurant, lounge, and events, or order food for delivery in Ruai, Utawala, Nairobi, and Ruiru.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { business } = await getCatalog();
  return (
    <html lang="en-KE">
      {/* Browser extensions (e.g. ones that inject `ud-body-normal`) add
          attributes to <body> before React hydrates; suppress that one-level
          attribute mismatch only. Children are still checked. */}
      <body
        className={`${serif.variable} ${sans.variable}`}
        suppressHydrationWarning
      >
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <PublicOnly>
          <Header />
        </PublicOnly>
        {children}
        <PublicOnly>
          <Footer />
        </PublicOnly>
        {business.whatsapp && (
          <PublicOnly>
            <a
              className="whatsapp"
              href={`https://wa.me/${business.whatsapp.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with Mashariki Pavilion on WhatsApp"
            >
              WhatsApp ↗
            </a>
          </PublicOnly>
        )}
      </body>
    </html>
  );
}
