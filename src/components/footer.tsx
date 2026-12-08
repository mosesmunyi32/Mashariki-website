import Link from "next/link";
import { Brand } from "./brand";
import { getCatalog } from "@/lib/catalog";
export async function Footer() {
  const { business } = await getCatalog();
  return (
    <footer id="contact" className="site-footer">
      <div className="container footer-grid">
        <div>
          <Brand light />
          <p>
            A place to feel welcome.
            <br />A reason to stay a little longer.
          </p>
        </div>
        <div>
          <h2>Find your moment</h2>
          <Link href="/rooms">Rooms & suites</Link>
          <Link href="/#dine">Restaurant</Link>
          <Link href="/order-food">Food delivery</Link>
          <Link href="/booking/manage">Track a food order</Link>
          <Link href="/#lounge">Lounge</Link>
          <Link href="/#events">Gatherings & events</Link>
        </div>
        <div>
          <h2>Get in touch</h2>
          <p>{business.address}</p>
          <a href={`mailto:${business.email}`}>{business.email}</a>
          {business.phone && (
            <a href={`tel:${business.phone}`}>{business.phone}</a>
          )}
          <p>Restaurant · {business.restaurantHours}</p>
          <p>Food delivery · Ruai, Utawala, Nairobi & Ruiru</p>
        </div>
        <div className="footer-note">
          <span className="eyebrow">KARIBU MASHARIKI</span>
          <p>
            Good food. Restful nights.
            <br />
            Memories made together.
          </p>
          <span className="footer-location">KENYA · EAST AFRICA</span>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>
          © {new Date().getFullYear()} {business.name}
        </span>
        <span>Development preview · sample photography & prices</span>
      </div>
    </footer>
  );
}
