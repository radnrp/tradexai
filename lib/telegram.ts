// Thin typing over window.Telegram.WebApp (loaded from telegram.org in the root layout).

export interface TgUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  /** The language of the Telegram app, e.g. "fa" or "en"; absent on some clients. */
  language_code?: string;
  /** Only Premium users may put a link on a story. */
  is_premium?: boolean;
}

export interface TgWebApp {
  initData: string;
  /** Unsigned: fine for an anonymous open, never an identity. auth_date is new on every real open, so a reload keeps it. */
  initDataUnsafe: { user?: TgUser; start_param?: string; auth_date?: number };
  version: string;
  platform: string;
  ready(): void;
  expand(): void;
  close(): void;
  isVersionAtLeast(v: string): boolean;
  setHeaderColor(c: string): void;
  setBackgroundColor(c: string): void;
  setBottomBarColor?(c: string): void;
  disableVerticalSwipes?(): void;
  openLink(url: string): void;
  openTelegramLink(url: string): void;
  /** Bot API 7.8, Telegram on phones only. `media_url` must be a public HTTPS image. */
  shareToStory?(mediaUrl: string, params?: { text?: string; widget_link?: { url: string; name?: string } }): void;
  /** Bot API 8.0: Telegram's own "save file" prompt; `accepted` is false when the user declines. */
  downloadFile?(params: { url: string; file_name: string }, callback?: (accepted: boolean) => void): void;
  /** Bot API 8.0: false while the mini app is minimized; absent on an older SDK. "activated" / "deactivated" report the change. */
  isActive?: boolean;
  onEvent?(event: "activated" | "deactivated", cb: () => void): void;
  offEvent?(event: "activated" | "deactivated", cb: () => void): void;
  BackButton: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
  HapticFeedback?: {
    impactOccurred(s: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
    notificationOccurred(t: "error" | "success" | "warning"): void;
    selectionChanged(): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export const tg = (): TgWebApp | undefined => (typeof window === "undefined" ? undefined : window.Telegram?.WebApp);

/** The SDK script doesn't block hydration, so wait briefly for it. */
export async function waitForTelegram(timeoutMs = 4000): Promise<TgWebApp | undefined> {
  const start = Date.now();
  while (!tg() && Date.now() - start < timeoutMs) await new Promise((r) => setTimeout(r, 50));
  return tg();
}

export const at = (v: string) => tg()?.isVersionAtLeast?.(v) ?? false;

export const haptic = {
  tap: () => at("6.1") && tg()?.HapticFeedback?.impactOccurred("light"),
  select: () => at("6.1") && tg()?.HapticFeedback?.selectionChanged(),
  success: () => at("6.1") && tg()?.HapticFeedback?.notificationOccurred("success"),
  error: () => at("6.1") && tg()?.HapticFeedback?.notificationOccurred("error"),
  warn: () => at("6.1") && tg()?.HapticFeedback?.notificationOccurred("warning"),
};

export function setupTelegramChrome(color: string) {
  const app = tg();
  if (!app) return;
  app.ready();
  app.expand();
  if (at("6.1")) {
    app.setHeaderColor(color);
    app.setBackgroundColor(color);
  }
  if (at("7.10")) app.setBottomBarColor?.(color);
  if (at("7.7")) app.disableVerticalSwipes?.(); // scrolling shouldn't swipe the app closed
}

export function openExternal(url: string) {
  const app = tg();
  if (url.startsWith("https://t.me/") && app && at("6.1")) app.openTelegramLink(url);
  else if (app && at("6.1")) app.openLink(url);
  else window.open(url, "_blank", "noopener");
}

/** Stories can only be posted from Telegram's phone apps (Bot API 7.8). */
export const canShareToStory = () => {
  const app = tg();
  return !!app?.shareToStory && at("7.8") && ["android", "android_x", "ios"].includes(app.platform);
};
/** Telegram's own save prompt (Bot API 8.0); a browser download link doesn't work inside its WebView. */
export const canDownloadFile = () => !!tg()?.downloadFile && at("8.0");
