// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { feeExempt, feeText, onProfitShare } from "./agent-info.ts";
import { bpsPct, closeReasonCode, exitView, isTrailing, profitShareDue, profitShareView, strategyName, v2EngineState } from "./strategy.ts";
import type { ExitPolicy, ProfitShare } from "./api/types";

const V2 = { key: "xeno-squeeze-1h-v1", interval: "1h", exitMode: "trailing", maxOpenPositions: 6, riskPerTradeBps: 33, maxHoldingHours: 72, trailAtrMultiple: 3, fixedTakeProfit: false, nextScanAt: "2026-11-11T09:00:00.000Z" };
const TRIAL = { key: "xeno-breakout-v1", interval: "1m", exitMode: "fixed_target", maxOpenPositions: 3, riskPerTradeBps: 50, maxHoldingHours: null, trailAtrMultiple: null, fixedTakeProfit: true, nextScanAt: null };
const SHARE: ProfitShare = {
  active: true,
  rateBps: 2500,
  basis: "realized_net_above_high_water_mark",
  settlement: "monthly_utc_and_before_withdrawal",
  accruedShare: "12.50000000",
  profitAboveMark: "50.00000000",
  lossToRecover: "0.00000000",
  outstandingDebt: "0.00000000",
  nextSettlementAt: "2026-12-01T00:00:00.000Z",
  activatedAt: "2026-11-11T07:45:32.454Z",
};
const ZERO: ProfitShare = { ...SHARE, accruedShare: "0.00000000", profitAboveMark: "0.00000000" };

test("the strategy comes from tradePolicy.strategy", () => {
  assert.equal(strategyName("xeno-squeeze-1h-v1"), "XENO v2");
  assert.equal(strategyName("xeno-breakout-v1"), "XENO");
  assert.equal(strategyName("something-new"), null);
  assert.equal(strategyName(null), null);
  assert.equal(isTrailing({ tradePolicy: { strategy: V2 } }), true);
  assert.equal(isTrailing({ tradePolicy: { strategy: TRIAL } }), false);
  // an older response without the field
  assert.equal(isTrailing({ tradePolicy: {} }), false);
  assert.equal(isTrailing({ tradePolicy: null }), false);
  assert.equal(bpsPct(33), "0.33%");
  assert.equal(bpsPct(2500), "25%");
});

test("the profit share shows for a real account only", () => {
  const real = { profitShare: SHARE, trial: { realFundingReady: true } as never, feePolicy: undefined };
  const v = profitShareView(real)!;
  assert.equal(v.rate, "25%");
  assert.equal(v.accrued, "12.50000000");
  assert.equal(v.lossToRecover, null);
  assert.equal(v.debt, null);
  assert.equal(v.due, "12.50000000");
  // the trial: all zero and never shown, even though active is global
  assert.equal(profitShareView({ profitShare: ZERO, trial: { realFundingReady: false } as never, feePolicy: undefined }), null);
  assert.equal(profitShareView({ profitShare: { ...SHARE, active: false }, trial: { realFundingReady: true } as never }), null);
  assert.equal(profitShareView({ profitShare: undefined, trial: { realFundingReady: true } as never }), null);
  // the fee policy already on profit share counts as a real account too
  assert.ok(profitShareView({ profitShare: SHARE, trial: null, feePolicy: { version: 2, basis: "executed_notional", rateBps: 0, trialExempt: true, profitShare: true } }));
  // a loss being earned back and a debt are shown only when there is one
  const loss = profitShareView({ ...real, profitShare: { ...ZERO, lossToRecover: "20.00000000", outstandingDebt: "3.10000000" } })!;
  assert.equal(loss.lossToRecover, "20.00000000");
  assert.equal(loss.debt, "3.10000000");
  assert.equal(loss.due, "3.10000000");
});

test("a withdrawal settles accrued + debt first", () => {
  assert.equal(profitShareDue(SHARE), "12.50000000");
  assert.equal(profitShareDue({ accruedShare: "1.25", outstandingDebt: "0.75" }), "2.00000000");
  assert.equal(profitShareDue(ZERO), null);
  assert.equal(profitShareDue(null), null);
});

