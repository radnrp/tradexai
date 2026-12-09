"use client";
import { motion, useReducedMotion } from "motion/react";
import { Cancel01Icon, CrownIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { t, type Key } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";

/** PRO's gold, for its marks, buttons and headings. */
export const GOLD = "linear-gradient(90deg, #ffe7a3 0%, #ffb648 45%, #ff8a3d 100%)";
/** Text painted in PRO's gold (inline, so every WebView shows the gold, not the fallback colour). */
export const goldText = { backgroundImage: GOLD, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextFillColor: "transparent" } as const;
/** The glass surface PRO's cards sit on, over the gold backdrop. */
export const GLASS = "bg-white/[0.045]! backdrop-blur-sm";

/** The whole upgrade page's backdrop: dark, with a slow gold glow up top. Fixed under the page (outside its moving main); the page sits on a layer above it. */
export function ProBackdrop() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ background: "linear-gradient(180deg, #17140e 0%, #121314 40%, #101112 100%)" }}>
      <motion.div
        className="absolute -top-32 start-1/2 size-[28rem] -translate-x-1/2 rounded-full blur-3xl rtl:translate-x-1/2"
        style={{ background: "radial-gradient(circle, rgb(255 182 72 / 0.28), transparent 65%)" }}
        animate={reduce ? undefined : { scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="absolute -bottom-40 -start-24 size-80 rounded-full blur-3xl" style={{ background: "radial-gradient(circle, rgb(2 233 73 / 0.10), transparent 65%)" }} />
    </div>
  );
}

/**
 * The top of the upgrade page (decision 2026-12-09): PRO as something members get, not a setting. A dark gold card with a slow light
 * sweep and a breathing glow, the PRO mark and one line in gold. What PRO gives is the comparison table below it.
 * Nothing moves for a user who asked for reduced motion.
 */
export function ProShowcase() {
  const reduce = useReducedMotion();
  return (
    <section
      className="relative overflow-hidden rounded-xl p-5"
      style={{
        background:
          "radial-gradient(120% 80% at 100% 0%, rgb(255 182 72 / 0.32), transparent 55%), radial-gradient(90% 70% at 0% 100%, rgb(2 233 73 / 0.14), transparent 60%), linear-gradient(160deg, #241d10 0%, #17181a 55%, #101314 100%)",
      }}
    >
      {!reduce && (
        <>
          {/* a breathing glow in the corner */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute -end-12 -top-12 size-44 rounded-full blur-3xl"
            style={{ background: "rgb(255 182 72 / 0.35)" }}
            animate={{ scale: [1, 1.18, 1], opacity: [0.55, 0.9, 0.55] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          />
          {/* a slow sheen across the card */}
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 -start-1/2 w-1/2"
            style={{ background: "linear-gradient(100deg, transparent, rgb(255 255 255 / 0.07), transparent)" }}
            animate={{ x: ["0%", "420%"] }}
            transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 2.5, ease: "easeInOut" }}
          />
        </>
      )}

      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-3 py-1 text-caption font-bold tracking-wide text-warning ring-1 ring-warning/35">
          <Icon icon={CrownIcon} size={14} />
          TradeXai PRO
        </span>

        <h2 className="mt-3.5 text-h1 leading-tight text-white">
          {t("Your exchange.")}{" "}
          <motion.span
            style={{ ...goldText, backgroundSize: "200% 100%" }}
            animate={reduce ? undefined : { backgroundPosition: ["0% 0%", "100% 0%", "0% 0%"] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          >
            {t("Your profit.")}
          </motion.span>
        </h2>
        <p className="mt-1.5 text-body-sm text-white/70">{t("XENO trades on your own Aster account. Made for PRO members.")}</p>

      </div>
    </section>
  );
}

/**
 * PRO next to the normal app, row by row (decision 2026-12-09): where the money is, the profit share, the risk level, how many trades
 * can be open and how fast money comes out. The normal side reads from GET /trader (the share rate, the open-trade limit); the PRO
 * side is the guide's (no share, own wallet, four tiers, no count cap).
 */
export function ProCompare({ shareRate, maxOpen }: { shareRate: string; maxOpen: number }) {
  const rows: { label: Key; without: string; pro: string }[] = [
    { label: "Profit share", without: shareRate, pro: "0%" },
    { label: "Your money", without: t("In TradeXai"), pro: t("In your wallet") },
    { label: "Risk level", without: t("Set for you"), pro: t("Your choice") },
    { label: "Open trades", without: t("Up to {n}", { n: maxOpen }), pro: t("No limit") },
    { label: "Withdrawal", without: t("6 to 24 hours"), pro: t("Any time") },
  ];
  return (
    <div className={`rounded-xl p-4 ${GLASS}`}>
      <div className="grid grid-cols-2 gap-2 text-center text-label font-semibold">
        <span className="rounded-full bg-white/5 py-1.5 text-muted-foreground">{t("Without PRO")}</span>
        <span className="inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[#1a1408]" style={{ backgroundImage: GOLD }}>
          <Icon icon={CrownIcon} size={14} />
          {t("With PRO")}
        </span>
      </div>
      <dl className="mt-2 divide-y divide-white/8">
        {rows.map((r) => (
          <div key={r.label} className="py-3">
            <dt className="text-caption text-muted-foreground">{t(r.label)}</dt>
            <div className="mt-1.5 grid grid-cols-2 gap-2 text-center">
              <dd className="flex items-center justify-center gap-1.5 text-body-sm text-white/55">
                <Icon icon={Cancel01Icon} size={14} className="shrink-0 text-destructive/80" />
                <bdi>{r.without}</bdi>
              </dd>
              <dd className="flex items-center justify-center gap-1.5 text-body-sm font-semibold text-warning">
                <Icon icon={Tick02Icon} size={14} strokeWidth={3} className="shrink-0" />
                <bdi>{r.pro}</bdi>
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}
