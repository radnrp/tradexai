import type { AsterActivityItem, AsterPlan, AsterPosition, AsterStatus, AsterTypedData, ProfitLock, TrialProfitProtection } from "./api/types";
import { t, type Key } from "./i18n/index.ts";
import { fmtDateUtc } from "./format.ts";
import { add, ceilTo, cmp, div, fmt, sign, sub } from "./money.ts";

// Aster mode (guide 2026-11-19, API c69286c): XENO trades on the user's own Aster futures account, after a subscription bought with
// in-app money and one wallet signature. Everything here is decided from what the server sends; amounts stay decimal strings.

/** The Aster balance below which XENO opens nothing new. Text only: the server's low_balance warning is what decides. */
export const ASTER_MIN_BALANCE = 50;
/** A Telegram button from the bot opens the app on the Aster dashboard with this start param. */
export const ASTER_START_PARAM = "aster";
export const isAsterStartParam = (startParam: string | null | undefined) => startParam === ASTER_START_PARAM;
/**
 * PRO's way in (guide 2026-12-08): the upgrade page, which moves on to the Agent tab once PRO runs. Every way in (Home, Profile, bot
 * buttons, /aster, finished flows) lands here.
 */
export const ASTER_TAB = "/pro";

type ErrorLike = { status?: unknown; details?: unknown };
const httpStatus = (e: unknown) => (e && typeof e === "object" && typeof (e as ErrorLike).status === "number" ? ((e as ErrorLike).status as number) : null);
const body = (e: unknown) => ((e && typeof e === "object" ? (e as ErrorLike).details : null) ?? null) as { code?: unknown; message?: unknown; details?: unknown } | null;

/**
 * Whether the mode is on, from GET /aster/status: an answer means on, 404 means off (hide every way in), anything else is not known
 * yet (401 comes before the check, a network error says nothing), so the ways in stay hidden but a page doesn't give up on it.
 */
export function asterAvailability(q: { data?: unknown; error?: unknown }): "on" | "off" | "unknown" {
  if (q.data) return "on";
  return httpStatus(q.error) === 404 ? "off" : "unknown";
}

// ---- connection

export type AsterView =
  /** new: never started; pending: prepared, not signed; revoked: the user disconnected; failed: Aster turned the approval down. */
  | { stage: "intro"; kind: "new" | "pending" | "revoked" | "failed"; lastError: string | null }
  | { stage: "approving" }
  /** lost: the connection broke after it had worked (status error with an account read before). */
  | { stage: "dashboard"; lost: boolean; lastError: string | null };

export function asterView(s: AsterStatus): AsterView {
  const c = s.connection;
  // "none": a risk tier was picked before connecting (guide §3), which is the same as never started
  if (!c || c.status === "none") return { stage: "intro", kind: "new", lastError: null };
  switch (c.status) {
    case "approving":
      return { stage: "approving" };
    case "connected":
      return { stage: "dashboard", lost: false, lastError: null };
    case "error":
      // an account read means it once worked, and its positions and numbers are still worth seeing
      return s.account ? { stage: "dashboard", lost: true, lastError: c.lastError } : { stage: "intro", kind: "failed", lastError: c.lastError };
    case "revoked":
      return { stage: "intro", kind: "revoked", lastError: null };
    default:
      return { stage: "intro", kind: "pending", lastError: null };
  }
}

/**
 * GET /aster/status polling: every 3 s while the connection is being approved, every 15 s once that has taken a minute (Aster can be
 * slow for a few minutes), otherwise every 30 s (the account is synced about once a minute). React Query stops while the app is hidden.
 */
export function asterPollMs(status: string | null | undefined, approvingSince: number | null, now: number): number {
  if (status !== "approving") return 30_000;
  return approvingSince != null && now - approvingSince >= 60_000 ? 15_000 : 3_000;
}

/**
 * The new key was approved but Aster won't confirm it yet: a new Aster account shows its keys only after its first deposit
 * (Aster -5050; the server's deposit_required warning while approving). It connects by itself once the deposit arrives.
 */
