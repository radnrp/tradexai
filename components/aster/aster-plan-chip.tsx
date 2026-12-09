"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight01Icon, Diamond01Icon } from "@hugeicons/core-free-icons";
import type { AsterStatus } from "@/lib/api/types";
import { daysLeft } from "@/lib/aster";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";

/**
 * The running plan as one small button: days left, and a tap to its details (/aster/plans shows the active plan, not plans to buy).
 * Nothing without a plan: buying is a step of its own. Amber once the server says it ends within 3 days. `onHero`: on the green card.
 */
export function PlanChip({ s, onHero, className = "" }: { s: AsterStatus; onHero?: boolean; className?: string }) {
  // whole days: the time this screen opened is close enough
  const [now] = useState(() => Date.now());
  const sub = s.subscription;
  if (!sub) return null;
  const ending = s.warnings.includes("subscription_expiring");
  const look = onHero ? "bg-black/35 text-white" : "bg-surface-raised text-foreground";
  return (
    <Link
      href="/aster/plans"
      onClick={() => haptic.tap()}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-label font-semibold active:opacity-80 ${look} ${className}`}
    >
      <Icon icon={Diamond01Icon} size={14} className={ending ? "text-warning" : onHero ? "text-white" : "text-primary"} />
      <span className={ending ? "text-warning" : undefined}>{t("Plan · {n} days left", { n: daysLeft(sub.expiresAt, now) })}</span>
      <span className="opacity-70">{t("Plan details")}</span>
      <Icon icon={ArrowRight01Icon} size={14} className="rtl:-scale-x-100 opacity-70" />
    </Link>
  );
}
