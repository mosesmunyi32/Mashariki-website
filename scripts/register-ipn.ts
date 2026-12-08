import "dotenv/config";
import { db } from "../src/lib/db";
import { pesapalMode } from "../src/lib/payments/config";
import {
  ensureIpnId,
  ipnUrl,
  listIpns,
  registerIpn,
} from "../src/lib/pesapal/client";
// npm run pesapal:register-ipn  (SPEC §7.3)
// Registers <PUBLIC_BASE_URL>/api/pesapal/ipn for GET notifications and stores
// the returned ipn_id in Setting "pesapal". Idempotent: Pesapal returns the
// existing id for an already-registered URL. GetIpnList is checked first, but
// the sandbox has been seen to return [] for registered URLs, so it is advisory.
async function main() {
  const mode = pesapalMode();
  if (mode === "mock") {
    console.error("PESAPAL_ENV is mock. Set it to sandbox or live first.");
    process.exitCode = 1;
    return;
  }
  const url = ipnUrl();
  if (mode === "live" && !url.startsWith("https://"))
    throw new Error("Live IPN registration needs an HTTPS PUBLIC_BASE_URL.");
  const existing = (await listIpns()).find((ipn) => ipn.url === url);
  if (existing) console.info(`Already listed by Pesapal: ${existing.ipn_id}`);
  if (process.env.PESAPAL_IPN_ID?.trim()) {
    console.info(
      `PESAPAL_IPN_ID is set (${process.env.PESAPAL_IPN_ID}); it takes precedence.`,
    );
    const registered = await registerIpn(url, "GET");
    if (registered.ipnId !== process.env.PESAPAL_IPN_ID.trim())
      console.warn(
        `Warning: Pesapal's id for ${url} is ${registered.ipnId}, which differs from PESAPAL_IPN_ID.`,
      );
    return;
  }
  const ipnId = await ensureIpnId();
  console.info(`Pesapal ${mode} IPN registered for ${url}`);
  console.info(`ipn_id: ${ipnId}`);
  console.info(
    'Stored in Setting "pesapal". Optionally pin it with PESAPAL_IPN_ID.',
  );
}
main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
