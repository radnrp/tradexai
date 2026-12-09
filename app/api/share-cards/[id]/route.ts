// GET: a kept share picture. Public by design (Telegram fetches it without a session); the id is 128 random bits.
// ?dl=1 asks for a download, which Telegram's save prompt needs.
import { type NextRequest } from "next/server";
import { readShareImage } from "@/lib/server/share-store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jpeg = await readShareImage(id);
  if (!jpeg) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": "image/jpeg",
    "Cache-Control": "public, max-age=604800, immutable",
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
  if (req.nextUrl.searchParams.get("dl") === "1") headers["Content-Disposition"] = 'attachment; filename="tradexai-result.jpg"';
  return new Response(new Uint8Array(jpeg), { headers });
}
