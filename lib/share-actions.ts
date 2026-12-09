"use client";
// What each share button does with a drawn picture. Telegram reaches a picture only by a public URL (a story, its save
// prompt, a chat's link preview), so those upload it to this app's server first; copying needs nothing but the browser.
import { ownServer } from "./api/session";
import { canDownloadFile, openExternal, tg } from "./telegram";

export type Uploaded = { imageUrl: string; pageUrl: string };

/** Keeps the JPEG on this app's server; the server checks the session with the API before it stores anything. */
export async function uploadShare(jpeg: Blob, meta: { link: string | null; text: string; lang: "en" | "fa" }): Promise<Uploaded> {
  const res = await ownServer("/api/share-cards", {
    method: "POST",
    body: jpeg,
    headers: { "Content-Type": "image/jpeg", "X-Share-Link": meta.link ?? "", "X-Share-Text": encodeURIComponent(meta.text), "X-Share-Lang": meta.lang },
  });
  const { id } = (await res.json()) as { id: string };
  return { imageUrl: `${location.origin}/api/share-cards/${id}`, pageUrl: `${location.origin}/s/${id}` };
}

/** Puts the PNG on the clipboard; false where the WebView can't hold an image. Call it first in the tap, before any await. */
export async function copyImage(png: Blob): Promise<boolean> {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

/** Telegram's story editor with the picture; the link only for Premium users (Telegram rejects it otherwise). */
export function postStory(imageUrl: string, text: string, link: string | null) {
  const app = tg();
  const premium = !!app?.initDataUnsafe.user?.is_premium;
  app?.shareToStory?.(imageUrl, { text: text.slice(0, premium ? 2048 : 200), ...(premium && link ? { widget_link: { url: link, name: "TradeXai" } } : {}) });
}

/** Telegram's chat picker; the chat shows the picture as the link's preview, and the link opens the sharer's invite. */
export function sendToChat(pageUrl: string, text: string) {
  openExternal(`https://t.me/share/url?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(text)}`);
}

/** Telegram's save prompt (Bot API 8.0); elsewhere an ordinary download of the blob. Resolves false when the user declines. */
export function saveImage(jpeg: Blob, imageUrl: string | null, fileName = "tradexai-result.jpg"): Promise<boolean> {
  const app = tg();
  if (imageUrl && canDownloadFile() && app?.downloadFile) {
    return new Promise((resolve) => app.downloadFile!({ url: `${imageUrl}?dl=1`, file_name: fileName }, (ok) => resolve(ok)));
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(jpeg);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return Promise.resolve(true);
}
