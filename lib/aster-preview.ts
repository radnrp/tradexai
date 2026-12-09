// Dev-only fake Aster backend, for seeing the Aster screens while the server's mode is off. lib/api/client.ts loads it only under
// `next dev` with NEXT_PUBLIC_ASTER_PREVIEW=1, and a production build never includes it. Answers are shaped like the real contract
// (guide 2026-11-19) and kept in memory; the scenario picked on the preview bar is remembered in localStorage.
import { ApiError } from "./api/session";
import type * as T from "./api/types";

export type PreviewScenario = "new" | "deposit" | "connected" | "warnings" | "nosub" | "poor" | "lost" | "failed" | "revoked";
export const PREVIEW_SCENARIOS: PreviewScenario[] = ["new", "deposit", "connected", "warnings", "nosub", "poor", "lost", "failed", "revoked"];
export const PREVIEW_KEY = "txai.asterPreview";
/** The pretend wallet; lib/aster-wallet.ts's preview wallet answers with the same address. */
const WALLET = "0x5ae3c1b7d2f04a9e8b6c3d1f7a2e9b4c8d0f6a13";

const PLANS: T.AsterPlan[] = [
  { id: "aster-3m", months: 3, price: "100.00000000" },
  { id: "aster-6m", months: 6, price: "150.00000000" },
  { id: "aster-12m", months: 12, price: "200.00000000" },
];

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const inDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const copy = <X>(x: X): X => JSON.parse(JSON.stringify(x));
const bad = (code: string, message: string, details?: unknown) =>
  new ApiError(400, { statusCode: 400, error: "Bad Request", code, message, ...(details ? { details } : {}) });

const position = (p: Partial<T.AsterPosition> & Pick<T.AsterPosition, "id" | "symbol" | "side" | "status">): T.AsterPosition => ({
  quantity: null,
  entryPrice: null,
  stopPrice: null,
  closeReason: null,
  realizedPnl: null,
  commission: null,
  funding: null,
  openedAt: ago(90),
  closedAt: null,
  ...p,
});
const OPEN = [
  position({ id: "o1", symbol: "NEARUSDT", side: "long", status: "open", quantity: "30", entryPrice: "3.295", stopPrice: "3.195", openedAt: ago(140) }),
  position({ id: "o2", symbol: "SOLUSDT", side: "short", status: "open", quantity: "1.2", entryPrice: "142.31", stopPrice: "146.02", openedAt: ago(35) }),
];
const CLOSED = [
  position({ id: "c1", symbol: "UNIUSDT", side: "short", status: "closed", closeReason: "time_exit", quantity: "40", entryPrice: "8.1", stopPrice: "8.4", realizedPnl: "9.20000000", commission: "-0.30000000", funding: "0.02000000", openedAt: ago(4400), closedAt: ago(80) }),
  position({ id: "c2", symbol: "ETHUSDT", side: "long", status: "closed", closeReason: "stop_loss", quantity: "0.1", entryPrice: "3100", stopPrice: "3050", realizedPnl: "-5.00000000", commission: "-0.12000000", funding: "-0.01000000", openedAt: ago(3000), closedAt: ago(1500) }),
  position({ id: "c3", symbol: "LINKUSDT", side: "long", status: "closed", closeReason: "external_close", quantity: "12", entryPrice: "14.62", stopPrice: "14.1", realizedPnl: "2.31000000", commission: "-0.07000000", funding: "0.00000000", openedAt: ago(5000), closedAt: ago(2900) }),
  position({ id: "c4", symbol: "ADAUSDT", side: "long", status: "closed", closeReason: "entry_failed", openedAt: ago(6000), closedAt: ago(6000) }),
];
const ACTIVITY: T.AsterActivityItem[] = [
  { type: "order", code: "entry", status: "FILLED", symbol: "SOLUSDT", at: ago(35) },
  { type: "order", code: "stop", status: "NEW", symbol: "SOLUSDT", at: ago(35) },
  { type: "order", code: "exit", status: "FILLED", symbol: "UNIUSDT", at: ago(80) },
  { type: "skipped", code: "max_positions", status: null, symbol: "BTCUSDT", at: ago(200) },
  { type: "skipped", code: "insufficient_balance", status: null, symbol: "DOGEUSDT", at: ago(900) },
  { type: "skipped", code: "price_divergence", status: null, symbol: "ARBUSDT", at: ago(1300) },
];

