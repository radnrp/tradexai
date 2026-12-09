// The share picture's sizes, and a check of what an upload really is, shared by the browser that draws it and the server that
// keeps it. The server never trusts the Content-Type: it reads the dimensions from the bytes.

/** A post for chats (4:5) and a full-screen story (9:16), in pixels. */
export const SHARE_SIZES = { post: { width: 1080, height: 1350 }, story: { width: 1080, height: 1920 } } as const;
export type ShareFormat = keyof typeof SHARE_SIZES;

/** nginx's default body limit is 1 MB; a dark card as JPEG is a few hundred KB. */
export const MAX_SHARE_BYTES = 950 * 1024;

/** Upload ids: 16 random bytes, base64url. */
export const SHARE_ID = /^[A-Za-z0-9_-]{22}$/;

export type ImageInfo = { type: "jpeg" | "png"; width: number; height: number };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// start-of-frame markers carry the size; C4 (DHT), C8 (JPG) and CC (DAC) don't
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** The image's type and pixel size from its own header; null when it isn't a whole-looking PNG or JPEG. */
export function imageInfo(b: Uint8Array): ImageInfo | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  const u32 = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  if (b.length > 24 && PNG_SIGNATURE.every((v, i) => b[i] === v)) {
    // the first chunk is always IHDR
    if (String.fromCharCode(b[12], b[13], b[14], b[15]) !== "IHDR") return null;
    return { type: "png", width: u32(16), height: u32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i++; // fill byte
        continue;
      }
      if (SOF.has(marker)) return { type: "jpeg", width: u16(i + 7), height: u16(i + 5) };
      if (marker === 0xd9 || marker === 0xda) return null; // end of image or scan data before any frame
      i += 2 + u16(i + 2);
    }
  }
  return null;
}

/** Which share format these dimensions are, or null for any other size. */
export function shareFormatOf(info: Pick<ImageInfo, "width" | "height">): ShareFormat | null {
  for (const [k, s] of Object.entries(SHARE_SIZES)) if (s.width === info.width && s.height === info.height) return k as ShareFormat;
  return null;
}

/** A Telegram link the shared page may send its visitor to (the sharer's invite link); anything else is dropped. */
export function safeTelegramLink(v: string | null | undefined): string | null {
  if (!v || v.length > 200) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname === "t.me" && !u.username && !u.password && !u.port ? u.toString() : null;
  } catch {
    return null;
  }
}
