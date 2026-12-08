import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main-content" className="error-page container">
      <span className="eyebrow">404 · A LITTLE DETOUR</span>
      <h1>
        Let’s get you
        <br />
        <em>back home.</em>
      </h1>
      <p>We couldn’t find that page. A warm welcome is still waiting.</p>
      <Link href="/" className="button">
        Back to Mashariki ↗
      </Link>
    </main>
  );
}
