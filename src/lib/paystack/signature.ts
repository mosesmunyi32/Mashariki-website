import { createHmac, timingSafeEqual } from "node:crypto";
function matches(expected: Buffer, signature: string) {
  return (
    /^[0-9a-f]{128}$/.test(signature) &&
    timingSafeEqual(expected, Buffer.from(signature, "hex"))
  );
}
export function verifyPaystackSignature(
  body: Buffer,
  header: string | null,
  secrets: string[],
  now = Math.floor(Date.now() / 1000),
) {
  if (!header || header.length > 4096) return false;
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const entry of header.split(",")) {
    const index = entry.indexOf("=");
    const name = entry.slice(0, index).trim(),
      value = entry.slice(index + 1).trim();
    if (name === "t") {
      if (timestamp || !/^\d+$/.test(value)) return false;
      timestamp = value;
    }
    if (name === "v1") {
      const colon = value.indexOf(":");
      if (colon > 0) signatures.push(value.slice(colon + 1));
    }
  }
  if (
    !timestamp ||
    !Number.isSafeInteger(Number(timestamp)) ||
    Math.abs(now - Number(timestamp)) > 300
  )
    return false;
  return secrets.filter(Boolean).some((secret) => {
    const expected = createHmac("sha512", secret)
      .update(`${timestamp}.`)
      .update(body)
      .digest();
    return signatures.some((signature) => matches(expected, signature));
  });
}
export function verifyLegacyPaystackSignature(
  body: Buffer,
  signature: string | null,
  secret: string,
) {
  return (
    !!secret &&
    !!signature &&
    matches(createHmac("sha512", secret).update(body).digest(), signature)
  );
}