export const needsDeposit = (s: AsterStatus) => s.connection?.status === "approving" && s.warnings.includes("deposit_required");

/** Aster is slower than usual once approval has gone on for a minute. */
export const approvingSlow = (approvingSince: number | null, now: number) => approvingSince != null && now - approvingSince >= 60_000;

export type AsterWarningAction = "fund" | "aster" | "reconnect" | "renew";
const WARNINGS: Record<string, { text: Key; action: AsterWarningAction }> = {
  low_balance: { text: "Your Aster balance is under {min} USDT, so XENO won't open new trades.", action: "fund" },
  hedge_mode: { text: "Your Aster account is in Hedge mode. To let XENO trade, set the position mode to One‑way in Aster's settings.", action: "aster" },
  agent_expiring: { text: "Your connection expires soon. Please connect again.", action: "reconnect" },
  subscription_expiring: { text: "Your plan ends in less than 3 days.", action: "renew" },
};

/** The server's warnings as text, in its order; a code this build doesn't know is left out rather than shown raw. */
export function asterWarnings(codes: readonly string[]): { code: string; text: string; action: AsterWarningAction }[] {
  return codes.flatMap((code) => (WARNINGS[code] ? [{ code, text: t(WARNINGS[code].text, { min: ASTER_MIN_BALANCE }), action: WARNINGS[code].action }] : []));
}

/**
 * The three steps in the guide's order: connect, fund the Aster account, subscribe. Funded is the server's call: an account read and
 * no low_balance warning. All done: the steps card goes away.
 */
export function asterSetup(s: AsterStatus) {
  const connect = s.connection?.status === "connected";
  const fund = connect && !!s.account && !s.warnings.includes("low_balance");
  const subscribe = !!s.subscription;
  return { connect, fund, subscribe, done: connect && fund && subscribe };
}

export type AsterStepState = "done" | "current" | "waiting" | "upcoming";
export type AsterStep = { key: "connect" | "fund" | "plan"; state: AsterStepState; title: string; text: string; action?: { label: string; href: string } };

/**
 * The three steps of TradeXai PRO, in the order the user takes them (decision 2026-12-09): buy a plan, connect the Aster account
 * (one signature), fund it (a new Aster account is confirmed only after its first deposit). Each is done, current (the one with a
 * button), waiting (on Aster or the deposit, nothing to tap) or upcoming. At most one step is current: until a plan is bought,
 * that's the plan, and what comes after it only waits its turn.
 */
