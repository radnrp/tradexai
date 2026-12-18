// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  approvingSlow,
  asterActivity,
  asterAvailability,
  asterCoin,
  asterError,
  asterNet,
  asterPollMs,
  asterSetup,
  asterSteps,
  asterState,
  asterView,
  asterWarnings,
  asterWinRate,
  chainNumber,
  singleEncodedWcLink,
  daysLeft,
  hasMore,
  isAsterStartParam,
  isEvmAddress,
  needsDeposit,
  normalizeSignature,
  planProfitLock,
  planShortfall,
  planViews,
  shortPrice,
  signChainHex,
  typedDataPayload,
} from "./aster.ts";
import { setLang } from "./i18n/index.ts";
import type { AsterStatus, AsterTypedData } from "./api/types";

const err = (status: number, details: unknown) => ({ status, details });
const CONNECTED: AsterStatus = {
  enabled: true,
  subscription: { active: true, expiresAt: "2027-02-19T10:00:00.000Z" },
  connection: { status: "connected", wallet: "0x" + "a".repeat(40), agentExpiresAt: "2027-11-19T10:00:00.000Z", feeRate: "0", paused: false, lastError: null },
  account: { equity: "512.30000000", available: "480.10000000", syncedAt: "2026-11-19T10:00:00.000Z" },
  warnings: [],
};
const conn = (status: string, more: Partial<NonNullable<AsterStatus["connection"]>> = {}) => ({ ...CONNECTED.connection!, status, ...more });

// the shape POST /aster/connect/prepare sends with the fee at 0 (src/aster/signing.ts approveAgentTypedData, keys in Aster's order)
const TYPED: AsterTypedData = {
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
    AgentName: "tx1a2b3c4d",
    AgentAddress: "0x1111111111111111111111111111111111111111",
    IpWhitelist: "203.0.113.7",
    Expired: 1795069200000,
    CanSpotTrade: false,
    CanPerpTrade: true,
    CanWithdraw: false,
    AsterChain: "Mainnet",
    User: "0x2222222222222222222222222222222222222222",
    Nonce: 1795069200000123,
  },
};

test("the mode is on only with an answer, off only on 404", () => {
  assert.equal(asterAvailability({ data: CONNECTED }), "on");
  assert.equal(asterAvailability({ error: err(404, { message: "Not Found" }) }), "off");
  assert.equal(asterAvailability({ error: err(401, null) }), "unknown");
  assert.equal(asterAvailability({ error: err(0, null) }), "unknown");
  assert.equal(asterAvailability({}), "unknown");
});

test("each connection status has its screen", () => {
  assert.deepEqual(asterView({ ...CONNECTED, connection: null }), { stage: "intro", kind: "new", lastError: null });
  assert.deepEqual(asterView({ ...CONNECTED, connection: conn("pending") }), { stage: "intro", kind: "pending", lastError: null });
  assert.deepEqual(asterView({ ...CONNECTED, connection: conn("approving") }), { stage: "approving" });
  assert.deepEqual(asterView(CONNECTED), { stage: "dashboard", lost: false, lastError: null });
  assert.deepEqual(asterView({ ...CONNECTED, connection: conn("revoked") }), { stage: "intro", kind: "revoked", lastError: null });
  // broke after it worked: the dashboard with its numbers; turned down at the start: back to the intro with Aster's text
  assert.deepEqual(asterView({ ...CONNECTED, connection: conn("error", { lastError: "Agent expired" }) }), { stage: "dashboard", lost: true, lastError: "Agent expired" });
  assert.deepEqual(asterView({ ...CONNECTED, account: null, connection: conn("error", { lastError: "Invalid signature" }) }), {
    stage: "intro",
    kind: "failed",
    lastError: "Invalid signature",
  });
});

test("approving polls every 3 s, then every 15 s after a minute; otherwise every 30 s", () => {
  assert.equal(asterPollMs("approving", 1_000, 30_000), 3_000);
  assert.equal(asterPollMs("approving", 1_000, 61_000), 15_000);
  assert.equal(asterPollMs("approving", null, 61_000), 3_000);
  assert.equal(asterPollMs("connected", 1_000, 61_000), 30_000);
  assert.equal(asterPollMs(undefined, null, 0), 30_000);
  assert.equal(approvingSlow(0, 59_999), false);
  assert.equal(approvingSlow(0, 60_000), true);
});

