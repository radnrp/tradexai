import type { Position, ProfitShare, TradeStrategy, Trader } from "./api/types";
import { add, cmp, sign } from "./money.ts";

// XENO v2 and the profit share (contract 2026-11-11), decided only from what the server sends. A funded account trades XENO v2
// (hourly, trailing stop, no fixed target) and pays a monthly share of realized profit instead of a fee per trade; the trial keeps
// XENO with fixed TP/SL.

export const XENO_V2_KEY = "xeno-squeeze-1h-v1";

const NAMES: Record<string, string> = { "xeno-squeeze-1h-v1": "XENO v2", "xeno-breakout-v1": "XENO" };

/** "XENO v2" / "XENO"; null for a key this build doesn't know (then the screens keep their plain "Agent"). */
export const strategyName = (key: string | null | undefined) => (key ? (NAMES[key] ?? null) : null);

/** The engine of this account's new entries; null on older responses. */
export const strategyOf = (t: Pick<Trader, "tradePolicy">): TradeStrategy | null => t.tradePolicy?.strategy ?? null;

/** New entries use a trailing stop and no fixed target (XENO v2): the hourly entry counter means nothing for them. */
export const isTrailing = (t: Pick<Trader, "tradePolicy">) => strategyOf(t)?.exitMode === "trailing";

/** "0.33%" from 33 bps. */
export const bpsPct = (bps: number) => `${+(bps / 100).toFixed(2)}%`;

export type ProfitShareView = {
  /** "25%" */
  rate: string;
  accrued: string;
  profitAboveMark: string;
  /** Only while there's a loss to earn back first. */
  lossToRecover: string | null;
  /** Only when a share couldn't be taken yet. */
  debt: string | null;
  /** What a withdrawal settles first (accrued + debt); null when nothing is due. */
  due: string | null;
  nextSettlementAt: string | null;
};

/** What a withdrawal settles before it's reserved: accruedShare + outstandingDebt, or null when nothing is due. */
export function profitShareDue(p: Pick<ProfitShare, "accruedShare" | "outstandingDebt"> | null | undefined): string | null {
  if (!p) return null;
  const due = add(p.accruedShare ?? "0", p.outstandingDebt ?? "0");
  return sign(due) > 0 ? due : null;
}

/**
 * The profit share for a real account only (`active` and real funding ready, or the fee policy already on it); null for the trial,
 * where every amount is 0 and nothing about it is shown.
 */
export function profitShareView(t: Pick<Trader, "profitShare" | "trial" | "feePolicy">): ProfitShareView | null {
  const p = t.profitShare;
  if (!p?.active) return null;
  if (!(t.trial?.realFundingReady === true || t.feePolicy?.profitShare === true)) return null;
  return {
    rate: bpsPct(p.rateBps),
    accrued: p.accruedShare,
    profitAboveMark: p.profitAboveMark,
    lossToRecover: sign(p.lossToRecover) > 0 ? p.lossToRecover : null,
    debt: sign(p.outstandingDebt) > 0 ? p.outstandingDebt : null,
    due: profitShareDue(p),
    nextSettlementAt: p.nextSettlementAt,
  };
}

/** What the server's engine step says, for the two v2 states worth a line; null for everything else (most steps are routine). */
export function v2EngineState(t: Pick<Trader, "engine">): "halted" | "scanned" | null {
  const r = t.engine.blockedReason;
  if (r === "Entry blocked: strategy_halted") return "halted";
  if (r === "market_scan_complete") return "scanned";
  return null;
}

export type ExitView = {
  trailing: boolean;
  /** false: take_profit is only there for compatibility and never runs, so it's never shown or drawn. */
  showTakeProfit: boolean;
  stop: string | null;
  moved: number;
  lastMovedAt: string | null;
  /** A trailing stop past the entry: the trade can't close at a loss on price any more. */
  profitLocked: boolean;
  maxHoldUntil: string | null;
};

/** How a trade exits. Trades from before 2026-11-11 (no exitPolicy) read as fixed TP/SL. */
export function exitView(p: Pick<Position, "side" | "entry_price" | "stop_loss" | "exitPolicy">): ExitView {
  const e = p.exitPolicy;
  const trailing = e?.mode === "trailing";
  const stop = e?.currentStop ?? p.stop_loss;
  const profitLocked = trailing && !!stop && !!p.entry_price && cmp(stop, p.entry_price) === (p.side === "short" ? -1 : 1);
  return {
    trailing,
    showTakeProfit: e ? e.takeProfitApplies !== false : true,
    stop,
    moved: trailing ? (e?.stopUpdates ?? 0) : 0,
    lastMovedAt: trailing ? (e?.lastStopUpdateAt ?? null) : null,
    profitLocked,
    maxHoldUntil: trailing ? (e?.maxHoldUntil ?? null) : null,
  };
}

/** The code a closed trade is labelled by: the server's display reason, else the raw close_reason. */
export const closeReasonCode = (p: Pick<Position, "close_reason" | "closeReasonDisplay">) => p.closeReasonDisplay ?? p.close_reason;
