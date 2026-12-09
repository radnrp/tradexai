"use client";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight01Icon, CrownIcon } from "@hugeicons/core-free-icons";
import xeno from "@/assets/agents/XENO_robot_icon.svg";
import type { AsterStatus } from "@/lib/api/types";
import { asterSetup, asterState, asterSteps, asterView } from "@/lib/aster";
import { PRO_HOME, PRO_PAGE } from "@/lib/pro";
import { t } from "@/lib/i18n";
import { fmt } from "@/lib/money";
import { useAsterStatus, useProMode } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";
import { Card, Pill, Skeleton } from "@/components/ui/primitives";

/** Where the user is: the balance once XENO trades, the setup step before that, PRO's pitch before anything started. */
function entryLine(s: AsterStatus | undefined) {
  if (!s) return { sub: t("100% of the profit is yours"), pill: null };
  const v = asterView(s);
  const { steps, done } = asterSteps(s);
  const trading = v.stage === "dashboard" && asterSetup(s).done;
  const sub =
    trading && s.account
      ? t("Balance {amount} USDT", { amount: fmt(s.account.equity) })
      : v.stage === "intro" && v.kind === "new" && !s.subscription
        ? t("100% of the profit is yours")
        : t("Step {n} of {total}", { n: Math.min(done + 1, steps.length), total: steps.length });
  const pill = v.stage !== "intro" || v.kind === "failed" ? asterState(s) : null;
  return { sub, pill };
}

/** Profile's link: the upgrade page in the normal view, PRO's home (the Agent tab) in the PRO view. */
export function AsterProfileLink() {
  const mode = useProMode();
  const q = useAsterStatus({ enabled: mode === "normal" || mode === "pro" });
  if (mode !== "normal" && mode !== "pro") return null;
  const { sub } = entryLine(q.data);
  return (
    <Link href={mode === "pro" ? PRO_HOME : PRO_PAGE} className="flex min-h-14 items-center gap-3 rounded-md px-2.5 py-2 active:bg-surface-raised">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-warning/15 text-warning">
        <Icon icon={CrownIcon} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body-sm font-medium">{t("TradeXai PRO")}</span>
        <span className="block truncate text-label font-normal text-muted-foreground">{sub}</span>
      </span>
      <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100 text-muted-foreground" />
    </Link>
  );
}

/**
 * Home's centrepiece in the PRO view, in place of the in-app agent's circle: XENO PRO, what it's doing, and the Aster balance (the
 * user's own money on Aster, never added to the app's balance). A tap opens PRO in the Agent tab.
 */
export function ProHero() {
  const q = useAsterStatus();
  const s = q.data;
  if (!s) return q.isPending ? <Skeleton className="h-44 rounded-xl" /> : null;
  const state = asterState(s);
  const { sub } = entryLine(s);
  const trading = asterSetup(s).done;
  return (
    <Link href={PRO_HOME} onClick={() => haptic.tap()} className="block transition-transform duration-100 active:scale-[0.99]">
      <Card hero className="p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/12">
            <Image src={xeno} alt="" width={30} height={30} />
          </span>
          <span className="min-w-0 flex-1 text-body font-semibold">XENO PRO</span>
          <span className="rounded-full bg-black/50">
            <Pill tone={state.tone}>{state.label}</Pill>
          </span>
        </div>
        {trading && s.account ? (
          <>
            <div className="mt-4 text-label text-white/85">{t("Aster balance (USDT)")}</div>
            <div className="text-display tabular-nums">{fmt(s.account.equity)}</div>
          </>
        ) : (
          <p className="mt-4 text-body-sm text-white/90">{sub}</p>
        )}
        <span className="mt-4 inline-flex items-center gap-1 text-label font-semibold text-white">
          {t("Open PRO")}
          <Icon icon={ArrowRight01Icon} size={16} className="rtl:-scale-x-100" />
        </span>
      </Card>
    </Link>
  );
}
