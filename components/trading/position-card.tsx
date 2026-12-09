"use client";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity01Icon,
  Alert02Icon,
  ArrowDown01Icon,
  Calendar03Icon,
  ChartBarLineIcon,
  ChartCandlestickIcon,
  Clock01Icon,
  Coins01Icon,
  Exchange01Icon,
  Layers01Icon,
  Login03Icon,
  Logout03Icon,
  Shield01Icon,
  Timer02Icon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import type { Position } from "@/lib/api/types";
import { fmtDateTime } from "@/lib/format";
import { t as tr, type Key } from "@/lib/i18n";
import { closeReason, type Tone } from "@/lib/labels";
import { positionLeverage } from "@/lib/leverage";
import { add, fmt, fmtPrice, ratio, sign } from "@/lib/money";
import { positionPnl } from "@/lib/personal-pnl";
import { closeReasonCode, exitView, type ExitView } from "@/lib/strategy";
import { fmtDuration } from "@/lib/trade-stats";
import { Icon } from "@/components/ui/icon";
import { Fact, Pill } from "@/components/ui/primitives";
import { CandleChart } from "./candle-chart";
import { ShareButton } from "@/components/share/share-button";
import { PnlAmount } from "./pnl";

const VALUATION: Record<string, { label: Key; tone: Tone }> = {
  fresh: { label: "Live", tone: "ok" },
  stale: { label: "Delayed", tone: "pending" },
  unavailable: { label: "No price", tone: "bad" },
  realized: { label: "Closed", tone: "idle" },
};

const toneCls = (v: string | null | undefined) => (sign(v) > 0 ? "text-primary" : sign(v) < 0 ? "text-destructive" : "");

/**
 * A position the way a futures exchange shows it: the result first (PnL and ROI), and the figures (size, margin, prices) under Details.
 * The PnL is personal (after the Trial grant cover); the trade's actual result is in the details.
 */
