"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown02Icon, ArrowRight01Icon, ArrowUp02Icon, CustomerSupportIcon, GiftIcon, Invoice03Icon, Notification03Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import { telegramUser } from "@/lib/api/session";
import type { Trader } from "@/lib/api/types";
import { SUPPORT_URL } from "@/lib/env";
import { fmt } from "@/lib/money";
import { qk, useAfterTrader, useLedgerSync, useProMode, useStatement, useTrader } from "@/lib/queries";
import { roiText, supportHref, trialCard, trialProfitLock } from "@/lib/trader";
import { profitShareView, type ProfitShareView } from "@/lib/strategy";
import { haptic, openExternal } from "@/lib/telegram";
import { t as tr } from "@/lib/i18n";
import { ActivityItem } from "@/components/activity-item";
import { toneCls } from "@/components/agents/shared";
import { useOpenDeposit } from "@/components/deposit/deposit-sheet";
import { useOpenWithdraw } from "@/components/withdraw/withdraw-sheet";
import { useSession } from "@/components/shell/boot-gate";
import { OnboardingCard } from "@/components/trader/account-cards";
import { AgentOrb } from "@/components/trader/agent-orb";
import { AgentTour } from "@/components/trader/agent-tour";
import { CampaignTutorialDialog } from "@/components/trader/campaign-tutorial";
import { NextStepCard } from "@/components/trader/next-step";
import { ProfitShareCard } from "@/components/trader/profit-share-card";
import { TrialCard } from "@/components/trader/trial-card";
import { TrialProfitCard } from "@/components/trader/trial-profit-card";
import { CalculatorButton, CalculatorDialog } from "@/components/trader/calculator";
import { ShareButton } from "@/components/share/share-button";
import { ProHero } from "@/components/aster/aster-entry";
import { ProOfferBar, ProUpgradeCard } from "@/components/pro/pro-offer";
import { ProOfferPopup } from "@/components/pro/pro-launch";
import { ProBadge } from "@/components/pro/pro-bits";
import { ProEndedCard } from "@/components/pro/pro-ended";
import { DocLinks } from "@/components/docs/doc-links";
import { useProfitBubbles } from "@/components/trader/profit-events";
import { WelcomeDialog } from "@/components/trader/welcome-dialog";
import { PnlAmount } from "@/components/trading/pnl";
import { Icon } from "@/components/ui/icon";
import { Card, EmptyState, ErrorState, ListSkeleton, Page, SectionTitle, Skeleton } from "@/components/ui/primitives";

/**
 * Home is the agent: setup on top until it's done, the live circle, then what matters most (warnings, value, P&L), money
 * actions and the one next step, then everything else below.
 */
