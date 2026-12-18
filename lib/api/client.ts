import { api } from "./session";
import type * as T from "./types";

const qs = (p: Record<string, string | number | undefined | null>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v != null && v !== "") s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : "";
};

// Dev-only Aster preview: fake answers from lib/aster-preview.ts instead of the server, so the Aster screens can be seen while the
// server's mode is off. Two locks: `next dev` and NEXT_PUBLIC_ASTER_PREVIEW=1. The condition is written out at the import on purpose:
// the bundler evaluates it there, so a production build never even emits the fake module (a constant held elsewhere isn't enough).
type AsterPreview = typeof import("@/lib/aster-preview");
function aster<R>(real: () => Promise<R>, fake: (p: AsterPreview) => Promise<R>): Promise<R> {
  if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ASTER_PREVIEW === "1") return import("@/lib/aster-preview").then(fake);
  return real();
}

export const API = {
  me: () => api<T.User>("/auth/me"),
  /** The language for the bot's messages to this user: "fa" or "en" only. */
  setLocale: (locale: "en" | "fa") => api<{ locale: "en" | "fa" }>("/auth/me/locale", { method: "PATCH", body: { locale } }),
  health: () => api<T.Health>("/health"),

  trader: () => api<T.Trader>("/trader"),
  /** The same account with `performance` for one range (UTC); the rest of the answer is the same as trader(). */
  traderRange: (range: T.PerformanceRange) => api<T.Trader>(`/trader${qs({ range })}`),
  /** "latest" only returns the current cursor, so old profits aren't replayed. */
  traderEvents: (after: string) => api<T.TraderEventsPage>(`/trader/events${qs({ after })}`),
  /** Send only the keys being changed; unknown keys are rejected. */
  patchPreferences: (body: T.TraderPreferences) => api<{ ok: true }>("/trader/preferences", { method: "PATCH", body }),
  /**
   * The user's pause of new entries (contract 2026-11-12). No body and no Idempotency-Key: repeating one changes nothing, and each
   * answers with the new state, so Home doesn't need rereading for it. 400 AGENT_NOT_READY while the account is being prepared.
   */
  agentControl: () => api<T.AgentControl>("/trader/agent-control"),
  pauseAgent: () => api<T.AgentControl>("/trader/pause", { method: "POST" }),
  resumeAgent: () => api<T.AgentControl>("/trader/resume", { method: "POST" }),
  calculator: (amount: string, range: string) => api<T.Calculator>(`/trader/calculator${qs({ amount, range })}`),
  /** Checks a notification link's start param after sign-in; the param goes URL-encoded, initData is never touched. */
  notificationContext: (startParam: string) => api<T.NotificationContext>(`/notifications/context${qs({ startParam })}`),

  /** One real tap on a "fund XENO" call to action; a retry sends the same eventId. Nothing personal goes in the body. */
  analyticsEvent: (body: { eventId: string; event: "fund_xeno_clicked" }) => api<{ accepted: true }>("/analytics/events", { method: "POST", body }),

  /** A PRO or Statement step (guide 2026-12-18). The server counts each once per user per UTC day, so the eventId isn't used there. */
  pageEvent: (body: { eventId: string; event: T.PageEvent }) => api<{ accepted: true }>("/analytics/events", { method: "POST", body }),

  /** Read once per session on Home: the deposit tutorial for a new account from a campaign link, or null. */
  campaignTutorial: () => api<T.CampaignTutorial>("/analytics/campaign-tutorial"),
  /** Safe to send again: the server counts each once per account and campaign. The campaign isn't sent, the server knows it. */
  campaignTutorialEvent: (event: "shown" | "clicked") => api<{ accepted: boolean }>("/analytics/campaign-tutorial/events", { method: "POST", body: { event } }),

  /**
   * Verified community activity, newest first: settled profits, credited deposits, approved reviews and withdrawals (confirmed
   * or processing). `type` asks for one kind only (none: the mixed feed). `cursor` is the nextCursor of a page read with the
   * same type, passed back as is; polling reads the first page again. limit 1–50.
   */
  communityFeed: (p: { type?: T.FeedType; cursor?: string; limit?: number; signal?: AbortSignal } = {}) =>
    api<T.CommunityFeed>(`/community/feed${qs({ type: p.type, limit: p.limit ?? 30, cursor: p.cursor })}`, { signal: p.signal }),
  leaderboard: (range: T.LeaderboardRange) => api<T.Leaderboard>(`/community/leaderboard${qs({ range })}`),

  depositCurrencies: () =>
    api<{ currencies: (T.DepositCurrency | string)[]; settlementCurrency: string }>("/deposits/currencies"),
  createDeposit: (body: { amount: string; payCurrency: string }, key: string) =>
    api<T.Deposit>("/deposits", { method: "POST", body, key }),
  deposits: (page = 1, limit = 20) => api<T.Deposit[]>(`/deposits${qs({ page, limit })}`),
  deposit: (id: string) => api<T.Deposit>(`/deposits/${encodeURIComponent(id)}`),
  cancelDeposit: (id: string) => api<T.Deposit>(`/deposits/${encodeURIComponent(id)}/cancel`, { method: "POST" }),

  // single_xeno: the list holds only the permanent account; an old agent can still be read by id for its history.
  // Creating an agent or changing its status is gone (400), the account is never started or stopped by the user.
  instances: () => api<T.AgentInstance[]>("/agents/instances"),
  instance: (id: string) => api<T.AgentInstance>(`/agents/instances/${encodeURIComponent(id)}`),
  renameInstance: (id: string, body: { name: string }, key: string) =>
    api<T.AgentInstance>(`/agents/instances/${encodeURIComponent(id)}`, { method: "PATCH", body, key }),

  universe: () => api<{ symbol: string; rank: number; baseAsset: string }[]>("/market/universe"),
  quote: (symbol: string) => api<T.Quote>(`/market/${encodeURIComponent(symbol)}/futures/quote`),
  candles: (symbol: string) => api<T.Candle[]>(`/market/${encodeURIComponent(symbol)}/futures/candles`),

  positions: (p: { status: "open" | "closed"; page?: number; limit?: number; instanceId?: string; range?: T.Range }) =>
    api<T.PositionPage>(`/positions${qs({ status: p.status, page: p.page ?? 1, limit: p.limit ?? 20, instanceId: p.instanceId, range: p.range })}`),
  executions: (id: string, page = 1) =>
    api<T.ExecutionPage>(`/positions/${encodeURIComponent(id)}/executions${qs({ page, limit: 20 })}`),

  statement: (range: T.Range, instanceId?: string) => api<T.Statement>(`/statements${qs({ range, instanceId })}`),
  activity: (p: { page: number; range?: T.Range; instanceId?: string }) =>
    api<T.ActivityPage>(`/activity${qs({ page: p.page, limit: 20, range: p.range, instanceId: p.instanceId })}`),
  referrals: () => api<T.Referrals>("/referrals"),
  /** Every invited friend, newest first; limit 1–100. */
  referralUsers: (page: number, limit = 20) => api<T.PageResult<T.ReferralUser>>(`/referrals/users${qs({ page, limit })}`),
  /** Booked commissions and rewards, newest first. No range: totals are lifetime. */
  referralEarnings: (page: number, type: T.ReferralEarningType = "all", limit = 20) =>
    api<T.PageResult<T.ReferralEarning>>(`/referrals/earnings${qs({ page, limit, type })}`),
  proCommissions: (page: number, limit = 20) => api<T.PageResult<T.ProCommission>>(`/referrals/pro/commissions${qs({ page, limit })}`),
  /** Moves the whole released PRO commission to the main balance; the same key always gets the first answer. */
  transferProCommission: (key: string) => api<{ transferred: T.Dec; available: T.Dec }>("/referrals/pro/transfer", { method: "POST", body: {}, key }),
  platformPolicy: () => api<T.PlatformPolicy>("/platform/policy"),

  /** When to invite feedback (also in GET /trader engagement.feedbackCta). */
  feedbackEligibility: () => api<T.FeedbackEligibility>("/feedback/eligibility"),
  /** One key per submission, kept for retries of the same body, so a double tap or a timeout never makes two. */
  submitFeedback: (body: { rating: number; text: string; publicationConsent: boolean }, key: string) =>
    api<T.FeedbackItem>("/feedback", { method: "POST", body, key }),
  /** The user's own reviews, 20 a page, newest first. */
  myFeedback: (cursor?: string) => api<T.FeedbackPage>(`/feedback/mine${qs({ cursor })}`),

  withdrawalPolicy: () => api<T.WithdrawalPolicy>("/withdrawals/policy"),
  withdrawals: (page = 1, limit = 20) => api<T.Withdrawal[]>(`/withdrawals${qs({ page, limit })}`),
  withdrawal: (id: string) => api<T.Withdrawal>(`/withdrawals/${encodeURIComponent(id)}`),
  createWithdrawal: (body: { amount: string; address: string; network: "bsc" }, key: string) =>
    api<T.Withdrawal>("/withdrawals", { method: "POST", body, key }),
  resendOtp: (id: string) => api<T.Withdrawal>(`/withdrawals/${encodeURIComponent(id)}/resend`, { method: "POST" }),
  confirmOtp: (id: string, code: string) =>
    api<T.Withdrawal>(`/withdrawals/${encodeURIComponent(id)}/confirm`, { method: "POST", body: { code } }),

  // Aster mode (guide 2026-11-19). Every route is 404 while the mode is off; decide on the error's `code`, never its message.
  asterStatus: (signal?: AbortSignal) => aster(() => api<T.AsterStatus>("/aster/status", { signal }), (p) => p.status()),
  /** Prices and the list are set by the admin: never fixed in the app. */
  asterPlans: () => aster(() => api<T.AsterPlans>("/aster/plans"), (p) => p.plans()),
  /** A fresh key per tap; a retry of an uncertain answer sends the same key, so a plan is never bought twice. */
  /** expectedPrice: the price on screen; if an offer ended in between, the server charges nothing and answers ASTER_PRICE_CHANGED. */
  asterSubscribe: (planId: string, key: string, expectedPrice?: string) =>
    // trialProfitLock: the trial profit this purchase locked, the final amount (guide 2026-12-14)
    aster<{ subscription: T.AsterSubscription; trialProfitLock?: T.ProfitLock | null }>(
      () => api("/aster/subscriptions", { method: "POST", body: expectedPrice ? { planId, expectedPrice } : { planId }, key }),
      (p) => p.subscribe(planId),
    ),
  /** The address the user signs in to Aster with; the signature itself creates the Aster account. Valid for 10 minutes. */
  asterPrepare: (wallet: string) =>
    aster(() => api<{ typedData: T.AsterTypedData }>("/aster/connect/prepare", { method: "POST", body: { wallet } }), (p) => p.prepare(wallet)),
  /** Answers with the status, normally `approving`; Aster turning it down is status `error` with its text, not an HTTP error. */
  asterComplete: (signature: string) => aster(() => api<T.AsterStatus>("/aster/connect/complete", { method: "POST", body: { signature } }), (p) => p.complete()),
  /** Stops at once and forgets the key. revokeTypedData is display only: there's no endpoint to send it to. */
  asterDisconnect: () => aster(() => api<{ revokeTypedData: T.AsterTypedData | null }>("/aster/disconnect", { method: "POST" }), (p) => p.disconnect()),
  /** Both safe to repeat; only new entries stop, open positions are still managed. */
  asterPause: () => aster(() => api<{ paused: boolean }>("/aster/pause", { method: "POST" }), (p) => p.setPaused(true)),
  asterResume: () => aster(() => api<{ paused: boolean }>("/aster/resume", { method: "POST" }), (p) => p.setPaused(false)),
  /** Newest first; limit up to 100, page from 1. `open` includes positions still opening or closing. */
  asterPositions: (q: { status?: "open" | "closed"; page?: number; limit?: number }) =>
    aster(() => api<T.AsterPage<T.AsterPosition>>(`/aster/positions${qs({ status: q.status, page: q.page ?? 1, limit: q.limit ?? 20 })}`), (p) => p.positions(q)),
  asterActivity: (page = 1, limit = 20) => aster(() => api<T.AsterPage<T.AsterActivityItem>>(`/aster/activity${qs({ page, limit })}`), (p) => p.activity(page, limit)),
  asterPerformance: (range: T.AsterRange) => aster(() => api<T.AsterPerformance>(`/aster/performance${qs({ range })}`), (p) => p.performance(range)),
  /** TradeXai PRO risk tiers; the choice applies to new entries only and works before the wallet is connected. */
  asterRiskTiers: () => api<T.RiskTiers>("/aster/risk-tiers"),
  asterSetRiskTier: (tier: T.RiskTierName) => api<{ riskTier: T.RiskTierName }>("/aster/risk-tier", { method: "PUT", body: { tier } }),
};
