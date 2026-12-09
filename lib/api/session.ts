// Session + transport: Telegram initData login, single-flight refresh, one retry on 401.
import { campaignCode, isUuid4, quietly, uuid4 } from "@/lib/analytics";
import { API_BASE } from "@/lib/env";
import { createLocaleSync } from "@/lib/locale-sync";
import { tg, type TgWebApp, waitForTelegram } from "@/lib/telegram";
import type { Session, User } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    public details: unknown,
    public requestId: string | null = null,
    public retryAfter: string | null = null,
  ) {
    super(serverMessage(details) ?? (status === 0 ? "Can't reach the server." : `Server error (${status})`));
  }
  /** Network failure or 5xx: a money action may or may not have happened. */
  get uncertain() {
    return this.status === 0 || this.status >= 500;
  }
}

export class NotInTelegramError extends Error {}

/** Machine-readable error code from the body, e.g. "DEPOSIT_BELOW_MINIMUM". */
export const apiErrorCode = (e: unknown) =>
  e instanceof ApiError ? ((e.details as { code?: unknown } | null)?.code as string | undefined) : undefined;

function serverMessage(d: unknown): string | null {
  const m = (d as { message?: unknown } | null)?.message;
  if (Array.isArray(m)) return m.join("\n");
  return typeof m === "string" && m ? m : null;
}

/** `signal`: React Query's, so a screen that's left (a tab switched away from) stops waiting for its answer. */
type Opts = { method?: "GET" | "POST" | "PUT" | "PATCH"; body?: unknown; key?: string; signal?: AbortSignal };

async function send(path: string, o: Opts, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (o.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (o.key) headers["Idempotency-Key"] = o.key;
  try {
    return await fetch(`${API_BASE}/v1${path}`, {
      method: o.method ?? "GET",
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      cache: "no-store",
      signal: o.signal,
    });
  } catch (e) {
    // a cancelled request isn't a connection problem
    if (o.signal?.aborted) throw e;
    throw new ApiError(0, null);
  }
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: res.ok ? "Unexpected response from server." : text.slice(0, 200) };
    if (res.ok) throw new ApiError(502, data, res.headers.get("X-Request-ID"));
  }
  if (!res.ok) throw new ApiError(res.status, data, res.headers.get("X-Request-ID"), res.headers.get("Retry-After"));
  return data as T;
}

// Tokens live in memory. The refresh token is mirrored to sessionStorage only so a WebView reload
// survives (initData is single-use, so a reload can't log in again).
// shortcut: sessionStorage is readable by any script on this origin; move to a BFF httpOnly cookie if the threat model needs it.
const STORE = "txai.session";
let access: string | null = null;
let refreshTok: string | null = null;
let uid = "";
let refreshing: Promise<boolean> | null = null;
let booting: Promise<User> | null = null;
const expiredListeners = new Set<() => void>();

function store(s: Pick<Session, "accessToken" | "refreshToken">) {
  access = s.accessToken;
  refreshTok = s.refreshToken;
  try {
    sessionStorage.setItem(STORE, JSON.stringify({ uid, rt: s.refreshToken }));
  } catch {}
}

export function clearSession() {
  access = refreshTok = null;
  booting = null;
  try {
    sessionStorage.removeItem(STORE);
  } catch {}
}

export function onSessionExpired(cb: () => void) {
  expiredListeners.add(cb);
  return () => void expiredListeners.delete(cb);
}

