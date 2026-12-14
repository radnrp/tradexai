"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight01Icon, ArrowRight02Icon, CrownIcon, SparklesIcon } from "@hugeicons/core-free-icons";
import { PRO_PAGE, proEnded } from "@/lib/pro";
import { useProMode, useTrader } from "@/lib/queries";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";
import { GOLD, goldText } from "./pro-showcase";
import { OfferCountdown, useLaunchOffer } from "./pro-launch";

/** Only for a user who can upgrade: PRO on at the server, the normal view, and not just after a plan ended (its own card asks then). */
function useCanUpgrade() {
  const mode = useProMode();
  const trader = useTrader();
  return mode === "normal" && !proEnded(trader.data);
}

/**
 * The offer bar at the top of Home (it scrolls away with the page): a small "Offer" tag, TradeXai PRO in gold, and More info, on a soft glass
 * strip with a slow sheen. The whole bar opens the PRO page.
 */
export function ProOfferBar() {
  const reduce = useReducedMotion();
  const path = usePathname();
  const can = useCanUpgrade();
  // everywhere but PRO's own pages, where it would only point at the page itself
  if (!can || path.startsWith(PRO_PAGE) || path.startsWith("/aster")) return null;
  return (
    <div className="pt-3">
      <Link
        href={PRO_PAGE}
        onClick={() => haptic.tap()}
        className="relative flex h-12 items-center gap-2 overflow-hidden rounded-full pe-2.5 ps-3 min-[360px]:gap-2.5 min-[360px]:pe-3 min-[360px]:ps-4 transition-transform active:scale-[0.99]"
        style={{
          background: "linear-gradient(100deg, rgb(255 182 72 / 0.20) 0%, rgb(255 182 72 / 0.06) 55%, rgb(255 255 255 / 0.03) 100%), #17161a",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
        }}
      >
        {/* a slow sheen, so the offer catches the eye without shouting */}
        {!reduce && (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 -start-1/3 w-1/3"
            style={{ background: "linear-gradient(100deg, transparent, rgb(255 231 163 / 0.16), transparent)" }}
            animate={{ x: ["0%", "450%"] }}
            transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 3.5, ease: "easeInOut" }}
          />
        )}
        <span className="relative inline-flex shrink-0 items-center gap-1 rounded-md bg-warning/15 px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide text-warning">
          <Icon icon={SparklesIcon} size={12} className="hidden min-[360px]:block" />
          {t("Offer")}
        </span>
        <span className="relative min-w-0 flex-1 truncate text-label font-bold min-[360px]:text-body-sm" style={goldText}>
          TradeXai PRO
        </span>
        {/* small and see-through: gold words on a faint gold tint */}
        <span className="relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-warning/10 px-3 text-caption min-[360px]:px-3.5 font-semibold text-warning">
          {t("More info")}
          <Icon icon={ArrowRight02Icon} size={13} className="rtl:-scale-x-100" />
        </span>
      </Link>
    </div>
  );
}

/**
 * The way to PRO on Home (under the trial) and on the Agent tab: a short dark-gold card with a slow sheen, the crown, one line in gold
 * and what PRO gives in a few words. The whole card opens the PRO page.
 */
export function ProUpgradeCard({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const o = useLaunchOffer();
  if (!useCanUpgrade()) return null;
  return (
    <Link
      href={PRO_PAGE}
      onClick={() => haptic.tap()}
      className={`relative flex items-center gap-3 overflow-hidden rounded-xl p-4 transition-transform duration-100 active:scale-[0.99] ${className}`}
      style={{
        background:
          "radial-gradient(120% 120% at 100% 0%, rgb(255 182 72 / 0.30), transparent 55%), linear-gradient(160deg, #241d10 0%, #17181a 70%)",
      }}
    >
      {!reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -start-1/2 w-1/2"
          style={{ background: "linear-gradient(100deg, transparent, rgb(255 255 255 / 0.08), transparent)" }}
          animate={{ x: ["0%", "420%"] }}
          transition={{ duration: 3, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }}
        />
      )}
      <span className="relative grid size-11 shrink-0 place-items-center rounded-full text-[#1a1408]" style={{ backgroundImage: GOLD }}>
        <Icon icon={CrownIcon} size={22} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-body font-bold" style={goldText}>
          {t("Upgrade to PRO")}
        </span>
        {o ? (
          // the launch offer: the biggest discount and the time left (guide §3)
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="rounded-full bg-destructive px-2 py-0.5 text-caption font-bold text-white">{t("Up to {pct}% off", { pct: o.offer.maxDiscountPercent })}</span>
            <OfferCountdown ms={o.remaining} className="text-caption text-white/75" />
          </span>
        ) : (
          <span className="mt-0.5 line-clamp-2 block text-label text-white/70">{t("Your own exchange. 100% of the profit.")}</span>
        )}
      </span>
      <Icon icon={ArrowRight01Icon} size={20} className="relative shrink-0 text-warning rtl:-scale-x-100" />
    </Link>
  );
}
