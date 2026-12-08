import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
export const MEDIA_PREFIX = "/media/";
export const MEDIA_NAME = /^[0-9a-f-]{36}\.webp$/;
export function uploadDir() {
  return path.resolve(process.env.UPLOAD_DIR ?? "uploads");
}
const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
/**
 * SPEC §9: check type and size (≤ 5 MB), then re-encode with sharp. The
 * re-encode strips metadata (e.g. GPS) and anything that isn't image data.
 */
export async function saveImage(file: File) {
  if (!allowed.has(file.type))
    throw new Error("Upload a JPEG, PNG or WebP photo.");
  if (file.size === 0 || file.size > 5 * 1024 * 1024)
    throw new Error("Photos must be 5 MB or smaller.");
  const input = Buffer.from(await file.arrayBuffer());
  let output: Buffer;
  try {
    output = await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({
        width: 1800,
        height: 1800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new Error("That file isn’t a readable photo.");
  }
  const name = `${randomUUID()}.webp`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), name), output, { mode: 0o644 });
  return `${MEDIA_PREFIX}${name}`;
}
export async function deleteImage(src: string) {
  const name = src.startsWith(MEDIA_PREFIX)
    ? src.slice(MEDIA_PREFIX.length)
    : "";
  if (!MEDIA_NAME.test(name)) return;
  await unlink(path.join(uploadDir(), name)).catch(() => undefined);
}
