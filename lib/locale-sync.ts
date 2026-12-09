// Tells the server the app's language, so the bot's own messages (CTA text and buttons) come in it (contract 2026-11-09).
// Pure: no app imports, so the session layer reads the language for sign-in without an import cycle.
// One PATCH at a time and the latest choice wins: a quick fa→en→fa never lets an older answer overwrite the newer one.

export type Locale = "en" | "fa";

export const isLocale = (v: unknown): v is Locale => v === "en" || v === "fa";

type Send = (locale: Locale) => Promise<{ locale?: unknown }>;

export function createLocaleSync(o: { retryable: (e: unknown) => boolean; retryMs?: number; maxRetries?: number }) {
  const retryMs = o.retryMs ?? 5_000;
  const maxRetries = o.maxRetries ?? 4;
  let wanted: Locale | null = null;
  /** What the server last said it has: the sign-in answer, /auth/me or a PATCH answer. */
  let confirmed: Locale | null = null;
  let send: Send | null = null;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retries = 0;
  /** A value the server turned down (400): not sent again until the language changes. */
  let refused: Locale | null = null;

  async function loop() {
    while (send && wanted && wanted !== confirmed && wanted !== refused) {
      const target = wanted;
      try {
        const r = await send(target);
        confirmed = isLocale(r?.locale) ? r.locale : target;
        retries = 0;
      } catch (e) {
        // a passing failure keeps the app's language and tries again a little later; anything else waits for the next change
        if (o.retryable(e) && retries < maxRetries) {
          timer ??= setTimeout(() => {
            timer = null;
            kick();
          }, retryMs * 2 ** retries++);
        } else if (!o.retryable(e)) refused = target;
        return;
      }
    }
  }

  function kick() {
    if (running) return void running.then(kick);
    running = loop().finally(() => {
      running = null;
    });
  }

  return {
    /** The language the app is in now; sent with the sign-in when it's known by then. */
    wanted: () => wanted,
    /** The language changed (decided at open, picked by the user): sync it if a session is up. */
    want(l: Locale) {
      if (l === wanted) return;
      wanted = l;
      refused = null;
      retries = 0;
      kick();
    },
    /** A session is ready; `saved` is the server's user.locale from the sign-in or /auth/me. */
    start(saved: unknown, s: Send) {
      confirmed = isLocale(saved) ? saved : null;
      send = s;
      retries = 0;
      kick();
    },
    /** The session ended: nothing more is sent until the next one starts. */
    stop() {
      send = null;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    /** Waits for the PATCH in flight, if any (tests). */
    settled: () => running ?? Promise.resolve(),
  };
}