const connection = (more: Partial<NonNullable<T.AsterStatus["connection"]>> = {}): NonNullable<T.AsterStatus["connection"]> => ({
  status: "connected",
  wallet: WALLET,
  agentExpiresAt: inDays(320),
  feeRate: "0",
  paused: false,
  lastError: null,
  ...more,
});
const ACCOUNT = () => ({ equity: "512.30000000", available: "480.10000000", syncedAt: ago(0.4) });

type State = { scenario: PreviewScenario; s: T.AsterStatus; approving: number; open: T.AsterPosition[]; closed: T.AsterPosition[]; activity: T.AsterActivityItem[] };

function build(scenario: PreviewScenario): State {
  const base = { enabled: true, subscription: null, connection: null, account: null, warnings: [] } as T.AsterStatus;
  const trading = { ...base, subscription: { active: true as const, expiresAt: inDays(80) }, connection: connection(), account: ACCOUNT() };
  const s: Record<PreviewScenario, T.AsterStatus> = {
    new: base,
    // signed, but Aster confirms a new account only after its first deposit (stays approving until the scenario changes)
    deposit: { ...base, connection: connection({ status: "approving", agentExpiresAt: null }), warnings: ["deposit_required"] },
    connected: trading,
    warnings: {
      ...trading,
      subscription: { active: true, expiresAt: inDays(2) },
      connection: connection({ agentExpiresAt: inDays(9) }),
      account: { equity: "38.20000000", available: "38.20000000", syncedAt: ago(0.6) },
      warnings: ["low_balance", "hedge_mode", "agent_expiring", "subscription_expiring"],
    },
    nosub: { ...trading, subscription: null },
    poor: { ...trading, subscription: null },
    lost: { ...trading, connection: connection({ status: "error", lastError: "Agent is not authorized" }) },
    failed: { ...base, connection: connection({ status: "error", agentExpiresAt: null, lastError: "Agent name already exists" }) },
    revoked: { ...base, connection: connection({ status: "revoked" }) },
  };
  const working = ["connected", "warnings", "lost"].includes(scenario);
  return { scenario, s: s[scenario], approving: 0, open: working ? copy(OPEN) : [], closed: scenario === "new" || scenario === "failed" ? [] : copy(CLOSED), activity: scenario === "new" || scenario === "failed" ? [] : copy(ACTIVITY) };
}

const isScenario = (v: unknown): v is PreviewScenario => PREVIEW_SCENARIOS.includes(v as PreviewScenario);
export function currentScenario(): PreviewScenario {
  try {
    const v = localStorage.getItem(PREVIEW_KEY);
    if (isScenario(v)) return v;
  } catch {}
  return "new";
}
let st: State | null = null;
const state = () => (st && st.scenario === currentScenario() ? st : (st = build(currentScenario())));

/** Starts the picked scenario over. */
export function setScenario(scenario: PreviewScenario) {
  try {
    localStorage.setItem(PREVIEW_KEY, scenario);
  } catch {}
  st = build(scenario);
}

export async function status(): Promise<T.AsterStatus> {
  await wait(250);
  const x = state();
  // like the server: Aster checks the new key for a few polls, then it's connected and the account is read
  if (x.s.connection?.status === "approving" && !x.s.warnings.includes("deposit_required") && ++x.approving >= 3) {
    x.s.connection = connection({ paused: x.s.connection.paused });
    x.s.account ??= ACCOUNT();
    x.s.warnings = x.s.warnings.filter((w) => w !== "agent_expiring");
  }
  return copy(x.s);
}

export async function plans() {
  await wait(300);
  return { items: copy(PLANS) };
}

export async function subscribe(planId: string): Promise<{ subscription: T.AsterSubscription }> {
  await wait(700);
  const x = state();
  const plan = PLANS.find((p) => p.id === planId);
  if (!plan) throw bad("ASTER_PLAN_UNAVAILABLE", "This subscription plan is not available");
  if (x.scenario === "poor") throw bad("ASTER_INSUFFICIENT_BALANCE", "Not enough spendable balance for this plan", { spendable: "37.50000000", price: plan.price });
  // stacks after the plan still running, like the server
  const from = x.s.subscription ? Math.max(Date.now(), Date.parse(x.s.subscription.expiresAt)) : Date.now();
  const startsAt = new Date(from).toISOString();
  const expiresAt = new Date(from + plan.months * 30 * 864e5).toISOString();
  x.s.subscription = { active: true, expiresAt };
  x.s.warnings = x.s.warnings.filter((w) => w !== "subscription_expiring");
  return { subscription: { id: `preview-${Date.now()}`, planId: plan.id, months: plan.months, price: plan.price, startsAt, expiresAt } };
}

