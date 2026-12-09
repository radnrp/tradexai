"use client";
import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";
import { PRO_PAGE } from "@/lib/pro";
import { useProMode, useTrader } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { t as tr } from "@/lib/i18n";
import { Trades } from "@/components/statement/trades";
import { AgentCard } from "@/components/trader/agent-card";
import { ProfitShareCard } from "@/components/trader/profit-share-card";
import { profitShareView } from "@/lib/strategy";
import { ProUpgradeCard } from "@/components/pro/pro-offer";
import { AsterExchange } from "@/components/aster/aster-exchange";
import { ProBadge } from "@/components/pro/pro-bits";
import { ProEndedCard } from "@/components/pro/pro-ended";
import { Icon } from "@/components/ui/icon";
import { ErrorState, Page, PageHeader, SectionTitle, Skeleton } from "@/components/ui/primitives";

/**
 * The agent, one of two (guide §1, decided by GET /trader `pro.view` alone). Normal: the in-app agent's card and its trades, with
 * its rules on Agent info, and a way to upgrade while PRO is on at the server. PRO: the PRO page itself (Aster: setup, balance,
 * positions, results), with no in-app controls. Old links to `?tab=exchange` go to the upgrade page in the normal view.
 */
export default function AgentPage() {
  // useSearchParams needs a boundary on a prerendered page
  return (
    <Suspense>
      <Agent />
    </Suspense>
  );
}

function Agent() {
  const router = useRouter();
  const params = useSearchParams();
  const trader = useTrader();
  const mode = useProMode();
  const t = trader.data;
  const share = t ? profitShareView(t) : null;
  const oldExchangeLink = params.get("tab") === "exchange";
  useEffect(() => {
    if (oldExchangeLink && mode === "normal") router.replace(PRO_PAGE);
  }, [oldExchangeLink, mode, router]);

  if (mode === "pro")
    return (
      <Page>
        <PageHeader title={tr("Agent")} action={<ProBadge className="h-7 px-3 text-label" />} />
        <AsterExchange />
      </Page>
    );

  return (
    <Page>
      <PageHeader
        title={tr("Agent")}
        action={
          t && (
            // its own page (rules, costs, protection, tutorial and calculator)
            <Link
              href="/agents/info"
              onClick={() => haptic.tap()}
              className="hit-area inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-raised px-3.5 text-label font-semibold text-foreground"
            >
              <Icon icon={InformationCircleIcon} size={16} />
              {tr("Agent info")}
            </Link>
          )
        }
      />

      {t && <ProEndedCard t={t} className="mb-3" />}
      {trader.isPending ? <Skeleton className="h-96 rounded-lg" /> : !t ? <ErrorState error={trader.error} onRetry={() => trader.refetch()} /> : <AgentCard t={t} />}
      {/* the platform's share of the profit above, one row (real funds only; the details open from it) */}
      {share && <ProfitShareCard v={share} className="mt-3" />}
      {/* the way to PRO, only while it's on at the server */}
      <ProUpgradeCard className="mt-3" />

      <SectionTitle>{tr("Trades")}</SectionTitle>
      {/* the list brings its own top margin for the Statement page */}
      <div className="[&>div]:mt-0">
        <Trades range="all" showAgent={false} showResult={false} />
      </div>
    </Page>
  );
}