export function asterSteps(s: AsterStatus): { steps: AsterStep[]; done: number } {
  const c = s.connection;
  const planned = !!s.subscription;
  const connected = c?.status === "connected";
  const deposit = needsDeposit(s);
  const funded = connected && !!s.account && !s.warnings.includes("low_balance");
  const minText = t("At least {min} USDT on BNB Smart Chain (BSC), on Aster's site.", { min: ASTER_MIN_BALANCE });
  const connectText = t("One signature in your wallet. No Aster account yet? This signature creates it.");
  // before the plan, a step that would be current only waits its turn
  const turn = (step: AsterStep): AsterStep => (planned || step.state !== "current" ? step : { key: step.key, state: "upcoming", title: step.title, text: step.text });
  const connectNow = (title: Key, text: string, label: Key): AsterStep => ({ key: "connect", state: "current", title: t(title), text, action: { label: t(label), href: "/aster/connect" } });

  const plan: AsterStep = planned
    ? { key: "plan", state: "done", title: t("Plan active"), text: t("Until {date}", { date: fmtDateUtc(s.subscription!.expiresAt) }) }
    : { key: "plan", state: "current", title: t("Choose a plan"), text: t("Starts the day you buy."), action: { label: t("Choose a plan"), href: "/pro#plans" } };

  let connect: AsterStep;
  if (connected) connect = { key: "connect", state: "done", title: t("Aster account connected"), text: t("XENO has a key that can only trade.") };
  else if (c?.status === "approving")
    connect = deposit
      ? { key: "connect", state: "waiting", title: t("Signed"), text: t("Confirmed by itself after your first deposit.") }
      : { key: "connect", state: "waiting", title: t("Signed"), text: t("Aster is confirming it.") };
  else if (c?.status === "error")
    connect = s.account
      ? connectNow("Connection cut", t("Connect again to let XENO trade."), "Connect again")
      : connectNow("Connect your Aster account", t("The connection didn't go through."), "Connect again");
  else if (c?.status === "revoked") connect = connectNow("Connect your Aster account", t("You disconnected. Connect again to let XENO trade."), "Connect again");
  else connect = connectNow("Connect your Aster account", connectText, c?.status === "pending" ? "Finish connecting" : "Connect wallet");

  let fund: AsterStep;
  if (funded) fund = { key: "fund", state: "done", title: t("Aster account funded"), text: t("Balance {amount} USDT", { amount: fmt(s.account!.equity) }) };
  else if (deposit || connected)
    fund = {
      key: "fund",
      state: "current",
      title: t("Fund your Aster account"),
      text: connected && s.account ? t("Balance {amount} USDT. At least {min} USDT is needed.", { amount: fmt(s.account.equity), min: ASTER_MIN_BALANCE }) : minText,
      action: { label: t("How to deposit"), href: "/aster/fund" },
    };
  else fund = { key: "fund", state: "upcoming", title: t("Fund your Aster account"), text: minText };

  const steps = [plan, turn(connect), turn(fund)];
  return { steps, done: steps.filter((x) => x.state === "done").length };
}

/** What XENO is doing on the account, for the status pill. */
export function asterState(s: AsterStatus): { label: string; tone: "ok" | "pending" | "bad" | "idle" } {
  const c = s.connection;
  // broke after it worked (an account was read) vs. turned down at the start
  if (c?.status === "error") return { label: s.account ? t("Connection lost") : t("Connection failed"), tone: "bad" };
  if (c?.status === "approving") return { label: needsDeposit(s) ? t("Waiting for your deposit") : t("Verifying connection"), tone: "pending" };
  if (c?.status !== "connected") return { label: t("Not connected"), tone: "idle" };
  if (!s.subscription) return { label: t("No plan"), tone: "idle" };
  if (c.paused) return { label: t("Paused by you"), tone: "pending" };
  if (s.warnings.includes("low_balance") || s.warnings.includes("hedge_mode")) return { label: t("Needs your action"), tone: "pending" };
  return { label: t("Trading"), tone: "ok" };
}

/** Whole days left before `iso`, never below zero. */
export const daysLeft = (iso: string, now: number) => Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));

// ---- errors (always on `code`, never on the message)

export type AsterErrorContext = "prepare" | "complete" | "subscribe" | "control";
export type AsterErrorAction = "restart" | "reprepare" | "deposit" | "reload_plans" | "reconnect";
export type AsterError = { code: string; title: string; detail?: string; action?: AsterErrorAction; spendable?: string; price?: string };

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/**
 * An Aster answer as text and what to do next; null for an error that isn't Aster's own (network, 5xx, 429…): describeError then.
 * A validation 400 has an array message and no code: on complete it's a signature the server can't take (a smart-contract wallet
 * signs longer than 65 bytes), on prepare an address.
 */
