import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/session";
import { LoginForm } from "./login-form";
export const metadata = {
  title: "Staff sign in",
  robots: { index: false, follow: false },
};
export default async function AdminLogin() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <main id="main-content" className="admin-login">
      <div className="admin-card">
        <span className="eyebrow">MASHARIKI PAVILION</span>
        <h1>Staff sign in</h1>
        <LoginForm />
      </div>
    </main>
  );
}
