import "dotenv/config";
import { hash } from "bcryptjs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { z } from "zod";
import { db } from "../src/lib/db";
// npm run admin:create
// Creates an ADMIN login, or resets the password of an existing one. The
// password is typed at a hidden prompt (never an argument, so it isn't saved
// in shell history). Non-interactive use: ADMIN_EMAIL, ADMIN_NAME and
// ADMIN_PASSWORD environment variables.
let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
function ask(question: string, hidden = false) {
  return new Promise<string>((resolve) => {
    process.stdout.write(question);
    muted = hidden;
    rl.question("", (answer) => {
      muted = false;
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}
async function main() {
  const email = z
    .email("That isn't a valid email.")
    .parse(
      (process.env.ADMIN_EMAIL ?? (await ask("Admin email: "))).toLowerCase(),
    );
  const existing = await db.adminUser.findUnique({ where: { email } });
  const name = z
    .string()
    .min(2, "Enter a name.")
    .max(80)
    .parse(
      process.env.ADMIN_NAME ??
        (existing ? existing.name : await ask("Full name: ")),
    );
  const password =
    process.env.ADMIN_PASSWORD ??
    (await ask("Password (12+ characters, hidden): ", true));
  z.string().min(12, "Use at least 12 characters.").max(72).parse(password);
  if (!process.env.ADMIN_PASSWORD) {
    const again = await ask("Repeat password: ", true);
    if (again !== password) throw new Error("The passwords don't match.");
  }
  const passwordHash = await hash(password, 12);
  const user = await db.adminUser.upsert({
    where: { email },
    update: { passwordHash, role: "ADMIN", active: true, name },
    create: { email, name, passwordHash, role: "ADMIN" },
  });
  await db.auditLog.create({
    data: {
      actorType: "SYSTEM",
      entity: "AdminUser",
      entityId: user.id,
      action: existing ? "PASSWORD_RESET_CLI" : "CREATED_CLI",
      data: { email },
    },
  });
  console.info(
    `${existing ? "Updated" : "Created"} admin ${email}. Sign in at ${process.env.PUBLIC_BASE_URL ?? "http://localhost:3000"}/admin/login`,
  );
}
main()
  .catch((error: unknown) => {
    console.error(
      error instanceof z.ZodError
        ? error.issues[0]?.message
        : error instanceof Error
          ? error.message
          : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await db.$disconnect();
  });
