import type { AsterPlan, ProOffer } from "./api/types";

// TradeXai PRO launch offer (guide 2026-12-09). The server prices everything; the app only shows its numbers and counts down to
// endsAt on the server's clock (a phone's clock can be off by minutes).

/** How far the phone's clock is behind the server's: serverTime as answered, minus the phone's time the answer arrived. */
export function clockOffset(serverTime: string | null | undefined, receivedAt: number): number {
  const s = serverTime ? Date.parse(serverTime) : NaN;
  return Number.isFinite(s) && receivedAt > 0 ? s - receivedAt : 0;
}

/** Milliseconds left in the offer on the server's clock, never below zero; 0 for an end that can't be read. */
export function offerRemaining(endsAt: string, offset: number, now: number): number {
  const end = Date.parse(endsAt);
  return Number.isFinite(end) ? Math.max(0, end - (now + offset)) : 0;
}

const two = (n: number) => String(n).padStart(2, "0");

/** 1,166,098,000 ms → { days: 13, clock: "11:54:58" }: whole days, then the rest as HH:MM:SS. */
export function countdownParts(ms: number): { days: number; clock: string } {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const rest = total % 86_400;
  return { days, clock: `${two(Math.floor(rest / 3600))}:${two(Math.floor((rest % 3600) / 60))}:${two(rest % 60)}` };
}

/** The local-calendar day ("2026-12-10"): the pop-up shows at most once a day per offer, on the user's own day. */
export function localDay(now: Date): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** localStorage key that marks the pop-up seen for this offer today (guide §2). */
export const popupKey = (offerId: string, now: Date) => `pro-offer-popup:${offerId}:${localDay(now)}`;

/** A plan carries a discount to show: a percent and a list price above the price charged. */
export function planDiscount(plan: Pick<AsterPlan, "price" | "listPrice" | "discountPercent">): { percent: number; listPrice: string } | null {
  const pct = plan.discountPercent;
  if (!pct || pct <= 0 || !plan.listPrice || plan.listPrice === plan.price) return null;
  return { percent: pct, listPrice: plan.listPrice };
}

/** The offer, if it's still running on the server's clock. */
export const offerLive = (offer: ProOffer | null | undefined, offset: number, now: number): offer is ProOffer =>
  !!offer && offerRemaining(offer.endsAt, offset, now) > 0;