test("warnings keep the server's order and drop unknown codes", () => {
  const w = asterWarnings(["subscription_expiring", "something_new", "low_balance"]);
  assert.deepEqual(
    w.map((x) => [x.code, x.action]),
    [
      ["subscription_expiring", "renew"],
      ["low_balance", "fund"],
    ],
  );
  assert.match(w[1].text, /under 50 USDT/);
});

test("setup steps: connect, fund (the server's warning decides), subscribe", () => {
  assert.deepEqual(asterSetup(CONNECTED), { connect: true, fund: true, subscribe: true, done: true });
  assert.deepEqual(asterSetup({ ...CONNECTED, warnings: ["low_balance"], subscription: null }), { connect: true, fund: false, subscribe: false, done: false });
  // not read yet isn't funded
  assert.equal(asterSetup({ ...CONNECTED, account: null }).fund, false);
  assert.deepEqual(asterSetup({ ...CONNECTED, connection: null }), { connect: false, fund: false, subscribe: true, done: false });
});

test("the status pill follows connection, subscription, pause and the account", () => {
  assert.deepEqual(asterState(CONNECTED), { label: "Trading", tone: "ok" });
  assert.equal(asterState({ ...CONNECTED, connection: conn("connected", { paused: true }) }).label, "Paused by you");
  assert.equal(asterState({ ...CONNECTED, subscription: null }).label, "No plan");
  assert.equal(asterState({ ...CONNECTED, warnings: ["hedge_mode"] }).tone, "pending");
  assert.equal(asterState({ ...CONNECTED, connection: conn("error") }).tone, "bad");
  assert.equal(asterState({ ...CONNECTED, connection: null }).label, "Not connected");
});

test("errors are read from their code, never from the message", () => {
  assert.equal(asterError(err(400, { code: "ASTER_SIGNATURE_MISMATCH", message: "anything" }), "complete")?.action, "restart");
  assert.equal(asterError(err(400, { code: "ASTER_PREPARE_EXPIRED" }), "complete")?.action, "reprepare");
  // the offer ended between the price on screen and Pay: nothing charged, plans read again
  assert.equal(asterError(err(409, { code: "ASTER_PRICE_CHANGED", details: { price: "200.00000000" } }), "subscribe")?.action, "reload_plans");
  assert.equal(asterError(err(400, { code: "ASTER_NOT_PREPARED" }), "complete")?.action, "restart");
  assert.equal(asterError(err(503, { code: "ASTER_NOT_CONFIGURED" }), "prepare")?.code, "ASTER_NOT_CONFIGURED");
  assert.equal(asterError(err(400, { code: "ASTER_PLAN_UNAVAILABLE" }), "subscribe")?.action, "reload_plans");
  const poor = asterError(err(400, { code: "ASTER_INSUFFICIENT_BALANCE", details: { spendable: "37.50000000", price: "100.00000000" } }), "subscribe");
  assert.equal(poor?.action, "deposit");
  assert.equal(poor?.detail, "Your usable balance is 37.50 USDT. This plan needs 100 USDT.");
  assert.equal(poor?.spendable, "37.50000000");
  assert.equal(asterError(err(409, { message: "Idempotency key reused" }), "subscribe")?.code, "CONFLICT");
  // a validation error has an array message and no code
  assert.equal(asterError(err(400, { message: ["signature must be longer than or equal to 132 characters"] }), "complete")?.code, "VALIDATION");
  assert.equal(asterError(err(400, { message: ["wallet must be 42 characters"] }), "prepare")?.title, "This wallet address isn't valid.");
  // not Aster's own: the general text
  assert.equal(asterError(err(0, null), "prepare"), null);
  assert.equal(asterError(err(500, { message: "boom" }), "subscribe"), null);
  assert.equal(asterError(new Error("x"), "subscribe"), null);
});