export default function Dashboard() {
  const { user } = useSession();
  const trader = useTrader();
  // the agent's numbers go first; the rest would only queue ahead of them on the server
  const after = useAfterTrader();
  const { bubbles, done } = useProfitBubbles(after);
  const activity = useQuery({ queryKey: qk.activity(), queryFn: () => API.activity({ page: 1 }), enabled: after });
  const [tour, setTour] = useState(false);
  // the welcome dialog goes first; once it led to the deposit sheet, the deposit tutorial waits for another open
  const [welcome, setWelcome] = useState<"pending" | "closed" | "deposit">("pending");
  const router = useRouter();
  const t = trader.data;
  // a trade opening/closing, funding settling, the migration or the trial finishing moves the balance: reread the ledger from the server
  useLedgerSync(
    t ? `${t.status}:${t.pauseReason}:${t.migrationState}:${t.quota.openPositions}:${t.valuation.fundingPendingPositions ?? ""}:${t.pnl.realizedNet}:${t.trial?.status ?? ""}` : null,
  );
  // its "real funds" button replaces the bottom banner for that step, so the same action never shows twice
  const trial = t ? trialCard(t.trial, t.engagement.recommendedCta) : null;
  // trial profit waiting for real deposits, or in its 7-day hold after them (the server stops offering a deposit then, but the card
  // stays to say when it unlocks); its button only when a deposit is the server's next step, so a payment under way comes first
  const lock = t ? trialProfitLock(t.trialProfitProtection) : null;
  const profitLock = lock && (lock.state === "holding" || t?.engagement.trialProfitCta?.eligible !== false) ? lock : null;
  const profitFund = profitLock?.state === "needs_deposit" && t?.engagement.recommendedCta.code === "fund_to_unlock_trial_profit";
  // a real account's profit share (contract 2026-11-11), one line here; never on the trial
  const share = t ? profitShareView(t) : null;
  // TradeXai PRO (guide §1): the PRO view puts PRO's card where the in-app agent's circle is, and a badge by the name
  const pro = useProMode() === "pro";
  // with PRO (its view, or a plan running) the trial and its held-back profit aren't shown on Home
  const noTrial = pro || !!t?.pro?.active;

  return (
    <Page>
      {/* TradeXai PRO's offer, at the top of Home only; it scrolls away with the page */}
      <ProOfferBar />
      <TopBar name={user.name} supportUrl={t?.depositUi?.supportUrl} pro={pro} />

      {trader.isPending ? (
        <div className="flex flex-col items-center gap-3 py-1" aria-busy aria-label={tr("Loading your agent")}>
          <Skeleton className="size-63 rounded-full" />
          <Skeleton className="h-4 w-44" />
        </div>
      ) : !t ? (
        <ErrorState error={trader.error} onRetry={() => trader.refetch()} />
      ) : (
        <>
          {/* only until setup is done, so it's the first thing a new user sees */}
          <OnboardingCard t={t} onTutorial={() => setTour(true)} className="mb-3" />
          {/* PRO ended: renew, or carry on with the in-app agent */}
          <ProEndedCard t={t} className="mb-4" />
          {pro ? <ProHero /> : <AgentOrb t={t} bubbles={bubbles} onBubbleDone={done} />}
          {trial && !noTrial && <TrialCard t={t} view={trial} className="mt-4" />}
          {/* the way to PRO, right under the trial */}
          <ProUpgradeCard className="mt-4" />
          {/* trial profit held back, on its own card above the numbers */}
          {profitLock && !noTrial && <TrialProfitCard lock={profitLock} fund={profitFund} className="mt-4" />}
          {/* balance, the four figures and the profit share in one box */}
          <AgentSummary t={t} share={share} />
          {/* the money actions, under the numbers and the profit share */}
          <QuickActions />
          {!trial?.cta && !profitFund && (
            <div className="mt-3">
              <NextStepCard cta={t.engagement.recommendedCta} userId={user.id} />
            </div>
          )}
          <WelcomeDialog t={t} userId={user.id} onTutorial={() => setTour(true)} onDone={setWelcome} />
          <AgentTour open={tour} t={t} onClose={() => setTour(false)} />
          {welcome !== "deposit" && <CampaignTutorialDialog userId={user.id} enabled={after} blocked={welcome === "pending" || tour} />}
          {/* PRO's launch offer, once a day, after the welcome, the tour and the tutorial (it never opens over another dialog) */}
          <ProOfferPopup blocked={welcome === "pending" || tour} onOpenPro={(href) => router.push(href)} />
        </>
      )}

      <SectionTitle href="/activity">{tr("Recent activity")}</SectionTitle>
      {activity.isPending ? (
        <ListSkeleton rows={3} />
      ) : activity.isError ? (
        <ErrorState error={activity.error} onRetry={() => activity.refetch()} />
      ) : activity.data.items.length ? (
        <Card className="divide-y divide-border px-4">
          {activity.data.items.slice(0, 3).map((j) => (
            <ActivityItem key={j.id} j={j} names={t ? { [t.instanceId]: tr("Agent") } : {}} />
          ))}
        </Card>
      ) : (
        <EmptyState icon={<Icon icon={Invoice03Icon} size={28} />} title={tr("No activity yet")} />
      )}

      <DocLinks className="mt-8" />
    </Page>
  );
}

function TopBar({ name, supportUrl, pro }: { name: string; supportUrl?: string | null; pro: boolean }) {
  const photo = telegramUser()?.photo_url;
  const support = supportHref(supportUrl, SUPPORT_URL);
  return (
    <header className="flex items-center justify-between gap-3 pb-2 pt-4">
      <Link href="/profile" className="flex min-w-0 items-center gap-3" aria-label={tr("Profile")}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="size-10 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-raised text-body font-semibold">{name.slice(0, 1).toUpperCase()}</span>
        )}
        <div className="flex min-w-0 items-center gap-0.5 text-body font-semibold">
          <span className="truncate">{name}</span>
          {pro && <ProBadge className="ms-1.5" />}
          <Icon icon={ArrowRight01Icon} size={16} className="rtl:-scale-x-100 shrink-0 text-muted-foreground" />
        </div>
      </Link>
      <div className="flex shrink-0 gap-2">
        <Link href="/activity" aria-label={tr("Activity")} className="grid size-11 place-items-center rounded-full bg-surface-raised transition-transform duration-100 active:scale-95">
          <Icon icon={Notification03Icon} />
        </Link>
        {support && (
          <button
            type="button"
            aria-label={tr("Support")}
            onClick={() => {
              haptic.tap();
              openExternal(support);
            }}
            className="grid size-11 place-items-center rounded-full bg-surface-raised transition-transform duration-100 active:scale-95"
          >
            <Icon icon={CustomerSupportIcon} />
          </button>
        )}
      </div>
    </header>
  );
}