/** Never retried: reusing a rotated refresh token revokes the whole session. */
function refresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (!refreshTok) return false;
      try {
        store(await parse<Session>(await send("/auth/refresh", { method: "POST", body: { refreshToken: refreshTok } }, null)));
        return true;
      } catch {
        clearSession();
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// One anonymous visit per real app open (POST /analytics/visits), so a campaign link's opens can be counted before sign-in.
// The id survives a reload of the same open (same auth_date and start param) and every retry, so the server counts it once.
const VISIT = "txai.visit";
/** The open is sent first so the login can claim it, but sign-in never waits on it longer than this. */
const VISIT_WAIT_MS = 1_500;
let visit: { id: string; sent: Promise<boolean> } | null = null;

function openVisit(app: TgWebApp) {
  if (visit) return visit;
  const start = app.initDataUnsafe.start_param;
  const key = `${app.initDataUnsafe.auth_date ?? ""}:${start ?? ""}`;
  let id: string | null = null;
  try {
    const saved = JSON.parse(sessionStorage.getItem(VISIT) ?? "null") as { key?: unknown; id?: unknown } | null;
    if (saved?.key === key && isUuid4(saved.id)) id = saved.id;
  } catch {}
  id ??= uuid4();
  try {
    sessionStorage.setItem(VISIT, JSON.stringify({ key, id }));
  } catch {}
  // public and anonymous: no token, and only the visit id and campaign code (undefined drops out of the JSON)
  const body = { visitId: id, campaignCode: campaignCode(start) };
  const sent = quietly(async () => parse(await send("/analytics/visits", { method: "POST", body }, null)), {
    tries: 3,
    delayMs: 1_000,
    retryable: (e) => e instanceof ApiError && e.uncertain,
  });
  visit = { id, sent };
  return visit;
}

async function doBoot(): Promise<User> {
  const app = await waitForTelegram();
  const initData = app?.initData;
  if (!app || !initData) throw new NotInTelegramError();
  uid = String(app.initDataUnsafe.user?.id ?? "");
  const v = openVisit(app);

  let saved: { uid?: string; rt?: string } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
  } catch {}
  if (saved?.rt && saved.uid === uid) {
    refreshTok = saved.rt;
    if (await refresh()) return api<User>("/auth/me");
  }

  await Promise.race([v.sent, new Promise((r) => setTimeout(r, VISIT_WAIT_MS))]);
  // the server ties the visit to this account only if the signed start param agrees with it. The language goes along when it's
  // known by now (not while a campaign open still asks for it): left out, the server keeps what it has.
  const body = { initData, visitId: v.id, locale: localeSync.wanted() ?? undefined };
  const s = await parse<Session>(await send("/auth/telegram", { method: "POST", body }, null));
  store(s);
  landing = s.landing === "pro" ? "pro" : null;
  return s.user;
}

// TradeXai PRO (guide §6): the sign-in says the link that opened the app leads to PRO. Read once by ProLink after sign-in.
let landing: "pro" | null = null;
/** The sign-in's landing, handed out once (a later read gets null, so a page change never sends the user back). */
export function takeLanding(): "pro" | null {
  const l = landing;
  landing = null;
  return l;
}

/** Shared boot promise so re-renders/effects never send initData twice. */
export function boot(): Promise<User> {
  booting ??= doBoot().catch((e) => {
    booting = null;
    throw e;
  });
  return booting;
}

export async function api<T>(path: string, o: Opts = {}): Promise<T> {
  let res = await send(path, o, access);
  if (res.status === 401) {
    if (await refresh()) res = await send(path, o, access);
    else expiredListeners.forEach((l) => l());
  }
  return parse<T>(res);
}

export const telegramUser = () => tg()?.initDataUnsafe.user;

/** The app's language as the bot should use it; a passing failure (network, 5xx, 429) is sent again a little later. */
export const localeSync = createLocaleSync({ retryable: (e) => e instanceof ApiError && (e.uncertain || e.status === 429) });

/**
 * A request to this app's own server (not the API) carrying the session's access token, so the server can check it with the API;
 * a 401 refreshes once like api(). The token goes only to the same origin.
 */
export async function ownServer(path: string, init: { method: "POST"; body: Blob | string; headers?: Record<string, string> }): Promise<Response> {
  const go = () =>
    fetch(path, { method: init.method, body: init.body, cache: "no-store", headers: { ...init.headers, ...(access ? { Authorization: `Bearer ${access}` } : {}) } });
  let res: Response;
  try {
    res = await go();
    if (res.status === 401 && (await refresh())) res = await go();
  } catch {
    throw new ApiError(0, null);
  }
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null));
  return res;
}