test("plans: shortest first, price a month, best value only when one plan is clearly cheapest a month", () => {
  const v = planViews([
    { id: "aster-12m", months: 12, price: "200.00000000" },
    { id: "aster-3m", months: 3, price: "100.00000000" },
    { id: "aster-6m", months: 6, price: "150.00000000" },
  ]);
  assert.deepEqual(
    v.map((x) => [x.plan.id, x.monthly, x.best]),
    [
      ["aster-3m", "33.33", false],
      ["aster-6m", "25.00", false],
      ["aster-12m", "16.67", true],
    ],
  );
  // a cheaper long plan isn't assumed: the best is whatever the prices say
  assert.equal(planViews([{ id: "a", months: 1, price: "10" }, { id: "b", months: 12, price: "240" }]).find((x) => x.best)?.plan.id, "a");
  assert.equal(planViews([{ id: "a", months: 1, price: "10" }]).some((x) => x.best), false);
  assert.equal(planViews([{ id: "a", months: 1, price: "10" }, { id: "b", months: 2, price: "20" }]).some((x) => x.best), false);
  assert.equal(shortPrice("100.00000000"), "100");
  assert.equal(shortPrice("149.50000000"), "149.5");
});

test("positions: coin, net of commission and funding in decimals", () => {
  assert.equal(asterCoin("NEARUSDT"), "NEAR");
  assert.equal(asterCoin("1000PEPEUSDT"), "1000PEPE");
  assert.equal(asterCoin(null), "—");
  assert.equal(asterNet({ realizedPnl: "4.20000000", commission: "-1.10000000", funding: "-0.05000000" }), "3.05000000");
  assert.equal(asterNet({ realizedPnl: "0.1", commission: "0.2", funding: null }), "0.30000000");
  assert.equal(asterNet({ realizedPnl: null, commission: "-1", funding: "0" }), null);
});

test("activity: orders and skipped signals, unknown codes get the general line", () => {
  assert.deepEqual(asterActivity({ type: "order", code: "entry", status: "FILLED", symbol: "NEARUSDT", at: null }), { title: "Entry order", detail: "Filled", skipped: false });
  assert.equal(asterActivity({ type: "skipped", code: "insufficient_balance", status: null, symbol: "UNIUSDT", at: null }).detail, "Balance was under 50 USDT");
  assert.equal(asterActivity({ type: "skipped", code: "leverage_rejected", status: null, symbol: null, at: null }).detail, "The exchange rejected the order");
  assert.equal(asterActivity({ type: "skipped", code: "new_risk_rule", status: null, symbol: null, at: null }).detail, "Risk conditions didn't allow it");
});

test("win rate and paging", () => {
  assert.equal(asterWinRate(5, 12), "42%");
  assert.equal(asterWinRate(0, 0), null);
  assert.equal(hasMore([1, 2], 2), true);
  assert.equal(hasMore([1], 2), false);
});

test("the signing payload is the server's typed data plus EIP712Domain, nothing else", () => {
  const before = JSON.stringify(TYPED);
  const p = JSON.parse(typedDataPayload(TYPED));
  assert.equal(JSON.stringify(TYPED), before, "the input is never changed");
  assert.deepEqual(p.types.EIP712Domain, [
    { name: "name", type: "string" },
    { name: "version", type: "string" },
    { name: "chainId", type: "uint256" },
    { name: "verifyingContract", type: "address" },
  ]);
  assert.deepEqual(p.types.ApproveAgent, TYPED.types.ApproveAgent);
  assert.deepEqual(Object.keys(p.message), Object.keys(TYPED.message));
  assert.deepEqual(p.message, TYPED.message);
  assert.equal(p.message.Nonce, 1795069200000123);
  assert.deepEqual(p.domain, TYPED.domain);
  assert.equal(p.primaryType, "ApproveAgent");
  // a domain without verifyingContract gets a domain type without it
  const short = JSON.parse(typedDataPayload({ ...TYPED, domain: { name: "A", version: "1", chainId: 56 } as AsterTypedData["domain"] }));
  assert.deepEqual(short.types.EIP712Domain.map((f: { name: string }) => f.name), ["name", "version", "chainId"]);
  assert.equal(signChainHex(TYPED), "0x38");
});

test("signatures: 65 bytes only, v 0/1 sent as 27/28", () => {
  const r = "ab".repeat(64);
  assert.equal(normalizeSignature(`0x${r}1b`), `0x${r}1b`);
  assert.equal(normalizeSignature(`0x${r}00`), `0x${r}1b`);
  assert.equal(normalizeSignature(`0x${r}01`), `0x${r}1c`);
  assert.equal(normalizeSignature(`0x${r}1b${"00".repeat(32)}`), null);
  assert.equal(normalizeSignature("0x1234"), null);
  assert.equal(normalizeSignature(undefined), null);
  assert.equal(isEvmAddress("0x" + "A".repeat(40)), true);
  assert.equal(isEvmAddress("0x123"), false);
});

