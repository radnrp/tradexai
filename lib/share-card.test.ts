// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Performance, Position } from "./api/types";
import { performanceShareCard, positionShareCard, shareModes, tradeRoi } from "./share-card.ts";

const base = {
  id: "p1",
  symbol: "BTCUSDT",
  side: "long",
  leverage: 10,
  entry_price: "64000.00000000",
  entry_notional: "1000.00000000",
  margin_amount: "100.00000000",
  markPrice: "65000.00000000",
  exit_price: null,
  opened_at: "2026-11-01T10:00:00.000Z",
  closed_at: null,
  net_pnl: null,
  funding_state: null,
  unrealizedNetEstimate: null,
} as unknown as Position;

const now = new Date("2026-11-01T12:30:00.000Z");

test("trade ROI is net over the trade's own margin, and needs a positive one", () => {
  assert.equal(tradeRoi("5.00000000", base), "5.00000000");
  assert.equal(tradeRoi("-2.5", { margin_amount: null, entry_notional: "50" }), "-5.00000000");
  assert.equal(tradeRoi("5", { margin_amount: "0", entry_notional: "0" }), null);
  assert.equal(tradeRoi(null, base), null);
});

test("an open trade reads as unrealized, with its opening date and the caveat", () => {
  const c = positionShareCard({ ...base, status: "open", unrealizedNetEstimate: "12.34000000" }, now)!;
  assert.equal(c.kind, "open");
  assert.equal(c.amountLabel, "Unrealized profit");
  assert.equal(c.amount, "+12.34");
  assert.equal(c.roi, "+12.34%");
  assert.equal(c.tone, "up");
  assert.deepEqual(c.side, { text: "Long 10×", tone: "up" });
  assert.deepEqual(c.dates.map((d) => d.label), ["Opened"]);
  assert.ok(c.note?.startsWith("Unrealized:"));
  assert.equal(c.details[2].value, "2h 30m");
});

test("an open trade without a price can't be shared yet", () => {
  assert.equal(positionShareCard({ ...base, status: "open", unrealizedNetEstimate: null }, now), null);
});

test("a closed loss says loss, with both dates and no caveat", () => {
  const c = positionShareCard(
    { ...base, status: "closed", side: "short", net_pnl: "-3.00000000", exit_price: "64500", closed_at: "2026-11-01T11:00:00.000Z" },
    now,
  )!;
  assert.equal(c.kind, "closed");
  assert.equal(c.amountLabel, "Realized loss");
  assert.equal(c.amount, "−3.00");
  assert.equal(c.roi, "−3.00%");
  assert.equal(c.tone, "down");
  assert.deepEqual(c.side, { text: "Short 10×", tone: "down" });
  assert.deepEqual(c.dates.map((d) => d.label), ["Opened", "Closed"]);
  assert.equal(c.note, null);
});

const perf = {
  range: "7d",
  from: "2026-10-25T00:00:00.000Z",
  to: "2026-11-01T00:00:00.000Z",
  netPnl: "7.00000000",
  roiPercent: "1.40000000",
  status: "available",
  closedTrades: 9,
} as unknown as Performance;

test("the account card is the settled result over its range", () => {
  const c = performanceShareCard(perf, "7d", now)!;
  assert.equal(c.status, "Last 7 days");
  assert.equal(c.amount, "+7.00");
  assert.equal(c.roi, "+1.40%");
  assert.deepEqual(c.details, [{ label: "Closed trades", value: "9" }]);
  assert.deepEqual(c.dates, [{ label: "Period", value: "25 Oct 2026 – 1 Nov 2026" }]);
});

test("pending funding holds the account card back; no capital means no percent", () => {
  assert.equal(performanceShareCard({ ...perf, status: "funding_pending" }, "7d", now), null);
  const c = performanceShareCard({ ...perf, status: "nonpositive_capital", roiPercent: null }, "30d", now)!;
  assert.equal(c.roi, null);
  assert.deepEqual(shareModes(c), ["amount"]);
});

test("every mode is offered when both figures exist", () => {
  assert.deepEqual(shareModes(performanceShareCard(perf, "7d", now)!), ["both", "percent", "amount"]);
});