export function asterError(e: unknown, ctx: AsterErrorContext): AsterError | null {
  const status = httpStatus(e);
  const b = body(e);
  const code = str(b?.code);
  // a 409 on a purchase is a reused Idempotency-Key, except the offer's own price change (it has its code)
  if (status === 409 && ctx === "subscribe" && code !== "ASTER_PRICE_CHANGED")
    return { code: "CONFLICT", title: t("Tap again to buy"), detail: t("That request was already used for another plan. Nothing was charged for this one.") };
  switch (code) {
    case "ASTER_INVALID_WALLET":
      return { code, title: t("This wallet address isn't valid.") };
    case "ASTER_POSITIONS_OPEN":
      return { code, title: t("Open trades on your current account"), detail: t("You can't connect a different wallet while your current Aster account has open trades.") };
    case "ASTER_NOT_CONFIGURED":
      return { code, title: t("Connecting isn't available right now"), detail: t("Try again a little later.") };
    case "ASTER_SIGNATURE_MISMATCH":
      return { code, title: t("The signature doesn't match this wallet."), detail: t("Start again and sign with the same wallet."), action: "restart" };
    case "ASTER_PREPARE_EXPIRED":
      return { code, title: t("The request expired"), detail: t("Sign again to finish connecting."), action: "reprepare" };
    case "ASTER_NOT_PREPARED":
      return { code, title: t("Start connecting again"), action: "restart" };
    case "ASTER_INSUFFICIENT_BALANCE": {
      const d = (b?.details ?? {}) as { spendable?: unknown; price?: unknown };
      const spendable = str(d.spendable);
      const price = str(d.price);
      return {
        code,
        title: t("Not enough balance"),
        detail: spendable && price ? t("Your usable balance is {spendable} USDT. This plan needs {price} USDT.", { spendable: fmt(spendable), price: shortPrice(price) }) : undefined,
        action: "deposit",
        spendable,
        price,
      };
    }
    case "ASTER_PLAN_UNAVAILABLE":
      return { code, title: t("This plan isn't available right now."), action: "reload_plans" };
    // PRO offer (guide 2026-12-09): the offer ended between showing the price and paying; nothing was charged
    case "ASTER_PRICE_CHANGED":
      return { code, title: t("The offer has ended. Check the new price."), action: "reload_plans" };
    case "ASTER_NOT_CONNECTED":
      return { code, title: t("Connect your Aster account first."), action: "reconnect" };
  }
  if (status === 400 && Array.isArray(b?.message)) {
    if (ctx === "complete")
      return { code: "VALIDATION", title: t("This wallet's signature isn't supported"), detail: t("Use a regular wallet such as MetaMask, Trust Wallet or OKX Wallet."), action: "restart" };
    if (ctx === "prepare") return { code: "VALIDATION", title: t("This wallet address isn't valid.") };
  }
  return null;
}

// ---- plans

/** saving: whole percent cheaper a month than the shortest plan; null for that plan itself or when it can't be worked out. */
export type PlanView = { plan: AsterPlan; monthly: string | null; best: boolean; saving: number | null };

/**
 * Plans shortest first with their price a month. The best value is the one lowest price a month, from the server's own prices (never
 * a fixed plan id), and only when there's more than one plan and nothing ties for it.
 */
export function planViews(plans: readonly AsterPlan[]): PlanView[] {
  const views: PlanView[] = [...plans]
    .sort((a, b) => a.months - b.months)
    .map((plan) => ({ plan, monthly: plan.months > 0 ? div(plan.price, String(plan.months), 2) : null, best: false, saving: null }));
  const priced = views.filter((v) => v.monthly != null);
  // against the shortest plan's price a month, read at 8 decimals so rounding of the shown monthly price doesn't move it
  const base = priced[0] ? div(priced[0].plan.price, String(priced[0].plan.months), 8) : null;
  for (const v of priced.slice(1)) {
    const own = div(v.plan.price, String(v.plan.months), 8);
    const ratio = base && own ? div(own, base, 4) : null;
    const pct = ratio == null ? null : Math.round((1 - Number(ratio)) * 100);
    v.saving = pct != null && pct > 0 ? pct : null;
  }
  if (priced.length > 1) {
    const low = priced.reduce((m, v) => (cmp(v.monthly!, m.monthly!) < 0 ? v : m));
    if (priced.filter((v) => cmp(v.monthly!, low.monthly!) === 0).length === 1) low.best = true;
  }
  return views;
}

/** The trial profit buying this plan locks (guide 2026-12-14), or null when it locks none: then nothing is said about it. */
export const planProfitLock = (plan: Pick<AsterPlan, "trialProfitLock"> | null | undefined): ProfitLock | null =>
  plan?.trialProfitLock && sign(plan.trialProfitLock.amount) > 0 ? plan.trialProfitLock : null;

