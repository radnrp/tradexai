// The deposit tutorial a new account from a campaign link sees once on Home (contract 2026-11-09). Pure, so it's testable.

/** Only a plain HTTPS link opens; anything else (a server mistake) keeps the popup closed rather than open a bad link. */
export function safeVideoUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

export const tutorialKey = (userId: string, campaignCode: string) => `campaign-tutorial:${userId}:${campaignCode}`;

/** Kept in memory too, for a WebView whose storage throws. */
const seenHere = new Set<string>();

/**
 * Already on screen this session: a remount (a language switch re-renders every screen) or a reload of the same open never
 * shows it twice. A read only, so it's safe in a render; the server stops offering it once "shown" is recorded.
 */
export function tutorialSeen(key: string, storage?: Pick<Storage, "getItem">): boolean {
  if (seenHere.has(key)) return true;
  try {
    return !!(storage ?? sessionStorage).getItem(key);
  } catch {
    return false;
  }
}

/** Once it's on screen. */
export function markTutorialSeen(key: string, storage?: Pick<Storage, "setItem">) {
  seenHere.add(key);
  try {
    (storage ?? sessionStorage).setItem(key, "1");
  } catch {}
}