/** Shown only while the server says it's a good time to ask (engagement.feedbackCta). */
/** Deposit, Withdraw and Invite as three round buttons under the circle. */
function QuickActions() {
  const openDeposit = useOpenDeposit();
  const openWithdraw = useOpenWithdraw();
  const cls = "group flex flex-col items-center gap-1.5 text-label text-foreground";
  const dot = "grid size-12 place-items-center rounded-full transition-transform duration-100 group-active:scale-95";
  return (
    <nav className="mt-5 grid grid-cols-3 gap-2" aria-label={tr("Quick actions")}>
      <button
        type="button"
        className={cls}
        onClick={() => {
          haptic.tap();
          openDeposit();
        }}
      >
        <span className={`${dot} bg-primary text-primary-foreground`}>
          <Icon icon={ArrowDown02Icon} size={22} />
        </span>
        {tr("Deposit")}
      </button>
      <button
        type="button"
        className={cls}
        onClick={() => {
          haptic.tap();
          openWithdraw();
        }}
      >
        <span className={`${dot} bg-surface-raised`}>
          <Icon icon={ArrowUp02Icon} size={22} />
        </span>
        {tr("Withdraw")}
      </button>
      <Link href="/referrals" onClick={() => haptic.tap()} className={cls}>
        <span className={`${dot} bg-surface-raised`}>
          <Icon icon={GiftIcon} size={22} />
        </span>
        {tr("Invite")}
      </Link>
    </nav>
  );
}

/**
 * The critical numbers in one box under the circle: the account balance (without the Trial grant, the same figure as Wallet's) with
 * the scenario calculator and sharing beside it; then four tiles: settled P&L with its ROI (one basis, all time), open P&L (never
 * added into the ROI), what can be withdrawn and the win rate; then the profit share row on a real account. An unknown value reads
 * Pending or a dash rather than zero. Both P&Ls are personal: losses the Trial grant covered are left out; win rate stays the actual one.
 */
function AgentSummary({ t, share }: { t: Trader; share: ProfitShareView | null }) {
  const st = useStatement("all", t.instanceId);
  const wr = st.data?.observedWinrate;
  const p = t.performance;
  const balance = t.balances.nonTrialEquity;
  const [calc, setCalc] = useState(false);

  return (
    <Card className="mt-4 p-4">
      {/* the production layout: balance at the start, realized P&L and the two tools at the end, three figures under a line */}
      <div className="flex items-end justify-between gap-3 rtl:flex-wrap">
        <div className="min-w-0">
          <div className="text-caption text-muted-foreground">{tr("Account balance (USDT)")}</div>
          <div className={`text-display tabular-nums ${balance == null ? "text-muted-foreground" : ""}`}>{balance == null ? "—" : fmt(balance)}</div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="text-end">
            <div className="text-caption text-muted-foreground">{tr("Realized PnL (USDT)")}</div>
            <div className={`text-h2 tabular-nums ${toneCls(p.netPnl)}`}>
              <bdi>{fmt(p.netPnl, 2, { sign: true })}</bdi>
            </div>
            <div className={`text-caption font-semibold tabular-nums ${p.status === "available" ? toneCls(p.roiPercent) : "text-muted-foreground"}`}>
              {p.status === "funding_pending"
                ? tr("Funding pending")
                : // with Aster trades in it the ROI is an estimate (guide §5): Aster's capital is worked out from its balance
                  tr(p.venues ? "≈{roi} ROI" : "{roi} ROI", { roi: roiText(p.roiPercent) })}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <CalculatorButton onClick={() => setCalc(true)} />
            <ShareButton subject={() => ({ kind: "account" })} />
          </div>
        </div>
      </div>
      {balance == null && <p className="mt-1 text-caption text-muted-foreground">{tr("Updating…")}</p>}

      <dl className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border pt-3 text-center">
        <div className="px-1">
          <dt className="text-caption text-muted-foreground">{tr("Withdrawable")}</dt>
          <dd className="mt-0.5 truncate text-body-sm font-semibold tabular-nums">{fmt(t.withdrawable)}</dd>
        </div>
        <div className="px-1">
          <dt className="text-caption text-muted-foreground">{tr("Open PnL")}</dt>
          <dd className="mt-0.5 truncate text-body-sm font-semibold">
            <PnlAmount value={t.pnl.unrealizedNetEstimate} />
          </dd>
        </div>
        <div className="px-1">
          <dt className="text-caption text-muted-foreground">{st.data ? tr("Win rate ({n})", { n: st.data.realized.closed_trades }) : tr("Win rate")}</dt>
          <dd className="mt-0.5 text-body-sm font-semibold tabular-nums">{wr == null ? "—" : `${Number(wr).toFixed(0)}%`}</dd>
        </div>
      </dl>

      {/* TradeXai PRO: the user's own Aster account, beside the app's balance and never added to it (guide §5) */}
      {t.balances.aster && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-surface-raised/60 px-3.5 py-3">
          <span className="flex min-w-0 items-center gap-2 text-label text-muted-foreground">
            <ProBadge />
            <span className="truncate">{tr("Aster balance (USDT)")}</span>
          </span>
          <span className="shrink-0 text-body-sm font-semibold tabular-nums">{fmt(t.balances.aster.equity)}</span>
        </div>
      )}
      {/* the platform's share, inside the same box (real funds only) */}
      {share && <ProfitShareCard v={share} embedded className="mt-4" />}
      <CalculatorDialog open={calc} onClose={() => setCalc(false)} balance={balance} />
    </Card>
  );
}

