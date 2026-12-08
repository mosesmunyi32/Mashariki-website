import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { Flash } from "@/components/admin/flash";
import {
  createUserAction,
  resetPasswordAction,
  updateUserAction,
} from "./actions";
export const metadata = { title: "Staff users" };
const when = (date: Date | null) =>
  date
    ? new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Nairobi",
      }).format(date)
    : "never";
export default async function Users({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireAdmin("ADMIN");
  const users = await db.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  return (
    <>
      <header className="admin-header">
        <h1>Staff users</h1>
        <p>
          Admins can change settings, manage staff and issue refunds. Staff can
          manage bookings, rooms and the menu.
        </p>
      </header>
      <Flash params={await searchParams} />
      {users.map((user) => (
        <section className="admin-card admin-room" key={user.id}>
          <form
            action={updateUserAction}
            className="admin-form admin-inline-form"
          >
            <input type="hidden" name="id" value={user.id} />
            <label>
              Name
              <input
                name="name"
                required
                maxLength={80}
                defaultValue={user.name}
              />
            </label>
            <label>
              Role
              <select name="role" defaultValue={user.role}>
                <option value="STAFF">Staff</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={user.active}
              />{" "}
              Can sign in
            </label>
            <button className="button button-small button-outline">Save</button>
          </form>
          <p className="admin-muted">
            {user.email}
            {user.id === me.id ? " (you)" : ""} · last sign-in{" "}
            {when(user.lastLoginAt)}
          </p>
          <form
            action={resetPasswordAction}
            className="admin-form admin-inline-form"
          >
            <input type="hidden" name="id" value={user.id} />
            <label>
              New password (12+ characters)
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={72}
                required
              />
            </label>
            <button className="button button-small button-outline">
              Set password
            </button>
          </form>
        </section>
      ))}
      <section className="admin-card">
        <h2>Add staff</h2>
        <form action={createUserAction} className="admin-form">
          <div className="admin-grid">
            <label>
              Name
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Email
              <input name="email" type="email" required />
            </label>
            <label>
              Role
              <select name="role" defaultValue="STAFF">
                <option value="STAFF">Staff</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            <label>
              Temporary password (12+ characters)
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={72}
                required
              />
            </label>
          </div>
          <button className="button button-small">Create account</button>
        </form>
      </section>
    </>
  );
}
