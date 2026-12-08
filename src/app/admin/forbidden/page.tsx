import Link from "next/link";
export const metadata = { title: "Not allowed", robots: { index: false } };
export default function Forbidden() {
  return (
    <main id="main-content" className="admin-login">
      <div className="admin-card">
        <h1>Admins only</h1>
        <p>Your staff account can’t open this page. Ask an admin for help.</p>
        <Link className="button" href="/admin">
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