/**
 * What's missing to pay `price` from the TradeXai balance, or null when it's enough as far as the app can tell (the server checks the
 * rest: open trades, a profit share owed). Locked trial profit is in the balance but can't be spent, a renewal included. `locked`:
 * the balance alone would have covered it, so the user is told why a deposit opens.
 */
export function planShortfall(
  price: string,
  balance: string | null,
  profit: Pick<TrialProfitProtection, "enabled" | "withdrawalConditionMet" | "lockedProfit"> | null | undefined,
): { amount: string; usable: string; locked: boolean } | null {
  if (balance == null) return null;
  const held = profit?.enabled && !profit.withdrawalConditionMet ? profit.lockedProfit : "0";
  const usable = cmp(balance, held) > 0 ? sub(balance, held) : "0";
  if (cmp(price, usable) <= 0) return null;
  return { amount: ceilTo(sub(price, usable), 2), usable, locked: cmp(price, balance) <= 0 };
}

/** "100.00000000" → "100", "149.50000000" → "149.5": a price as a short label. */
export const shortPrice = (v: string) => (v.includes(".") ? v.replace(/\.?0+$/, "") : v);

// ---- positions and activity

/** "NEARUSDT" → "NEAR". */
export const asterCoin = (symbol: string | null | undefined) => (symbol ? symbol.replace(/USDT$/, "") || symbol : "—");

/** Net P&L of a closed position: realizedPnl + commission + funding, all read from Aster; null until it's known. */
export function asterNet(p: Pick<AsterPosition, "realizedPnl" | "commission" | "funding">): string | null {
  if (p.realizedPnl == null) return null;
  return add(add(p.realizedPnl, p.commission ?? "0"), p.funding ?? "0");
}

const POSITION_STATUS: Record<string, Key> = { opening: "Opening", open: "Open", closing: "Closing", closed: "Closed" };
export const asterPositionStatus = (s: string) => (POSITION_STATUS[s] ? t(POSITION_STATUS[s]) : s.replace(/_/g, " "));

const CLOSE_REASON: Record<string, Key> = {
  stop_loss: "Stop loss",
  time_exit: "72-hour limit",
  external_close: "Closed by you on Aster",
  stop_failed_exit: "Safety close (stop loss couldn't be placed)",
  entry_failed: "Entry didn't go through",
};
export const asterCloseReason = (r: string | null) => (r ? (CLOSE_REASON[r] ? t(CLOSE_REASON[r]) : r.replace(/_/g, " ")) : "—");
/** An entry that never filled: shown greyed, never as a trade with a result. */
export const isFailedEntry = (p: Pick<AsterPosition, "closeReason">) => p.closeReason === "entry_failed";

export const asterSide = (side: string) => (side === "short" ? t("Short") : side === "long" ? t("Long") : side);

const ORDER: Record<string, Key> = { entry: "Entry order", stop: "Stop-loss order", exit: "Exit order" };
const ORDER_STATUS: Record<string, Key> = {
  NEW: "Placed",
  PARTIALLY_FILLED: "Partly filled",
  FILLED: "Filled",
  CANCELED: "Cancelled",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  REJECTED: "Rejected",
};
const SKIPPED: Record<string, Key> = {
  subscription_inactive: "No active plan",
  not_connected: "Account wasn't connected",
  user_paused: "Trading was paused by you",
  strategy_halted: "Trading was paused by the system for now",
  hedge_mode: "Account was in Hedge mode",
  insufficient_balance: "Balance was under {min} USDT",
  daily_loss: "Daily loss limit (10%) was reached",
  position_limit: "A position on this coin was already open",
  max_positions: "The most open positions were reached",
  price_divergence: "Price difference was too large",
  order_rejected: "The exchange rejected the order",
  leverage_rejected: "The exchange rejected the order",
};

// typed as a key, so the type check sees it needs a Persian entry like the table's
const SKIPPED_OTHER: Key = "Risk conditions didn't allow it";

