// The link a shared result travels as in a chat: Telegram's preview reads the og: tags and shows the picture; a person who
// opens it is sent on to the sharer's invite link (or the bot). Plain HTML on purpose: no app shell, no sign-in.
import { type NextRequest } from "next/server";
import { readShareImage, readShareMeta } from "@/lib/server/share-store";
import { BOT_USERNAME, MINI_APP_SHORT_NAME } from "@/lib/env";
import { SHARE_SIZES } from "@/lib/share-image";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function origin(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const [meta, image] = await Promise.all([readShareMeta(id), readShareImage(id)]);
  const bot = BOT_USERNAME ? `https://t.me/${BOT_USERNAME}${MINI_APP_SHORT_NAME ? `/${MINI_APP_SHORT_NAME}` : ""}` : null;
  const target = meta?.link ?? bot;
  if (!meta || !image) {
    return target ? Response.redirect(target, 302) : new Response("Not found", { status: 404 });
  }
  const size = SHARE_SIZES[meta.format];
  const img = `${origin(req)}/api/share-cards/${id}`;
  const fa = meta.lang === "fa";
  const title = "TradeXai"; // i18n-ignore: brand
  const open = fa ? "باز کردن TradeXai" : "Open TradeXai";
  const html = `<!doctype html>
<html lang="${meta.lang}" dir="${fa ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${esc(meta.text)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TradeXai">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(meta.text)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${size.width}">
<meta property="og:image:height" content="${size.height}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${esc(img)}">
<meta name="robots" content="noindex">
<style>
body{margin:0;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px 16px;box-sizing:border-box;background:#181a1c;color:#f6f7f7;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
img{width:100%;max-width:420px;height:auto;border-radius:20px}
a{display:inline-flex;align-items:center;justify-content:center;height:48px;padding:0 24px;border-radius:999px;background:#02e949;color:#0b0d0e;font-weight:600;text-decoration:none}
</style>
</head>
<body>
<img src="${esc(img)}" alt="${esc(meta.text)}" width="${size.width}" height="${size.height}">
${target ? `<a href="${esc(target)}">${open}</a>` : ""}
${target ? `<script>setTimeout(function(){location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")})},1200)</script>` : ""}
</body>
</html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
