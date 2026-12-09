// Server only (route handlers; it reads the disk). Share pictures on disk for a week: Telegram needs a public HTTPS URL to post a story, to save a file, and to show a
// link preview. The browser draws the picture (Persian shaping and the app's fonts); this only keeps it, after the API has
// confirmed the uploader's session, with a per-account rate limit.
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { API_BASE } from "@/lib/env";
import { SHARE_ID } from "@/lib/share-image";

const DIR = process.env.SHARE_CARD_DIR || path.join(process.cwd(), ".share-cards");
const TTL_MS = 7 * 24 * 3600_000;
const SWEEP_EVERY_MS = 10 * 60_000;
const LIMIT = { count: 30, windowMs: 3600_000 };

export type ShareMeta = { link: string | null; text: string; lang: "en" | "fa"; format: "post" | "story"; createdAt: string };

/** The account behind a bearer token, asked of the API itself; null for a missing, expired or rejected one. */
export async function verifiedUserId(authorization: string | null): Promise<string | null> {
  if (!authorization?.startsWith("Bearer ") || authorization.length > 4096) return null;
  try {
    const res = await fetch(`${API_BASE}/v1/auth/me`, { headers: { Authorization: authorization }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const me = (await res.json()) as { id?: unknown };
    return typeof me.id === "string" || typeof me.id === "number" ? String(me.id) : null;
  } catch {
    return null;
  }
}

// one process, so memory is enough; a restart only forgets who uploaded in the last hour
const uploads = new Map<string, number[]>();

/** Counts this upload when it's allowed; false once the account has used its hourly quota. */
export function takeUploadSlot(userId: string, now = Date.now()): boolean {
  const recent = (uploads.get(userId) ?? []).filter((t) => now - t < LIMIT.windowMs);
  if (recent.length >= LIMIT.count) {
    uploads.set(userId, recent);
    return false;
  }
  recent.push(now);
  uploads.set(userId, recent);
  return true;
}

let lastSweep = 0;
/** Drops pictures older than a week; at most once every ten minutes, never blocking an upload. */
function sweep(now = Date.now()) {
  if (now - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = now;
  void (async () => {
    for (const f of await readdir(DIR).catch(() => [] as string[])) {
      const p = path.join(DIR, f);
      const s = await stat(p).catch(() => null);
      if (s && now - s.mtimeMs > TTL_MS) await unlink(p).catch(() => {});
    }
  })();
}

export async function saveShare(jpeg: Uint8Array, meta: ShareMeta): Promise<string> {
  await mkdir(DIR, { recursive: true });
  const id = randomBytes(16).toString("base64url");
  await writeFile(path.join(DIR, `${id}.jpg`), jpeg);
  await writeFile(path.join(DIR, `${id}.json`), JSON.stringify(meta));
  sweep();
  return id;
}

/** Null for an unknown, expired or malformed id; the id is checked before it ever reaches a path. */
export async function readShareImage(id: string): Promise<Buffer | null> {
  if (!SHARE_ID.test(id)) return null;
  const p = path.join(DIR, `${id}.jpg`);
  const s = await stat(p).catch(() => null);
  if (!s || Date.now() - s.mtimeMs > TTL_MS) return null;
  return readFile(p).catch(() => null);
}

export async function readShareMeta(id: string): Promise<ShareMeta | null> {
  if (!SHARE_ID.test(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(DIR, `${id}.json`), "utf8")) as ShareMeta;
  } catch {
    return null;
  }
}
