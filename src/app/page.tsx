import Image from "next/image";
import Link from "next/link";
import { getCatalog } from "@/lib/catalog";
import { RoomCard } from "@/components/room-card";
import { StaySearch } from "@/components/stay-search";
import { DeliverySection } from "@/components/delivery-section";
export default async function Home() {
  const { rooms, venues, business } = await getCatalog();
  return (
    <main id="main-content">
      <section className="hero">
        <Image
          src="/placeholder/pavilion-hero.jpg"
          alt="Illustrative pavilion beside a pool in warm evening light"
          fill
          priority
          sizes="100vw"
          className="hero-photo"
        />
        <div className="hero-shade" />
        <div className="hero-content container">
          <span className="hero-eyebrow">
            <span className="tiny-sun" aria-hidden="true">
              ☀
            </span>{" "}
            WARMTH IN EVERY WELCOME
          </span>
          <h1>
            A little escape.
            <br />A feeling of <em>home.</em>
          </h1>
          <p>
            Restful stays, memorable meals, and moments
            <br className="desktop-break" /> worth gathering for. Karibu
            Mashariki.
          </p>
          <Link href="#rooms" className="button button-gold">
            Discover your stay <span aria-hidden="true">↗</span>
          </Link>
          <div className="hero-foot">
            <span>STAY. DINE. UNWIND. CELEBRATE.</span>
            <a href="#about">
              A place for your kind of moment <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
        <span className="hero-side-label" aria-hidden="true">
          MASHARIKI PAVILION · KENYA
        </span>
      </section>
      <div className="container search-wrapper">
        <StaySearch />
      </div>
      <section className="intro-section container" id="about">
        <div className="intro-top">
          <span className="eyebrow">THE MASHARIKI WAY</span>
          <p className="intro-kicker">
            More than a destination.
            <br />A place to belong.
          </p>
        </div>
        <div className="intro-main">
          <h2>
            Come for a moment.
            <br />
            <em>Stay for the feeling.</em>
          </h2>
          <div>
            <p>
              Some places invite you to slow down. To share a good meal, enjoy
              an easy evening, and wake up with nowhere else you need to be.
            </p>
            <p>
              Welcome to Mashariki Pavilion. A hotel, restaurant, and lounge
              bringing the warmth of East African hospitality to every stay and
              celebration.
            </p>
          </div>
        </div>
        <div className="experience-grid">
          {[
            [
              "01",
              "Stay a little",
              "Rooms designed for restful nights.",
              "rooms",
            ],
            [
              "02",
              "Savour the moment",
              "Good food, shared around the table.",
              "dine",
            ],
            [
              "03",
              "Ease into the evening",
              "A warm welcome. An unhurried pace.",
              "lounge",
            ],
            [
              "04",
              "Bring people together",
              "Spaces for life's memorable moments.",
              "events",
            ],
          ].map(([number, title, text, id]) => (
            <a className="experience" key={id} href={`#${id}`}>
              <span className="experience-number">{number}</span>
              <h3>
                {title} <span aria-hidden="true">↗</span>
              </h3>
              <p>{text}</p>
            </a>
          ))}
        </div>
      </section>
      <section className="rooms-section" id="rooms">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ROOM TO UNWIND</span>
              <h2>
                Settle into <em>something lovely.</em>
              </h2>
            </div>
            <Link className="text-link" href="/rooms">
              All rooms & suites <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className="room-grid">
            {rooms.slice(0, 3).map((room, index) => (
              <RoomCard key={room.id} room={room} index={index} />
            ))}
          </div>
          <p className="section-footnote">
            A room for every kind of stay. {business.taxText}
          </p>
        </div>
      </section>
      <section className="dining-section container" id="dine">
        <div className="dining-image">
          <Image
            src="/photos/dining-hall.jpg"
            alt="Mashariki dining hall with marble-top tables and tall lattice windows"
            fill
            sizes="(max-width: 800px) 100vw, 55vw"
          />
          <span className="image-tag">GATHER AROUND THE TABLE</span>
        </div>
        <div className="dining-copy">
          <span className="eyebrow">SAVOUR THE EVERYDAY</span>
          <h2>
            Good food.
            <br />
            Even better
            <br />
            <em>company.</em>
          </h2>
          <p>
            From a slow breakfast to a table full of friends, there is always a
            reason to pull up a chair. Familiar flavours, a warm setting, and
            time well spent together.
          </p>
          <p>
            Staying in? We also deliver to your chosen location in Ruai,
            Utawala, Nairobi, and Ruiru.
          </p>
          <Link className="text-link" href="/order-food">
            Order food for delivery <span aria-hidden="true">↗</span>
          </Link>
          <p className="hours">RESTAURANT · {business.restaurantHours}</p>
          <a className="text-link" href="#contact">
            Get in touch <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <DeliverySection />
      <section className="lounge-section" id="lounge">
        <Image
          src="/photos/garden-lounge.jpg"
          alt="Mashariki garden lounge with white mesh chairs, wooden sofas, and tropical plants"
          fill
          sizes="100vw"
        />
        <div className="lounge-shade" />
        <div className="container lounge-copy">
          <span className="eyebrow">NO NEED TO RUSH</span>
          <h2>
            Let the evening
            <br />
            <em>take its time.</em>
          </h2>
          <p>
            Find your corner in the lounge. Settle into conversation,
            <br className="desktop-break" /> catch up with friends, and make an
            evening of it.
          </p>
          <a href="#contact" className="button button-outline">
            Meet at Mashariki <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
      <section className="events-section container" id="events">
        <div className="section-heading">
          <div>
            <span className="eyebrow">OCCASIONS, MADE PERSONAL</span>
            <h2>
              For the moments <em>that matter.</em>
            </h2>
          </div>
          <p>
            From intimate gatherings to big celebrations,
            <br className="desktop-break" /> make space for your people.
          </p>
        </div>
        <div className="venue-grid">
          {venues.map((venue) => (
            <article className="venue-card" key={venue.id}>
              <div className="venue-photo">
                <Image
                  src={venue.images[0]}
                  unoptimized={venue.images[0]?.startsWith("/media/")}
                  alt={
                    venue.images[0]?.startsWith("/placeholder/")
                      ? `Illustrative setting for ${venue.name}; property photography to follow`
                      : `${venue.name} at Mashariki Pavilion`
                  }
                  fill
                  sizes="(max-width: 700px) 100vw, 33vw"
                />
              </div>
              <div className="venue-heading">
                <h3>{venue.name}</h3>
                <a href="#contact" aria-label={`Enquire about ${venue.name}`}>
                  ↗
                </a>
              </div>
              <p>
                Up to {venue.capacitySeated} seated · {venue.capacityStanding}{" "}
                standing
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className="gallery-section container" id="gallery">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A LOOK AROUND</span>
            <h2>
              Inside <em>Mashariki.</em>
            </h2>
          </div>
          <p>
            Our own spaces, just as you’ll find them.
            <br className="desktop-break" /> Pull up a chair.
          </p>
        </div>
        <div className="gallery-grid">
          {[
            [
              "/photos/garden-lounge.jpg",
              "Open-air garden lounge with white mesh chairs, wooden pallet sofas, and tropical plants",
              "THE GARDEN LOUNGE",
            ],
            [
              "/photos/celebration-terrace.jpg",
              "Covered terrace dressed for a birthday with balloons and long wooden tables",
              "CELEBRATIONS ON THE TERRACE",
            ],
            [
              "/photos/dining-hall.jpg",
              "Bright dining hall with marble-top tables and tall lattice windows",
              "THE DINING HALL",
            ],
          ].map(([src, alt, label]) => (
            <figure className="gallery-item" key={src}>
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(max-width: 700px) 100vw, 33vw"
              />
              <figcaption className="image-tag">{label}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <section className="welcome-strip">
        <div className="container">
          <span className="eyebrow">THERE’S A PLACE FOR YOU HERE</span>
          <h2>
            Your next good memory
            <br />
            starts with <em>karibu.</em>
          </h2>
          <a href="#contact" className="button">
            Let’s make it happen <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>
    </main>
  );
}
