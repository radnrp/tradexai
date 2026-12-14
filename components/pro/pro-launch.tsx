"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { Clock01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { ProOffer } from "@/lib/api/types";
import { clockOffset, countdownParts, offerRemaining, popupKey } from "@/lib/offer";
import { PRO_PAGE } from "@/lib/pro";
import { qk, useTrader } from "@/lib/queries";
import { t } from "@/lib/i18n";
import { monthsLabel } from "@/components/aster/aster-plan-option";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { GOLD, goldText } from "./pro-showcase";

/**
 * The launch offer for a user who can buy (GET /trader pro.offer: PRO on, no plan running) and the time left on the server's clock,
 * ticking every second. At zero the offer is gone from every screen at once and plans and Home are read again, so prices go back.
 */
export function useLaunchOffer(): { offer: ProOffer; remaining: number } | null {
  const q = useTrader();
  const qc = useQueryClient();
  const pro = q.data?.pro;
  const offer = pro?.enabled && !pro.active ? (pro.offer ?? null) : null;
  const offset = clockOffset(pro?.serverTime, q.dataUpdatedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!offer) return;
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [offer]);
  const remaining = offer ? offerRemaining(offer.endsAt, offset, now) : 0;
  // once per offer: the moment it ends, the server's prices are read again
  const ended = useRef<string | null>(null);
  useEffect(() => {
    if (!offer || remaining > 0 || ended.current === offer.id) return;
    ended.current = offer.id;
    void qc.invalidateQueries({ queryKey: qk.asterPlans });
    void qc.invalidateQueries({ queryKey: qk.trader });
  }, [offer, remaining, qc]);
  return offer && remaining > 0 ? { offer, remaining } : null;
}

/** "13 days 12:14:58", or "12:14:58" in the last day. The clock reads left to right in both languages. */
export function OfferCountdown({ ms, className = "" }: { ms: number; className?: string }) {
  const { days, clock } = countdownParts(ms);
  return (
    <span className={`inline-flex items-center gap-1.5 tabular-nums ${className}`}>
      <Icon icon={Clock01Icon} size={14} className="shrink-0" />
      {days > 0 && <span>{t("{n} days", { n: days })}</span>}
      <bdi dir="ltr">{clock}</bdi>
    </span>
  );
}

/** The top of the PRO page while the offer runs: the launch, the biggest discount in gold, and the time left. */
export function ProOfferBanner({ className = "" }: { className?: string }) {
  const o = useLaunchOffer();
  const reduce = useReducedMotion();
  if (!o) return null;
  return (
    <div
      className={`relative overflow-hidden rounded-xl p-4 ${className}`}
      style={{ background: "linear-gradient(120deg, rgb(255 182 72 / 0.22), rgb(255 138 61 / 0.10) 60%, rgb(255 255 255 / 0.03)), #18161a" }}
    >
      {!reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -start-1/3 w-1/3"
          style={{ background: "linear-gradient(100deg, transparent, rgb(255 231 163 / 0.14), transparent)" }}
          animate={{ x: ["0%", "450%"] }}
          transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }}
        />
      )}
      <div className="relative flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full text-[#1a1408]" style={{ backgroundImage: GOLD }}>
          <Icon icon={SparklesIcon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-caption font-semibold text-warning">{t("TradeXai PRO launch")}</div>
          <div className="text-body font-bold" style={goldText}>
            {t("Up to {pct}% off", { pct: o.offer.maxDiscountPercent })}
          </div>
          <OfferCountdown ms={o.remaining} className="mt-0.5 text-label text-white/75" />
        </div>
      </div>
    </div>
  );
}

const SEEN_THIS_OPEN = new Set<string>();

/** Seen today for this offer (localStorage), or this open when storage isn't there. */
function seenToday(offerId: string): boolean {
  const key = popupKey(offerId, new Date());
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return SEEN_THIS_OPEN.has(key);
  }
}
function markSeen(offerId: string) {
  const key = popupKey(offerId, new Date());
  SEEN_THIS_OPEN.add(key);
  try {
    localStorage.setItem(key, "1");
  } catch {}
}

/**
 * The launch offer as a pop-up on Home (guide §2): at most once a day per offer, only for a user who can buy, and only once nothing
 * else is open (the welcome, the tour and the campaign tutorial come first: `blocked`). See plans opens PRO's page; Later closes it
 * for today.
 */
export function ProOfferPopup({ blocked, onOpenPro }: { blocked: boolean; onOpenPro: (href: string) => void }) {
  const o = useLaunchOffer();
  const plans = useQuery({ queryKey: qk.asterPlans, queryFn: API.asterPlans, enabled: !!o });
  const [open, setOpen] = useState(false);
  const offerId = o?.offer.id ?? null;
  useEffect(() => {
    if (!offerId || blocked || open || seenToday(offerId)) return;
    // a moment after Home settles, and never over another dialog
    const id = setTimeout(() => {
      if (document.querySelector("[role=dialog], [role=alertdialog]")) return;
      markSeen(offerId);
      setOpen(true);
    }, 1_200);
    return () => clearTimeout(id);
  }, [offerId, blocked, open]);
  if (!o) return null;
  // the plans the offer covers, shortest first, with their own percent
  const items = (plans.data?.items ?? []).filter((p) => o.offer.discounts[p.id]).sort((a, b) => a.months - b.months);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        // no button focused on open: a focus ring on the gold button reads as a second colour
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="gap-4 p-5 text-center"
        style={{
          background: "radial-gradient(120% 80% at 50% 0%, rgb(255 182 72 / 0.28), transparent 60%), rgb(24 23 20 / 0.94)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
        }}
      >
        <span className="mx-auto grid size-14 place-items-center rounded-full text-[#1a1408]" style={{ backgroundImage: GOLD }}>
          <Icon icon={SparklesIcon} size={28} />
        </span>
        <div>
          <DialogTitle className="text-h2">{t("TradeXai PRO launch")}</DialogTitle>
          <DialogDescription asChild>
            <p className="mt-1 text-h1 font-bold" style={goldText}>
              {t("Up to {pct}% off", { pct: o.offer.maxDiscountPercent })}
            </p>
          </DialogDescription>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {items.map((p) => (
              <span key={p.id} className="rounded-full bg-white/8 px-3 py-1.5 text-label font-semibold text-white">
                {monthsLabel(p.months)}
                <span className="ms-1.5 text-warning">{t("{pct}% off", { pct: o.offer.discounts[p.id] })}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex justify-center text-label text-white/75">
          <span className="inline-flex items-center gap-1.5">
            {t("Ends in")}
            <OfferCountdown ms={o.remaining} className="font-semibold text-white" />
          </span>
        </div>
        <div className="mt-1 flex flex-col gap-2">
          <Button
            size="lg"
            block
            className="text-[#1a1408]!"
            style={{ backgroundImage: GOLD }}
            onClick={() => {
              setOpen(false);
              onOpenPro(PRO_PAGE);
            }}
          >
            {t("See plans")}
          </Button>
          <Button size="lg" block variant="secondary" className="bg-white/10!" onClick={() => setOpen(false)}>
            {t("Later")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
