// What a share card says, separate from how it's drawn: built from the same server figures the screens show, in the current
// language, so the picture never claims a number the app doesn't. Display only; money stays the server's exact decimals.
import type { Performance, Position } from "./api/types";
import { fmtDateTimeFull, fmtDateUtc } from "./format.ts";
import { t } from "./i18n/index.ts";
import { positionLeverage } from "./leverage.ts";
import { div, fmt, fmtPrice, sign } from "./money.ts";
import { positionPnl } from "./personal-pnl.ts";
import { fmtDuration } from "./trade-stats.ts";

/** What the picture shows of the result: the ROI alone, the USDT amount alone, or both. */
export type ShareMode = "both" | "percent" | "amount";
export type ShareTone = "up" | "down" | "flat";
/** The ranges a whole-account card can cover (no rolling 24h: the server has none). */
export type ShareRange = "7d" | "30d";

export interface ShareLine {
  label: string;
  value: string;
}

export interface ShareCard {
  kind: "open" | "closed" | "performance";
  /** "BTCUSDT", or the account card's heading. */
  title: string;
  /** "Long 10×"; null on the account card. */
  side: { text: string; tone: ShareTone } | null;
  /** "Open position", "Closed position" or the range. */
  status: string;
  /** Names the amount: unrealized vs realized, profit vs loss. */
  amountLabel: string;
  /** "+12.34"; null when the server doesn't know it yet. */
  amount: string | null;
  /** "+5.20%"; null when there's no basis for it. */
  roi: string | null;
  tone: ShareTone;
  /** Prices and the like; nothing that reveals the account's size. */
  details: ShareLine[];
  /** Opened / closed, or the range's first and last day. */
  dates: ShareLine[];
  /** A caveat that must travel with the picture (an open trade's result can still change). */
  note: string | null;
  /** "Shared on …": the moment the picture was made. */
  sharedOn: string;
}

const toneOf = (v: string | null | undefined): ShareTone => (sign(v) > 0 ? "up" : sign(v) < 0 ? "down" : "flat");
const pct = (v: string | null) => (v == null ? null : `${fmt(v, 2, { sign: true })}%`);

/** Net ÷ margin × 100 (the entry notional for old trades without a margin), like the server's trade ROI; null without a basis. */
export function tradeRoi(net: string | null, p: Pick<Position, "margin_amount" | "entry_notional">): string | null {
  const margin = p.margin_amount ?? p.entry_notional;
  if (net == null || !margin || sign(margin) <= 0) return null;
  return div(net, div(margin, "100", 18)!, 8);
}

/** A trade's card: the personal result, like its card in the app. Null when there's nothing to share yet (no price). */
export function positionShareCard(p: Position, now = new Date()): ShareCard | null {
  const open = p.status === "open";
  const value = positionPnl(p).value;
  if (value == null) return null;
  const s = sign(value);
  const lev = positionLeverage(p);
  const short = p.side === "short";
  const end = open ? now.getTime() : p.closed_at ? new Date(p.closed_at).getTime() : null;
  const held = end == null ? null : fmtDuration(Math.max(0, end - new Date(p.opened_at).getTime()));
  return {
    kind: open ? "open" : "closed",
    title: p.symbol,
    side: { text: `${t(short ? "Short" : "Long")}${lev != null ? ` ${lev}×` : ""}`, tone: short ? "down" : "up" },
    status: t(open ? "Open position" : "Closed position"),
    amountLabel: open
      ? t(s < 0 ? "Unrealized loss" : "Unrealized profit")
      : t(s < 0 ? "Realized loss" : "Realized profit"),
    amount: fmt(value, 2, { sign: true }),
    roi: pct(tradeRoi(value, p)),
    tone: toneOf(value),
    details: [
      { label: t("Entry price (USDT)"), value: fmtPrice(p.entry_price) },
      open ? { label: t("Mark price (USDT)"), value: fmtPrice(p.markPrice) } : { label: t("Exit price (USDT)"), value: fmtPrice(p.exit_price) },
      { label: t(open ? "Open for" : "Held for"), value: held ?? "—" },
    ],
    dates: open
      ? [{ label: t("Opened"), value: fmtDateTimeFull(p.opened_at) }]
      : [
          { label: t("Opened"), value: fmtDateTimeFull(p.opened_at) },
          { label: t("Closed"), value: fmtDateTimeFull(p.closed_at) },
        ],
    note: open ? t("Unrealized: the result can change until the position closes.") : null,
    sharedOn: fmtDateTimeFull(now.toISOString()),
  };
}

const RANGE_LABEL = { "7d": "Last 7 days", "30d": "Last 30 days" } as const;

/**
 * The account's settled result over a range: GET /trader?range= performance, personal net and its ROI on one basis. Open P&L is
 * never part of it. Null while funding is pending, so a card never shows a figure the app itself holds back.
 */
export function performanceShareCard(perf: Performance, range: ShareRange, now = new Date()): ShareCard | null {
  if (perf.status === "funding_pending") return null;
  const s = sign(perf.netPnl);
  return {
    kind: "performance",
    title: t("My XENO results"),
    side: null,
    status: t(RANGE_LABEL[range]),
    amountLabel: t(s < 0 ? "Realized loss" : "Realized profit"),
    amount: fmt(perf.netPnl, 2, { sign: true }),
    roi: perf.status === "available" ? pct(perf.roiPercent) : null,
    tone: toneOf(perf.netPnl),
    details: [{ label: t("Closed trades"), value: String(perf.closedTrades) }],
    dates: [{ label: t("Period"), value: `${fmtDateUtc(perf.from)} – ${fmtDateUtc(perf.to)}` }],
    note: null,
    sharedOn: fmtDateTimeFull(now.toISOString()),
  };
}

/** The modes this card can honestly show: no percent without an ROI. */
export function shareModes(card: ShareCard): ShareMode[] {
  return card.roi == null ? ["amount"] : card.amount == null ? ["percent"] : ["both", "percent", "amount"];
}