export async function prepare(wallet: string): Promise<{ typedData: T.AsterTypedData }> {
  await wait(500);
  const x = state();
  const c = x.s.connection;
  if (c?.wallet && c.wallet.toLowerCase() !== wallet.toLowerCase() && x.open.length)
    throw bad("ASTER_POSITIONS_OPEN", "Close your open positions before connecting a different wallet");
  if (!c || !["connected", "approving"].includes(c.status)) x.s.connection = connection({ status: "pending", wallet, agentExpiresAt: null, lastError: null });
  return {
    typedData: {
      domain: { name: "AsterSignTransaction", version: "1", chainId: 56, verifyingContract: "0x0000000000000000000000000000000000000000" },
      types: {
        ApproveAgent: [
          { name: "AgentName", type: "string" },
          { name: "AgentAddress", type: "string" },
          { name: "IpWhitelist", type: "string" },
          { name: "Expired", type: "uint256" },
          { name: "CanSpotTrade", type: "bool" },
          { name: "CanPerpTrade", type: "bool" },
          { name: "CanWithdraw", type: "bool" },
          { name: "AsterChain", type: "string" },
          { name: "User", type: "string" },
          { name: "Nonce", type: "uint256" },
        ],
      },
      primaryType: "ApproveAgent",
      message: {
        AgentName: "txpreview",
        AgentAddress: "0x1111111111111111111111111111111111111111",
        IpWhitelist: "203.0.113.7",
        Expired: Date.now() + 365 * 864e5,
        CanSpotTrade: false,
        CanPerpTrade: true,
        CanWithdraw: false,
        AsterChain: "Mainnet",
        User: wallet,
        Nonce: Date.now() * 1000,
      },
    },
  };
}

export async function complete(): Promise<T.AsterStatus> {
  await wait(600);
  const x = state();
  x.s.connection = connection({ status: "approving", wallet: x.s.connection?.wallet ?? WALLET, paused: x.s.connection?.paused ?? false });
  x.approving = 0;
  return copy(x.s);
}

export async function disconnect() {
  await wait(500);
  const x = state();
  if (x.s.connection) x.s.connection = { ...x.s.connection, status: "revoked" };
  return { revokeTypedData: null };
}

export async function setPaused(paused: boolean) {
  await wait(400);
  const x = state();
  if (!x.s.connection) throw bad("ASTER_NOT_CONNECTED", "Connect your Aster account first");
  x.s.connection.paused = paused;
  return { paused };
}

export async function positions(p: { status?: "open" | "closed"; page?: number; limit?: number }): Promise<T.AsterPage<T.AsterPosition>> {
  await wait(300);
  const x = state();
  const page = p.page ?? 1;
  const all = p.status === "open" ? x.open : p.status === "closed" ? x.closed : [...x.open, ...x.closed];
  const limit = p.limit ?? 20;
  return { page, items: copy(all.slice((page - 1) * limit, page * limit)) };
}

export async function activity(page = 1, limit = 20): Promise<T.AsterPage<T.AsterActivityItem>> {
  await wait(300);
  return { page, items: copy(state().activity.slice((page - 1) * limit, page * limit)) };
}

export async function performance(range: T.AsterRange): Promise<T.AsterPerformance> {
  await wait(300);
  if (!state().closed.length) return { range, closed: 0, wins: 0, realizedPnl: "0.00000000", commission: "0.00000000", funding: "0.00000000", net: "0.00000000" };
  const r = {
    "7d": { closed: 3, wins: 2, realizedPnl: "6.51000000", commission: "-0.49000000", funding: "0.01000000", net: "6.03000000" },
    "30d": { closed: 12, wins: 5, realizedPnl: "4.20000000", commission: "-1.10000000", funding: "-0.05000000", net: "3.05000000" },
    all: { closed: 31, wins: 13, realizedPnl: "18.74000000", commission: "-2.96000000", funding: "-0.21000000", net: "15.57000000" },
  }[range];
  return { range, ...r };
}