test("a chain id in every form wallets answer with", () => {
  // browser wallets: hex text; WalletConnect's provider: a plain number (the cause of a "couldn't switch" loop)
  assert.equal(chainNumber("0x38"), 56);
  assert.equal(chainNumber(56), 56);
  assert.equal(chainNumber("56"), 56);
  assert.equal(chainNumber("eip155:56"), 56);
  assert.equal(chainNumber("0X38"), 56);
  assert.ok(Number.isNaN(chainNumber(undefined)));
  assert.ok(Number.isNaN(chainNumber("bsc")));
  assert.ok(Number.isNaN(chainNumber(56.5)));
});

test("a new Aster account waits for its first deposit while approving", () => {
  const approving = { ...CONNECTED, account: null, connection: conn("approving"), warnings: ["deposit_required"] };
  assert.equal(needsDeposit(approving), true);
  assert.equal(asterState(approving).label, "Waiting for your deposit");
  assert.equal(needsDeposit({ ...approving, warnings: [] }), false);
  assert.equal(asterState({ ...approving, warnings: [] }).label, "Verifying connection");
  // only while approving, and never shown among the dashboard's warnings
  assert.equal(needsDeposit({ ...CONNECTED, warnings: ["deposit_required"] }), false);
  assert.deepEqual(asterWarnings(["deposit_required"]), []);
});

test("steps: plan first, then connect, then fund; exactly one current step", () => {
  const states = (s: AsterStatus) => asterSteps(s).steps.map((x) => x.state);
  const keys = (s: AsterStatus) => asterSteps(s).steps.map((x) => x.key);
  const fresh = { ...CONNECTED, subscription: null, connection: null, account: null };
  assert.deepEqual(keys(fresh), ["plan", "connect", "fund"]);
  // nothing bought: the plan is the step, the rest wait their turn
  assert.deepEqual(states(fresh), ["current", "upcoming", "upcoming"]);
  assert.equal(asterSteps(fresh).steps[0].action?.href, "/pro#plans");
  assert.equal(asterSteps(fresh).steps[1].action, undefined);
  // connected before buying (an older user): still the plan first
  assert.deepEqual(states({ ...CONNECTED, subscription: null, warnings: ["low_balance"] }), ["current", "done", "upcoming"]);
  // bought: connect
  const bought = { ...CONNECTED, connection: null, account: null };
  assert.deepEqual(states(bought), ["done", "current", "upcoming"]);
  assert.equal(asterSteps(bought).steps[1].action?.href, "/aster/connect");
  // signed, Aster waits for the first deposit: connect waits, funding is the step to do
  const waiting = { ...bought, connection: conn("approving"), warnings: ["deposit_required"] };
  assert.deepEqual(states(waiting), ["done", "waiting", "current"]);
  assert.equal(asterSteps(waiting).steps[2].action?.href, "/aster/fund");
  // Aster still confirming, nothing to tap
  assert.deepEqual(states({ ...bought, connection: conn("approving") }), ["done", "waiting", "upcoming"]);
  // connected under 50: fund
  assert.deepEqual(states({ ...CONNECTED, warnings: ["low_balance"] }), ["done", "done", "current"]);
  assert.equal(asterSteps(CONNECTED).done, 3);
  // a broken connection asks to connect again
  assert.equal(asterSteps({ ...CONNECTED, connection: conn("error", { lastError: "x" }) }).steps[1].action?.label, "Connect again");
  for (const s of [fresh, bought, waiting, CONNECTED]) assert.ok(asterSteps(s).steps.filter((x) => x.state === "current").length <= 1);
});

test("plan savings are against the shortest plan's price a month", () => {
  const v = planViews([
    { id: "aster-3m", months: 3, price: "100.00000000" },
    { id: "aster-6m", months: 6, price: "150.00000000" },
    { id: "aster-12m", months: 12, price: "200.00000000" },
  ]);
  assert.deepEqual(
    v.map((x) => x.saving),
    [null, 25, 50],
  );
  // a dearer longer plan shows no saving
  assert.equal(planViews([{ id: "a", months: 1, price: "10" }, { id: "b", months: 2, price: "30" }])[1].saving, null);
});

