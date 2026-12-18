"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AiBrain01Icon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ChartUpIcon,
  CheckmarkCircle02Icon,
  DashboardSquare01Icon,
  LockKeyIcon,
  SecurityCheckIcon,
  Shield01Icon,
  TelegramIcon,
} from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterStatus } from "@/lib/api/types";
import { ApiError } from "@/lib/api/session";
import { ASTER_TAB, asterError, daysLeft, planProfitLock, planShortfall, planViews, shortPrice, type PlanView } from "@/lib/aster";
import { fmtDateUtc } from "@/lib/format";
import { t, type Key } from "@/lib/i18n";
import { describeError } from "@/lib/labels";
import { ceilTo, cmp, fmt, sub } from "@/lib/money";
import { qk, useInvalidateLedger, useTrader } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { trackPage } from "@/lib/track";
import { usePendingAction } from "@/lib/use-pending-action";
import { useOpenDeposit } from "@/components/deposit/deposit-sheet";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Card, EmptyState, ErrorState, Notice, Pill, SectionTitle, Skeleton } from "@/components/ui/primitives";
import { monthsLabel, PlanCard, toneFor } from "./aster-plan-option";
import { BalanceRow } from "@/components/pro/pro-bits";
import { ProfitLockNote } from "@/components/pro/profit-lock-note";

type Problem = { title: string; detail?: string; deposit?: string };

/**
 * What every plan includes, one line each, from the Aster engine's own rules (api src/aster/engine*.ts, trading/xeno-v2.ts): hourly
 * breakout entries long and short, a reduce-only stop on Aster for every position (closed if one can't be placed), a trailing stop and
 * a 72-hour limit, at most 6 open positions and one per coin, no new entries after a 10% loss from the day's start, a trade-only key
 * bound to TradeXai's IP, and the bot's Telegram notices. `more` opens under a "Details" button. Keep in step with the engine.
 */
const FEATURES: { icon: typeof AiBrain01Icon; tone: string; title: Key; more?: Key }[] = [
  {
    icon: AiBrain01Icon,
    tone: "bg-primary/12 text-primary",
    title: "24/7 automatic trading",
    more: "XENO checks the market every hour and opens a long or short trade when a quiet market starts to break out.",
  },
  {
    icon: Shield01Icon,
    tone: "bg-info/14 text-info",
    title: "Stop loss on every trade",
    more: "It's placed on Aster itself, so it protects the trade even if the connection drops. If it can't be placed, the trade is closed.",
  },
  {
    icon: ChartUpIcon,
    tone: "bg-primary/12 text-primary",
    title: "Trailing stop, 72 hours max",
    more: "When the price moves your way, the stop moves with it to keep the profit. Every trade closes within 72 hours at most.",
  },
  {
    icon: SecurityCheckIcon,
    tone: "bg-warning/12 text-warning",
    title: "Risk limits",
    more: "A small, fixed risk on each trade; at most 6 trades at once and one per coin; no new trades for the rest of the day after a 10% loss.",
  },
  {
    icon: LockKeyIcon,
    tone: "bg-info/14 text-info",
    title: "Your money stays yours",
    more: "Funds stay in your Aster account. XENO's key can only trade, can't withdraw and works only from TradeXai's server.",
  },
  {
    icon: TelegramIcon,
    tone: "bg-info/14 text-info",
    title: "Telegram alerts",
    more: "A message when a trade opens or closes, when your Aster balance runs low and 3 days before your plan ends.",
  },
  { icon: DashboardSquare01Icon, tone: "bg-primary/12 text-primary", title: "Pause or disconnect any time" },
];


/**
 * Buying a plan. Plans come from the server (never fixed here) and are paid from the user's in-app balance. One Idempotency-Key per
 * tap; an uncertain answer (network, 5xx) keeps that key, so paying again for the same plan can't buy it twice. No refunds, so a
 * confirm comes first. Buying with a plan still running adds the time after it. While the TradeXai fee is 0 nothing here mentions a
 * trade fee. Layout (UI rules §6): what a plan is and its best price first, the plans, what every plan includes, how it's paid,
 * questions, and a checkout bar that keeps the choice and Pay in reach; a purchase error sits in that bar above Pay.
 */
