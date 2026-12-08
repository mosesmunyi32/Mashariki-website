import { readFile } from "node:fs/promises";
import path from "node:path";
import { MEDIA_NAME, uploadDir } from "@/lib/admin/uploads";
export const runtime = "nodejs";
/** Serves photos uploaded through the admin panel (re-encoded WebP only). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!MEDIA_NAME.test(name)) return new Response("Not found", { status: 404 });
  try {
    const body = await readFile(path.join(uploadDir(), name));
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
