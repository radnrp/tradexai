// POST: keep a share picture the browser drew, so Telegram can reach it by URL (story, save, link preview). The session is
// checked with the API; the bytes must be a JPEG of one of the two share sizes.
import { type NextRequest, NextResponse } from "next/server";
import { saveShare, takeUploadSlot, verifiedUserId } from "@/lib/server/share-store";
import { imageInfo, MAX_SHARE_BYTES, safeTelegramLink, shareFormatOf } from "@/lib/share-image";

export const dynamic = "force-dynamic";

const fail = (status: number, code: string) => NextResponse.json({ code }, { status });

export async function POST(req: NextRequest) {
  const userId = await verifiedUserId(req.headers.get("authorization"));
  if (!userId) return fail(401, "UNAUTHORIZED");

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_SHARE_BYTES) return fail(413, "TOO_LARGE");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_SHARE_BYTES) return fail(413, "TOO_LARGE");
  const info = imageInfo(bytes);
  const format = info?.type === "jpeg" ? shareFormatOf(info) : null;
  if (!format) return fail(415, "NOT_A_SHARE_IMAGE");

  if (!takeUploadSlot(userId)) return fail(429, "TOO_MANY_SHARES");

  let text = "";
  try {
    text = decodeURIComponent(req.headers.get("x-share-text") ?? "").slice(0, 300);
  } catch {}
  const id = await saveShare(bytes, {
    link: safeTelegramLink(req.headers.get("x-share-link")),
    text,
    lang: req.headers.get("x-share-lang") === "fa" ? "fa" : "en",
    format,
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ id });
}