export function AsterPlans({ s }: { s: AsterStatus }) {
  const router = useRouter();
  const qc = useQueryClient();
  const invalidateLedger = useInvalidateLedger();
  const openDeposit = useOpenDeposit();
  const plans = useQuery({ queryKey: qk.asterPlans, queryFn: API.asterPlans });
  // the user's TradeXai balance, which pays for the plan
  const trader = useTrader().data;
  const balance = trader?.balances.nonTrialEquity ?? null;
  const { pending, run } = usePendingAction<{ planId: string }>("aster-subscribe");
  const [selected, setSelected] = useState<string | null>(() => {
    if (pending?.body.planId) return pending.body.planId;
    return typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("plan");
  });
  const [confirm, setConfirm] = useState(false);
  const [barHeight, setBarHeight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // with a plan running, the page shows that plan; the plans to buy open only to extend it (an Extend link, or a purchase pending)
  const [extend, setExtend] = useState(() => !!pending || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("extend") === "1"));
  const buying = !s.subscription || extend;

  const views = plans.data ? planViews(plans.data.items) : [];
  // never chosen for the user: only the one opened from the hub, or a purchase still pending
  const chosen = views.find((v) => v.plan.id === selected) ?? null;
  // the trial profit this plan locks (a renewal carries the lock on to the new end)
  const lock = planProfitLock(chosen?.plan);
  const connected = s.connection && ["connected", "approving"].includes(s.connection.status);

  async function buy(v: PlanView) {
    setBusy(true);
    setProblem(null);
    try {
      const r = await run({ planId: v.plan.id }, (b, key) => API.asterSubscribe(b.planId, key, v.plan.price));
      haptic.success();
      setConfirm(false);
      // the final locked amount is the purchase's own answer
      const locked = planProfitLock(r);
      toast.success(t("Plan active until {date}", { date: fmtDateUtc(r.subscription.expiresAt) }), {
        description: locked ? t("{amount} USDT of your trial profit is locked until {until}.", { amount: fmt(locked.amount), until: fmtDateUtc(locked.until) }) : undefined,
      });
      // the price left the in-app balance, and GET /trader now says pro.view "pro" (guide §4): read it before moving on, so the
      // app switches to PRO on arrival
      void invalidateLedger();
      await Promise.all([qc.invalidateQueries({ queryKey: ["aster"] }), qc.invalidateQueries({ queryKey: qk.trader })]);
      // PRO's order (2026-12-09): the plan first, then straight on to connecting Aster; already connected, back to PRO
      router.replace(connected ? ASTER_TAB : "/aster/connect");
    } catch (e) {
      haptic.error();
      setConfirm(false);
      const a = asterError(e, "subscribe");
      if (a?.action === "reload_plans") void plans.refetch();
      if (a) {
        const deposit = a.action === "deposit" && a.price && a.spendable && cmp(a.price, a.spendable) > 0 ? ceilTo(sub(a.price, a.spendable), 2) : undefined;
        setProblem({ title: a.title, detail: a.detail, deposit });
        // the usable balance falls short (money in open trades, a share owed): the deposit sheet opens with what's missing
        if (deposit) openDeposit(undefined, deposit);
      }
      else if (e instanceof ApiError && e.uncertain)
        setProblem({ title: t("We couldn't confirm the purchase"), detail: t("Tap Pay again for the same plan: the same request is sent, so you won't be charged twice.") });
      else setProblem(describeError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!buying)
    return (
      <>
        <ActivePlan s={s} onExtend={() => setExtend(true)} />
        <SectionTitle>{t("In your plan")}</SectionTitle>
        <Card className="divide-y divide-border px-4">
          {FEATURES.map((f) => (
            <Feature key={f.title} f={f} />
          ))}
        </Card>
        <SectionTitle>{t("FAQ")}</SectionTitle>
        <Card className="divide-y divide-border px-4">
          <Faq q="What happens when my plan ends?" a="XENO opens no new trades; open ones are still managed until they close. Buying again adds the time to the end." />
          <Faq q="Is profit guaranteed?" a="No. Futures trading can lose money. XENO limits the risk on each trade but can't remove it." />
        </Card>
      </>
    );

  return (
    <>
      {s.subscription && (
        <div className="mt-3">
          <Notice tone="info">{t("Your plan runs until {date}. A new plan is added after it ends.", { date: fmtDateUtc(s.subscription.expiresAt) })}</Notice>
        </div>
      )}
      {pending && !problem && (
        <div className="mt-3">
          <Notice tone="warn" title={t("Your last purchase wasn't confirmed")}>
            {t("Pay again for the same plan to finish it safely: you won't be charged twice.")}
          </Notice>
        </div>
      )}

      <SectionTitle>{t("Choose your plan")}</SectionTitle>
      <p className="-mt-1 mb-3 px-1 text-body-sm text-muted-foreground">{t("Choose a plan, upgrade to PRO and unlock everything it offers.")}</p>
      {/* what pays for the plan, with Deposit right there */}
      <BalanceRow className="mb-2" />
      {plans.isPending ? (
        <div className="flex flex-col gap-4" aria-busy>
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      ) : !plans.data ? (
        <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
      ) : !views.length ? (
        <EmptyState icon={<Icon icon={CheckmarkCircle02Icon} size={28} />} title={t("No plans available right now")} body={t("Try again a little later.")} />
      ) : (
        <div role="radiogroup" aria-label={t("Plans")} className="flex flex-col gap-4 pt-3">
          {views.map((v, i) => (
            <PlanCard
              key={v.plan.id}
              v={v}
              tone={toneFor(v, i)}
              checked={v.plan.id === chosen?.plan.id}
              onSelect={() => {
                haptic.select();
                trackPage("pro_plan_selected");
                setSelected(v.plan.id);
                setProblem(null);
              }}
            />
          ))}
        </div>
      )}

      <SectionTitle>{t("In every plan")}</SectionTitle>
      <Card className="divide-y divide-border px-4">
        {FEATURES.map((f) => (
          <Feature key={f.title} f={f} />
        ))}
      </Card>

      <SectionTitle>{t("FAQ")}</SectionTitle>
      <Card className="divide-y divide-border px-4">
        <Faq q="When does my plan start?" a="Right when you buy it, or when your current plan ends. Connect and fund Aster first so no time goes unused." />
        <Faq q="Which balance is it paid from?" a="From your TradeXai balance. The Trial grant can't be used." />
        <Faq q="Can I get a refund?" a="No. Purchases can't be refunded, so pick the length before you pay." />
        <Faq q="What happens when my plan ends?" a="XENO opens no new trades; open ones are still managed until they close. Buying again adds the time to the end." />
        <Faq q="Is profit guaranteed?" a="No. Futures trading can lose money. XENO limits the risk on each trade but can't remove it." />
      </Card>

      {/* room for the checkout bar */}
      <div style={{ height: barHeight ? barHeight + 16 : 112 }} aria-hidden />

      <CheckoutBar
        onHeight={setBarHeight}
        top={
          problem && (
            <div role="alert" aria-live="assertive" className="mb-3 rounded-md bg-destructive/10 p-3">
              <div className="text-body-sm font-semibold text-destructive">{problem.title}</div>
              {problem.detail && <div className="mt-1 text-label [unicode-bidi:plaintext]">{problem.detail}</div>}
              {problem.deposit && (
                <div className="mt-2.5">
                  <Button size="sm" icon={<Icon icon={ArrowDown02Icon} size={16} />} onClick={() => openDeposit(undefined, problem.deposit)}>
                    {t("Deposit")}
                  </Button>
                </div>
              )}
            </div>
          )
        }
      >
        <div className="min-w-0 flex-1">
          {chosen ? (
            <>
              <div className="truncate text-label text-muted-foreground">{t("{months} plan", { months: monthsLabel(chosen.plan.months) })}</div>
              <div className="text-h2 tabular-nums" dir="ltr">
                {shortPrice(chosen.plan.price)} <span className="text-label font-medium opacity-70">USDT</span>
              </div>
            </>
          ) : (
            <div className="text-body-sm text-muted-foreground">{t("Choose a plan to continue")}</div>
          )}
        </div>
        {/* one primary at a time: connecting, or depositing the shortfall, comes before paying */}
        <Button
          size="lg"
          className="shrink-0"
          variant={chosen && !problem?.deposit ? "primary" : "secondary"}
          disabled={!chosen}
          loading={busy}
          onClick={() => {
            if (!chosen) return;
            // not enough to spend on the TradeXai balance: straight to a deposit of what's missing, never a purchase that's bound to
            // fail. Not for a purchase still unconfirmed: it may have gone through, and paying again is what settles it
            const short = pending?.body.planId === chosen.plan.id ? null : planShortfall(chosen.plan.price, balance, trader?.trialProfitProtection);
            if (short) {
              haptic.tap();
              if (short.locked) toast.info(t("Your usable balance is {spendable} USDT. This plan needs {price} USDT.", { spendable: fmt(short.usable), price: shortPrice(chosen.plan.price) }));
              openDeposit(undefined, short.amount);
              return;
            }
            // the trial profit it locks moves with trades: read it again for the confirm
            void plans.refetch();
            setConfirm(true);
          }}
        >
          {t("Pay")}
        </Button>
      </CheckoutBar>

      {chosen && (
        <ConfirmDialog
          open={confirm}
          onClose={() => setConfirm(false)}
          title={t("Buy the {months} plan?", { months: monthsLabel(chosen.plan.months) })}
          description={
            <>
              <p>{t("{price} USDT is paid from your TradeXai balance.", { price: shortPrice(chosen.plan.price) })}</p>
              <p>{s.subscription ? t("It's added after your current plan ends on {date}.", { date: fmtDateUtc(s.subscription.expiresAt) }) : t("It starts now.")}</p>
              {/* PRO's order (2026-12-09): buy first, then connect Aster */}
              {!connected && <p>{t("Next, connect your Aster account.")}</p>}
              {/* guide §4: said before paying, the first time */}
              {!s.subscription && (
                <p>
                  {lock
                    ? t("The in-app agent stops opening new trades. Its open trades are still managed.")
                    : t("The in-app agent stops opening new trades. Its open trades are still managed, and your balance stays withdrawable.")}
                </p>
              )}
              {/* guide 2026-12-14: read before paying, on a renewal too */}
              <ProfitLockNote lock={lock} />
            </>
          }
          confirmLabel={t("Pay {price} USDT", { price: shortPrice(chosen.plan.price) })}
          confirmVariant="primary"
          busy={busy}
          onConfirm={() => void buy(chosen)}
        />
      )}
    </>
  );
}

/**
 * The plan that's running, instead of plans to buy: until when, how many days are left, and Extend (secondary; primary once it ends
 * within 3 days, when the server warns). The server says only when it ends, not its length or start.
 */
function ActivePlan({ s, onExtend }: { s: AsterStatus; onExtend: () => void }) {
  const sub = s.subscription!;
  const [now] = useState(() => Date.now());
  const days = daysLeft(sub.expiresAt, now);
  const ending = s.warnings.includes("subscription_expiring");
  return (
    <>
      <Card hero className="mt-2 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-label font-semibold text-white">{t("Your plan")}</span>
          <span className="rounded-full bg-black/50">
            <Pill tone={ending ? "pending" : "ok"}>{ending ? t("Ending soon") : t("Active")}</Pill>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-display tabular-nums">{days}</span>
          <span className="text-body text-white">{t("days left")}</span>
        </div>
        <p className="mt-1 text-body-sm text-white">{t("Active until {date}", { date: fmtDateUtc(sub.expiresAt) })}</p>
      </Card>
      <div className="mt-3">
        <Button block size="lg" variant={ending ? "primary" : "secondary"} onClick={onExtend}>
          {t("Extend plan")}
        </Button>
        <p className="mt-2 px-1 text-center text-label font-normal text-muted-foreground">{t("The new time is added after this plan ends.")}</p>
      </div>
    </>
  );
}

/** One line per feature; one that needs more opens its explanation under a "Details" button. */
function Feature({ f }: { f: (typeof FEATURES)[number] }) {
  const row = (
    <>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full ${f.tone}`}>
        <Icon icon={f.icon} size={18} />
      </span>
      <span className="min-w-0 flex-1 truncate text-body-sm font-medium">{t(f.title)}</span>
    </>
  );
  if (!f.more) return <div className="flex min-h-14 items-center gap-3 py-2">{row}</div>;
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
        {row}
        <span className="flex shrink-0 items-center gap-0.5 text-label text-muted-foreground">
          {t("Details")}
          <Icon icon={ArrowDown01Icon} size={14} className="transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <p className="pb-3 ps-12 text-body-sm text-muted-foreground">{t(f.more)}</p>
    </details>
  );
}

/**
 * The plan and Pay, always in reach: frosted glass over the page (near-solid where the browser can't blur). Rendered on <body>, out
 * of the page's animated <main>, so nothing on the page can paint over it. `top` (the purchase error) sits in the bar right above Pay,
 * so what happened after tapping Pay is never out of sight.
 */
function CheckoutBar({ top, children, onHeight }: { top?: React.ReactNode; children: React.ReactNode; onHeight?: (px: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const server = typeof document === "undefined";
  useEffect(() => {
    const el = ref.current;
    if (!el || !onHeight) return;
    const report = () => onHeight(Math.ceil(el.getBoundingClientRect().height));
    report();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeight, server]);
  if (server) return null;
  return createPortal(
    <div ref={ref} className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-background/95 shadow-[0_-12px_32px_-16px_rgb(0_0_0/0.7)] backdrop-blur-xl backdrop-saturate-150 supports-[backdrop-filter:blur(0)]:bg-background/80">
      <div className="mx-auto w-full max-w-150 px-4 py-3 min-[390px]:px-5">
        {top}
        <div className="flex items-center gap-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function Faq({ q, a }: { q: Key; a: Key }) {
  return (
    <details className="group py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-body-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{t(q)}</span>
        <Icon icon={ArrowDown01Icon} size={18} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <p className="pb-3 text-body-sm text-muted-foreground">{t(a)}</p>
    </details>
  );
}