test("start param and days left", () => {
  assert.equal(isAsterStartParam("aster"), true);
  assert.equal(isAsterStartParam("cmp_aster"), false);
  assert.equal(isAsterStartParam(undefined), false);
  assert.equal(daysLeft("2026-11-22T10:00:00.000Z", Date.parse("2026-11-19T10:00:00.000Z")), 3);
  assert.equal(daysLeft("2026-11-18T10:00:00.000Z", Date.parse("2026-11-19T10:00:00.000Z")), 0);
});

test("Persian text comes from the table", () => {
  setLang("fa");
  try {
    assert.notEqual(asterState(CONNECTED).label, "Trading");
    assert.notEqual(asterWarnings(["hedge_mode"])[0].text, asterWarnings(["hedge_mode"])[0].code);
    // the general line for a skip code this build doesn't know
    assert.equal(asterActivity({ type: "skipped", code: "new_risk_rule", status: null, symbol: null, at: null }).detail, "شرایط ریسک اجازه نداد");
  } finally {
    setLang("en");
  }
});

test("the lock shown before buying is the plan's own, and nothing for a zero or missing amount", () => {
  const lock = { amount: "250.00000000", until: "2027-06-14T09:12:00.000Z" };
  assert.deepEqual(planProfitLock({ trialProfitLock: lock }), lock);
  assert.equal(planProfitLock({ trialProfitLock: { ...lock, amount: "0.00000000" } }), null);
  assert.equal(planProfitLock({ trialProfitLock: null }), null);
  assert.equal(planProfitLock({}), null);
  assert.equal(planProfitLock(null), null);
});

test("locked trial profit is in the balance but can't pay for a plan", () => {
  const held = { enabled: true, withdrawalConditionMet: false, lockedProfit: "250.00000000" };
  // 300 in the account, 250 of it locked: 50 to spend on a 90 plan
  assert.deepEqual(planShortfall("90.00000000", "300.00000000", held), { amount: "40.00", usable: "50.00000000", locked: true });
  assert.equal(planShortfall("50.00000000", "300.00000000", held), null);
  // short with or without the lock: no need to explain it
  assert.equal(planShortfall("400.00000000", "300.00000000", held)?.locked, false);
  // free profit, the rule off, or an older answer: the whole balance counts
  assert.equal(planShortfall("90.00000000", "300.00000000", { ...held, withdrawalConditionMet: true }), null);
  assert.equal(planShortfall("90.00000000", "300.00000000", { ...held, enabled: false }), null);
  assert.equal(planShortfall("90.00000000", "300.00000000", null), null);
  // more locked than there is (open trades lost since): nothing to spend, never a negative
  assert.equal(planShortfall("90.00000000", "200.00000000", held)?.amount, "90.00");
  // balance not known yet: the server decides
  assert.equal(planShortfall("90.00000000", null, held), null);
});

test("singleEncodedWcLink undoes the wallet picker's second encoding (Telegram on Android)", () => {
  const uri = "wc:722b@2?expiryTimestamp=1797537634&relay-protocol=irn&symKey=d433";
  const once = encodeURIComponent(uri);
  const twice = encodeURIComponent(once);
  // what MetaMask was handed: it decoded once and saw wc%3A… ("Invalid deeplink")
  assert.equal(singleEncodedWcLink(`metamask://wc?uri=${twice}`), `metamask://wc?uri=${once}`);
  assert.equal(singleEncodedWcLink(`trust://wc?uri=${twice}`), `trust://wc?uri=${once}`);
  assert.equal(singleEncodedWcLink(`https://link.trustwallet.com/wc?uri=${twice}`), `https://link.trustwallet.com/wc?uri=${once}`);
  // a link encoded once, or not a wallet link at all, is left alone
  assert.equal(singleEncodedWcLink(`metamask://wc?uri=${once}`), `metamask://wc?uri=${once}`);
  assert.equal(singleEncodedWcLink("https://t.me/tradexai"), "https://t.me/tradexai");
  assert.equal(singleEncodedWcLink(`okx://wc?uri=${twice}&x=1`), `okx://wc?uri=${once}&x=1`);
});