test("fee text: profit share is not a trial exemption", () => {
  const funded = { feeBpsPerSide: 0, feeBasis: "executed_notional", feePolicy: { version: 2, basis: "executed_notional", rateBps: 0, trialExempt: true, profitShare: true as const }, profitShare: SHARE };
  assert.equal(onProfitShare(funded), true);
  assert.equal(feeExempt(funded), false);
  assert.equal(feeText(funded), "No trade fee; 25% of monthly profit");
  const trial = { feeBpsPerSide: 0, feeBasis: "executed_notional", feePolicy: { version: 2, basis: "executed_notional", rateBps: 0, trialExempt: true } };
  assert.equal(feeExempt(trial), true);
  assert.equal(feeText(trial), "None on Trial trades");
});

test("engine states worth a line for XENO v2", () => {
  const e = (blockedReason: string | null) => ({ engine: { origin: "demo", entriesEnabled: true, blockedReason, lastTickAt: null } });
  assert.equal(v2EngineState(e("Entry blocked: strategy_halted")), "halted");
  assert.equal(v2EngineState(e("market_scan_complete")), "scanned");
  // routine steps say nothing
  for (const r of ["position_limit", "protection_complete", "position_open", "Entry blocked: daily_loss", null]) assert.equal(v2EngineState(e(r)), null);
});

const trailing = (over: Partial<ExitPolicy> = {}): ExitPolicy => ({ mode: "trailing", currentStop: "98123.40000000", takeProfitApplies: false, maxHoldUntil: "2026-11-14T08:00:12.000Z", stopUpdates: 3, lastStopUpdateAt: "2026-11-11T11:00:04.120Z", ...over });

test("a trailing trade hides its take profit and shows its stop", () => {
  const long = exitView({ side: "long", entry_price: "97000", stop_loss: "98123.4", exitPolicy: trailing() });
  assert.deepEqual(long, { trailing: true, showTakeProfit: false, stop: "98123.40000000", moved: 3, lastMovedAt: "2026-11-11T11:00:04.120Z", profitLocked: true, maxHoldUntil: "2026-11-14T08:00:12.000Z" });
  // long: locked only above the entry
  assert.equal(exitView({ side: "long", entry_price: "99000", stop_loss: null, exitPolicy: trailing() }).profitLocked, false);
  assert.equal(exitView({ side: "long", entry_price: "98123.4", stop_loss: null, exitPolicy: trailing() }).profitLocked, false);
  // short: locked only below the entry
  assert.equal(exitView({ side: "short", entry_price: "99000", stop_loss: null, exitPolicy: trailing() }).profitLocked, true);
  assert.equal(exitView({ side: "short", entry_price: "97000", stop_loss: null, exitPolicy: trailing() }).profitLocked, false);
});

test("fixed-target and older trades keep TP/SL", () => {
  const fixed = exitView({ side: "long", entry_price: "100", stop_loss: "99", exitPolicy: { mode: "fixed_target", currentStop: "99", takeProfitApplies: true, maxHoldUntil: null, stopUpdates: 0, lastStopUpdateAt: null } });
  assert.equal(fixed.trailing, false);
  assert.equal(fixed.showTakeProfit, true);
  assert.equal(fixed.profitLocked, false);
  assert.equal(fixed.maxHoldUntil, null);
  // before 2026-11-11 there's no exitPolicy at all
  const old = exitView({ side: "short", entry_price: "100", stop_loss: "101", exitPolicy: undefined });
  assert.deepEqual([old.trailing, old.showTakeProfit, old.stop], [false, true, "101"]);
});

test("a closed trade is labelled by closeReasonDisplay", () => {
  assert.equal(closeReasonCode({ close_reason: "stop_loss", closeReasonDisplay: "trailing_stop_profit" }), "trailing_stop_profit");
  assert.equal(closeReasonCode({ close_reason: "time_exit", closeReasonDisplay: "max_hold_72h" }), "max_hold_72h");
  assert.equal(closeReasonCode({ close_reason: "take_profit", closeReasonDisplay: undefined }), "take_profit");
  assert.equal(closeReasonCode({ close_reason: null, closeReasonDisplay: null }), null);
});
