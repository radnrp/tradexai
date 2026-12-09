// Public config only. Bot token, JWT/OTP secrets and gateway keys never belong in the frontend.
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3003").replace(/\/+$/, "");
export const BOT_USERNAME = process.env.NEXT_PUBLIC_BOT_USERNAME ?? "";
export const MINI_APP_SHORT_NAME = process.env.NEXT_PUBLIC_MINI_APP_SHORT_NAME ?? "";
/** Public support link for the deposit form; the server's depositUi.supportUrl wins when it has one. A URL only, never a key. */
export const SUPPORT_URL = process.env.NEXT_PUBLIC_SUPPORT_URL ?? "";
/**
 * WalletConnect (Reown) project id for connecting an Aster account from a wallet app. Public by design; the app's domain must be
 * allow-listed for it at cloud.reown.com. Empty: only a wallet built into the browser can connect.
 */
export const WALLETCONNECT_PROJECT_ID = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID ?? "";
/** Aster's own site, where the user funds their Aster account and manages its API wallets. */
export const ASTER_SITE_URL = (process.env.NEXT_PUBLIC_ASTER_SITE_URL || "https://www.asterdex.com").replace(/\/+$/, "");
