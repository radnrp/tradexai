"use client";
import Link from "next/link";
import { ArrowDown02Icon, ArrowRight01Icon, CrownIcon, DashboardSpeed01Icon, Wallet01Icon } from "@hugeicons/core-free-icons";
import { riskTierLabel } from "@/lib/pro";
import { useTrader } from "@/lib/queries";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { useOpenDeposit } from "@/components/deposit/deposit-sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Amount, Card } from "@/components/ui/primitives";

/** The small PRO mark: beside the name on Home and in the Agent tab's header while the PRO view is on. */
export function ProBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-warning/15 px-2 text-caption font-bold text-warning ${className}`}>
      <Icon icon={CrownIcon} size={12} />
      PRO
    </span>
  );
}

/** The current risk level as one row; the tiers, their backtest and the choice are on their own page. */
export function RiskRow({ tier, className = "" }: { tier: string | null | undefined; className?: string }) {
  return (
    <Card className={`p-0 ${className}`}>
      <Link href="/aster/risk" onClick={() => haptic.tap()} className="flex min-h-14 items-center gap-3 px-4 py-3 active:opacity-80">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-warning/12 text-warning">
          <Icon icon={DashboardSpeed01Icon} size={18} />
        </span>
        <span className="min-w-0 flex-1 text-body-sm font-semibold">{t("Risk level")}</span>
        <span className="shrink-0 text-body-sm text-muted-foreground">{t(riskTierLabel(tier))}</span>
        <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100 shrink-0 text-muted-foreground" />
      </Link>
    </Card>
  );
}

/** The user's TradeXai balance, which pays for a plan, with Deposit beside it: on the plans and wherever a plan is bought. */
export function BalanceRow({ className = "" }: { className?: string }) {
  const q = useTrader();
  const openDeposit = useOpenDeposit();
  const balance = q.data?.balances.nonTrialEquity;
  return (
    <Card className={`flex items-center gap-3 p-3.5 ${className}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
        <Icon icon={Wallet01Icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-muted-foreground">{t("TradeXai balance")}</span>
        {balance == null ? <span className="block text-body font-semibold text-muted-foreground">—</span> : <Amount value={balance} unit="USDT" className="block text-body font-semibold" />}
      </span>
      <Button
        size="sm"
        variant="secondary"
        icon={<Icon icon={ArrowDown02Icon} size={16} />}
        onClick={() => {
          haptic.tap();
          openDeposit();
        }}
      >
        {t("Deposit")}
      </Button>
    </Card>
  );
}