/** One activity row: an order sent on the user's account, or a signal not run for them (and why). */
export function asterActivity(a: AsterActivityItem): { title: string; detail: string; skipped: boolean } {
  if (a.type === "order") {
    const status = a.status ? (ORDER_STATUS[a.status] ? t(ORDER_STATUS[a.status]) : a.status.toLowerCase().replace(/_/g, " ")) : "";
    return { title: ORDER[a.code] ? t(ORDER[a.code]) : a.code.replace(/_/g, " "), detail: status, skipped: false };
  }
  return { title: t("Signal skipped"), detail: t(SKIPPED[a.code] ?? SKIPPED_OTHER, { min: ASTER_MIN_BALANCE }), skipped: true };
}

/** Wins as a whole percent of closed positions; null ("—") with none closed. A ratio for display, not money. */
export const asterWinRate = (wins: number, closed: number) => (closed > 0 ? `${Math.round((wins / closed) * 100)}%` : null);

/** A page shorter than the limit is the last one (the API sends no total). */
export const hasMore = (items: readonly unknown[], limit: number) => items.length >= limit;

// ---- signing

const DOMAIN_FIELDS = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

/**
 * The eth_signTypedData_v4 payload for the server's typed data, unchanged: only EIP712Domain is added to `types`, built from the
 * fields the domain actually has (a type the server already sent wins). Field order, types and values are never touched.
 */
export function typedDataPayload(td: AsterTypedData): string {
  const EIP712Domain = DOMAIN_FIELDS.filter((f) => f.name in td.domain).map((f) => ({ ...f }));
  return JSON.stringify({ types: { EIP712Domain, ...td.types }, domain: td.domain, primaryType: td.primaryType, message: td.message });
}

/** The chain the wallet has to be on before it signs (BSC, 56), from the typed data's own domain. */
export const signChainHex = (td: AsterTypedData) => `0x${Number(td.domain.chainId).toString(16)}`;

/**
 * A chain id however a wallet answers eth_chainId: browser wallets send hex text ("0x38"), WalletConnect's provider a plain number
 * (56), some decimal text ("56") or a CAIP id ("eip155:56"). NaN for anything else.
 */
export function chainNumber(v: unknown): number {
  if (typeof v === "number") return Number.isInteger(v) ? v : NaN;
  if (typeof v !== "string") return NaN;
  const s = v.trim().replace(/^eip155:/, "");
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

export const BSC_CHAIN = {
  chainId: "0x38",
  chainName: "BNB Smart Chain",
  nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
  rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
  blockExplorerUrls: ["https://bscscan.com"],
};

export const isEvmAddress = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);

/**
 * A wallet link (…/wc?uri=…) with its WalletConnect URI encoded once. Inside Telegram on Android the wallet picker (Reown AppKit)
 * encodes the URI twice, for a Telegram that once decoded it on the way out; today's Telegram passes it as it is, so the wallet
 * decodes once, finds wc%3A… and refuses it (MetaMask: "Invalid deeplink"; Trust Wallet opens and shows nothing). Any other link
 * comes back unchanged.
 */
export function singleEncodedWcLink(url: string): string {
  return url.replace(/([?&]uri=)(wc%253A[^&#]*)/i, (_, key: string, twice: string) => {
    try {
      return key + decodeURIComponent(twice);
    } catch {
      return key + twice;
    }
  });
}

/**
 * A wallet's signature as the server takes it: 65 bytes, 0x + 130 hex. Some wallets (hardware ones among them) end with v 0/1
 * instead of 27/28; that's the same signature and is sent as 27/28. Anything else (a smart-contract wallet's longer signature) is
 * null: the server would turn it down.
 */
export function normalizeSignature(sig: unknown): string | null {
  if (typeof sig !== "string" || !/^0x[0-9a-fA-F]{130}$/.test(sig)) return null;
  const v = parseInt(sig.slice(130), 16);
  return v === 0 || v === 1 ? sig.slice(0, 130) + (v + 27).toString(16) : sig;
}