export function PositionCard({ p, showAgent = true }: { p: Position; showAgent?: boolean }) {
  const [open, setOpen] = useState(false);
  const [chart, setChart] = useState(false);
  const isOpen = p.status === "open";
  const result = positionPnl(p);
  const pnl = result.value;
  const covered = !!result.cover || result.state === "cover_pending";
  const v = VALUATION[p.valuationStatus] ?? VALUATION.unavailable;
  const short = p.side === "short";
  // this trade's own stored leverage, whatever the account's policy is now
  const lev = positionLeverage(p);
  const fundingPending = result.state === "funding_pending";
  // ROI as exchanges show it: the net result over the trade's own money (margin). Display only.
  const roi = pnl != null && p.margin_amount && sign(p.margin_amount) > 0 ? ratio(pnl, p.margin_amount) * 100 : null;
  // XENO v2 (contract 2026-11-11): a trailing stop and no target that runs, so take_profit is never shown or drawn
  const ex = exitView(p);
  // markers only change when the trade closes; a fresh object every 10s poll would rebuild the chart and lose its zoom
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const marks = useMemo(() => [p], [p.id, p.closed_at]);

  return (
    <div className="rounded-lg bg-surface">
      {/* tapping the summary shows this coin's chart; the chart sits outside it so dragging the chart doesn't close it */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={chart}
        aria-label={tr("{symbol} {side}. {action} chart", { symbol: p.symbol, side: tr(short ? "short" : "long"), action: tr(chart ? "Hide" : "Show") })}
        onClick={() => setChart((c) => !c)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setChart((c) => !c);
          }
        }}
        className="cursor-pointer rounded-t-lg p-4 focus-visible:outline-2 focus-visible:outline-primary"
      >
        <div className="flex items-center gap-2">
          <span className="text-body font-semibold">{p.symbol}</span>
          <Icon icon={ChartCandlestickIcon} size={15} className={chart ? "text-primary" : "text-muted-foreground"} />
          <span className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-caption font-semibold ${short ? "bg-destructive/12 text-destructive" : "bg-primary/12 text-primary"}`}>
            {tr(short ? "Short" : "Long")}
            {lev != null ? ` ${lev}×` : ""}
          </span>
          {/* TradeXai PRO (guide §5): a trade on the user's own Aster account, in the same list */}
          {p.venue === "aster" && <span className="shrink-0 rounded bg-warning/15 px-1.5 py-0.5 text-caption font-bold text-warning">Aster</span>}
          <span className="ms-auto min-w-0 truncate text-caption text-muted-foreground rtl:whitespace-normal">{isOpen ? <Elapsed since={p.opened_at} /> : closeReason(closeReasonCode(p))}</span>
        </div>
        {showAgent && p.agent_name && <div className="mt-0.5 text-caption text-muted-foreground">{p.agent_name}</div>}

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-caption text-muted-foreground">{tr(isOpen ? "Unrealized PnL (USDT)" : fundingPending ? "Realized PnL (USDT), funding pending" : "Realized PnL (USDT)")}</div>
            <div className="text-h1">
              <PnlAmount value={pnl} />
            </div>
          </div>
          <div className="flex shrink-0 items-end gap-3">
            <div className="text-end">
              <div className="text-caption text-muted-foreground">ROI</div>
              <div className={`text-h2 tabular-nums ${toneCls(pnl)}`}><bdi>{roi == null ? "—" : `${roi > 0 ? "+" : roi < 0 ? "−" : ""}${Math.abs(roi).toFixed(2)}%`}</bdi></div>
            </div>
            {/* the result is what's shared, so the button sits beside it */}
            <ShareButton subject={() => ({ kind: "position", position: p })} />
          </div>
        </div>

        {isOpen && v.tone !== "ok" && (
          <div className="mt-2">
            <Pill tone={v.tone}>{tr(v.tone === "bad" ? "No live price" : "Price delayed")}</Pill>
          </div>
        )}

        {isOpen && (ex.showTakeProfit ? <RangeBar p={p} /> : ex.trailing && <TrailLine ex={ex} />)}
      </div>

      <AnimatePresence initial={false}>
        {chart && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="px-3 pb-3">
              <CandleChart symbol={p.symbol} positions={marks} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 w-full items-center justify-between border-t border-border px-4 text-label text-muted-foreground active:text-foreground"
      >
        {tr("Details")}
        <Icon icon={ArrowDown01Icon} size={16} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            {/* only the numbers that matter, two to a row with an icon each; the stop and target are already on the card above */}
            <dl className="grid grid-cols-2 gap-2 px-4 pb-4">
              <Fact icon={Login03Icon} label={tr("Entry price")}>{fmtPrice(p.entry_price)}</Fact>
              {isOpen ? (
                <Fact icon={Activity01Icon} label={tr("Mark price")}>
                  {fmtPrice(p.markPrice)}
                  {v.tone !== "ok" && <span className={`ms-1 inline-block size-1.5 rounded-full align-middle ${v.tone === "bad" ? "bg-destructive" : "bg-warning"}`} title={tr(v.label)} />}
                </Fact>
              ) : (
                <Fact icon={Logout03Icon} label={tr("Exit price")}>{fmtPrice(p.exit_price)}</Fact>
              )}
              <Fact icon={Wallet01Icon} label={tr("Margin")}>{fmt(p.margin_amount)}</Fact>
              <Fact icon={Layers01Icon} label={tr("Size")}>{fmt(p.entry_notional)}</Fact>
              <Fact icon={Coins01Icon} label={tr(isOpen ? "Fees, est." : "Fees")}>{fmt(add(p.entry_fee ?? "0", (isOpen ? p.estimatedExitFee : p.exit_fee) ?? "0"))}</Fact>
              {/* funding is its own figure, never part of the fee; null means not known yet, not zero */}
              <Fact icon={Exchange01Icon} label={tr("Funding")}>
                {p.funding_net == null ? <span className="text-muted-foreground">{tr("Pending")}</span> : <span className={toneCls(p.funding_net)}>{fmt(p.funding_net, 2, { sign: true })}</span>}
              </Fact>
              {isOpen ? (
                <>
                  <Fact icon={Alert02Icon} label={tr("Liq. price")}>{fmtPrice(p.liquidation_price)}</Fact>
                  <Fact icon={Calendar03Icon} label={tr("Opened")}>{fmtDateTime(p.opened_at)}</Fact>
                </>
              ) : (
                <>
                  <Fact icon={Clock01Icon} label={tr("Held for")}>{duration(p.opened_at, p.closed_at)}</Fact>
                  <Fact icon={Calendar03Icon} label={tr("Closed at")}>{fmtDateTime(p.closed_at)}</Fact>
                </>
              )}
              {/* the actual result stays visible; the cover is never cash added to the account */}
              {covered && (
                <>
                  <Fact icon={ChartBarLineIcon} label={tr("Trade result")}>
                    <span className={toneCls(result.actual)}>{fmt(result.actual, 2, { sign: true })}</span>
                  </Fact>
                  <Fact icon={Shield01Icon} label={tr("Trial grant cover")}>
                    {result.cover ? fmt(result.cover, 2, { sign: true }) : <span className="text-muted-foreground">{tr("Being checked")}</span>}
                  </Fact>
                </>
              )}
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Where the price sits between the stop loss (left, loss) and the take profit (right, profit).
 * Works for both sides: for a short the stop is above entry, but it's still drawn on the left.
 */
function RangeBar({ p }: { p: Position }) {
  if (!p.stop_loss || !p.take_profit || !p.markPrice) return null;
  // display only: positions on a 0..1 track
  const sl = Number(p.stop_loss);
  const span = Number(p.take_profit) - sl;
  if (!span) return null;
  const at = (x: string) => Math.min(1, Math.max(0, (Number(x) - sl) / span));
  const entry = at(p.entry_price);
  const mark = at(p.markPrice);
  const up = mark >= entry;
  return (
    <div dir="ltr" className="mt-4" role="img" aria-label={tr(up ? "Price is on the profit side between stop loss {sl} and take profit {tp} USDT" : "Price is on the loss side between stop loss {sl} and take profit {tp} USDT", { sl: fmtPrice(p.stop_loss), tp: fmtPrice(p.take_profit) })}>
      <div className="relative h-1.5 rounded-full">
        <span className="absolute inset-y-0 left-0 rounded-l-full bg-destructive/25" style={{ width: `${entry * 100}%` }} />
        <span className="absolute inset-y-0 right-0 rounded-r-full bg-primary/25" style={{ width: `${(1 - entry) * 100}%` }} />
        <span className="absolute -top-1 h-3.5 w-px bg-foreground/50" style={{ left: `${entry * 100}%` }} />
        <motion.span
          className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${up ? "bg-primary" : "bg-destructive"}`}
          animate={{ left: `${mark * 100}%` }}
          transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-caption tabular-nums">
        <span className="text-destructive">SL {fmtPrice(p.stop_loss)} USDT</span>
        <span className="text-muted-foreground">{tr("Entry")}</span>
        <span className="text-primary">TP {fmtPrice(p.take_profit)} USDT</span>
      </div>
    </div>
  );
}

/** An open XENO v2 trade: where its trailing stop is, whether it has locked in profit, and when it closes at the latest. */
function TrailLine({ ex }: { ex: ExitView }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption">
      <span className="text-muted-foreground">{tr("Trailing stop")}</span>
      <span dir="ltr" className="font-semibold tabular-nums">
        {fmtPrice(ex.stop)} USDT
      </span>
      {ex.profitLocked && <Pill tone="ok">{tr("Profit locked")}</Pill>}
      {ex.maxHoldUntil && <span className="ms-auto text-muted-foreground">{tr("Closes by {time}", { time: fmtDateTime(ex.maxHoldUntil) })}</span>}
    </div>
  );
}

/** How long the trade has been open. There's no time exit: it closes on TP/SL, liquidation, protection or a stop. */
function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="inline-flex items-center gap-1">
      <Icon icon={Timer02Icon} size={13} />
      {tr("Open {time}", { time: fmtDuration(Math.max(0, now - new Date(since).getTime())) })}
    </span>
  );
}

function duration(from: string, to: string | null) {
  if (!to) return "—";
  const s = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
  return s >= 3600 ? tr("{h}h {m}m", { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60) }) : tr("{m}m {s}s", { m: Math.floor(s / 60), s: s % 60 });
}

