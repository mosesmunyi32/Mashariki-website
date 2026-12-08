import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
const names = [
  "PAYSTACK_SECRET_KEY",
  "PAYSTACK_WEBHOOK_SECRET",
  "PAYSTACK_WEBHOOK_SECRET_PREVIOUS",
  "PESAPAL_CONSUMER_KEY",
  "PESAPAL_CONSUMER_SECRET",
  "SESSION_SECRET",
  "SMTP_PASS",
];
const forbidden = [
  ...names,
  ...names
    .map((name) => process.env[name])
    .filter((value) => value && value.length >= 12),
];
let checked = 0;
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await scan(target);
      continue;
    }
    const content = await readFile(target);
    checked++;
    if (forbidden.some((value) => content.includes(Buffer.from(value))))
      throw new Error(
        `Server-only payment/session configuration found in client asset: ${target}`,
      );
  }
}
await scan(".next/static");
console.info(`Client secret check passed (${checked} assets).`);
