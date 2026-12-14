"use client";
import { Calendar03Icon, DiscountTag01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { shortPrice, type PlanView } from "@/lib/aster";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { planDiscount } from "@/lib/offer";
import { Icon } from "@/components/ui/icon";
import { GLASS, GOLD, goldText } from "@/components/pro/pro-showcase";

export const monthsLabel = (n: number) => (n === 1 ? t("1 month") : t("{n} months", { n }));

/** A plan's own colour, so 3, 6 and 12 months read apart at a glance; the recommended one is always green. */
export const TONES = [
  { text: "text-info", on: "border-info bg-info/10", pill: "bg-info/15 text-info" },
  { text: "text-warning", on: "border-warning bg-warning/10", pill: "bg-warning/15 text-warning" },
];
export const BEST_TONE = { text: "text-primary", on: "border-primary bg-primary/10", pill: "bg-primary/15 text-primary" };
export const toneFor = (v: PlanView, i: number) => (v.best ? BEST_TONE : TONES[i % TONES.length]);

/**
 * One plan as a full-width card, the plans one under the other (decision 2026-12-09): the length in its own colour, the total paid
 * once (testers took the monthly figure for a monthly charge), what that works out to a month, the saving against the shortest plan,
 * and a Select button. On the PRO page (`href`) Select opens the buy page on
 * that plan; on the buy page it picks the plan for the Pay bar, and the picked card takes its colour.
 */
export function PlanCard({
  v,
  tone,
  checked,
  onSelect,
  href,
  onBuy,
  busy,
  premium,
}: {
  v: PlanView;
  tone: (typeof TONES)[number];
  checked?: boolean;
  onSelect?: () => void;
  href?: string;
  /** Buy this plan from here (PRO's page): the button starts the purchase instead of picking or opening a page. */
  onBuy?: () => void;
  busy?: boolean;
  /** On PRO's upgrade page: glass, and the best plan framed and buttoned in gold. */
  premium?: boolean;
}) {
  const gold = premium && v.best;
  // the launch offer (server's numbers only): the list price struck through, the price charged large, the percent in the corner
  const off = planDiscount(v.plan);
  return (
    <div
      className={`relative rounded-xl p-4 transition-colors ${premium ? (gold ? "" : GLASS) : `border-2 ${checked ? tone.on : "border-transparent bg-surface"}`}`}
      style={gold ? { background: `linear-gradient(#1c1a15, #151617) padding-box, ${GOLD} border-box`, border: "1.5px solid transparent" } : undefined}
    >
      {v.best && (
        <span
          className={`absolute -top-3 end-4 whitespace-nowrap rounded-full px-2.5 py-0.5 text-caption font-bold ${premium ? "text-[#1a1408]" : "bg-primary text-primary-foreground"}`}
          style={premium ? { backgroundImage: GOLD } : undefined}
        >
          {t("Best value")}
        </span>
      )}
      {/* the total is the price, paid once; the monthly figure is only what it works out to, so a longer plan reads cheaper */}
      {off && (
        <span className="absolute -top-3 start-4 whitespace-nowrap rounded-full bg-destructive px-2.5 py-0.5 text-caption font-bold text-white">
          {t("{pct}% off", { pct: off.percent })}
        </span>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className={`flex items-center gap-1.5 text-body font-semibold ${premium ? "text-white" : tone.text}`}>
            <Icon icon={Calendar03Icon} size={18} className={`shrink-0 ${premium ? "text-warning" : ""}`} />
            {gold ? <span style={goldText}>{monthsLabel(v.plan.months)}</span> : monthsLabel(v.plan.months)}
          </div>
          {v.monthly && <div className="mt-1 text-label font-normal text-muted-foreground">{t("Works out to {amount} USDT a month", { amount: v.monthly })}</div>}
        </div>
        <div className="shrink-0 text-end">
          {off && (
            <div className="text-label tabular-nums text-muted-foreground line-through decoration-destructive/70" dir="ltr">
              {shortPrice(off.listPrice)} USDT
            </div>
          )}
          <div className="text-h2 tabular-nums" dir="ltr">
            {shortPrice(v.plan.price)}
            <span className="ms-1 text-label font-medium text-muted-foreground">USDT</span>
          </div>
          <div className="text-caption font-semibold text-foreground/80">{t("One-time payment")}</div>
        </div>
      </div>
      {v.saving && (
        <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label font-semibold ${premium ? "bg-warning/15 text-warning" : tone.pill}`}>
          <Icon icon={DiscountTag01Icon} size={14} />
          {t("{pct}% less a month", { pct: v.saving })}
        </span>
      )}
      {onBuy ? (
        <Button
          size="md"
          variant="secondary"
          block
          loading={busy}
          className={`mt-3.5 ${gold ? "text-[#1a1408]!" : premium ? "bg-white/10!" : ""}`}
          style={gold ? { backgroundImage: GOLD } : undefined}
          onClick={onBuy}
        >
          {t("Select plan")}
        </Button>
      ) : href ? (
        <Button
          as="a"
          href={href}
          size="md"
          variant="secondary"
          block
          className={`mt-3.5 ${gold ? "text-[#1a1408]!" : premium ? "bg-white/10!" : ""}`}
          style={gold ? { backgroundImage: GOLD } : undefined}
          onClick={() => haptic.tap()}
        >
          {t("Select plan")}
        </Button>
      ) : (
        <Button
          role="radio"
          aria-checked={!!checked}
          size="md"
          variant={checked ? "primary" : "secondary"}
          block
          className="mt-3.5"
          icon={checked ? <Icon icon={Tick02Icon} size={16} strokeWidth={3} /> : undefined}
          onClick={onSelect}
        >
          {checked ? t("Selected") : t("Select plan")}
        </Button>
      )}
    </div>
  );
}
