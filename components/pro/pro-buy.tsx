"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API } from "@/lib/api/client";
import { ApiError } from "@/lib/api/session";
import type { AsterStatus } from "@/lib/api/types";
import { ASTER_TAB, asterError, planProfitLock, planShortfall, planViews, shortPrice, type PlanView } from "@/lib/aster";
import { fmtDateUtc } from "@/lib/format";
import { t } from "@/lib/i18n";
import { describeError } from "@/lib/labels";
import { ceilTo, cmp, fmt, sub } from "@/lib/money";
import { qk, useInvalidateLedger, useTrader } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { trackPage } from "@/lib/track";
import { usePendingAction } from "@/lib/use-pending-action";
import { useOpenDeposit } from "@/components/deposit/deposit-sheet";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Amount, Notice, Skeleton } from "@/components/ui/primitives";
import { monthsLabel, PlanCard, toneFor } from "@/components/aster/aster-plan-option";
import { GOLD } from "./pro-showcase";
import { ProfitLockNote } from "./profit-lock-note";

/**
 * Buying PRO on its own page (decision 2026-12-09): the plans one under the other with the TradeXai balance above them, and each
 * card's Select buys it. Short of money, Select opens a deposit of what's missing instead; otherwise one confirm (no refunds), then
 * straight on to connecting Aster. The same safety as the plans page: one Idempotency-Key per purchase, kept after an unsure answer
 * (network, 5xx), so tapping again can't buy twice.
 */
export function ProPlanBuy({ s }: { s: AsterStatus }) {
  const router = useRouter();
  const qc = useQueryClient();
  const invalidateLedger = useInvalidateLedger();
  const openDeposit = useOpenDeposit();
  const plans = useQuery({ queryKey: qk.asterPlans, queryFn: API.asterPlans });
  const trader = useTrader().data;
  const balance = trader?.balances.nonTrialEquity ?? null;
  const { pending, run } = usePendingAction<{ planId: string }>("aster-subscribe");
  const [confirm, setConfirm] = useState<PlanView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const connected = s.connection && ["connected", "approving"].includes(s.connection.status);

  function pick(v: PlanView) {
    trackPage("pro_plan_selected");
    // not enough to spend on the TradeXai balance: a deposit of what's missing, never a purchase that's bound to fail. Not for a
    // purchase still unconfirmed: it may have gone through and taken the money, and paying again is what settles it
    const short = pending?.body.planId === v.plan.id ? null : planShortfall(v.plan.price, balance, trader?.trialProfitProtection);
    if (short) {
      if (short.locked) toast.info(t("Your usable balance is {spendable} USDT. This plan needs {price} USDT.", { spendable: fmt(short.usable), price: shortPrice(v.plan.price) }));
      openDeposit(undefined, short.amount);
      return;
    }
    // the trial profit it locks moves with trades: read it again for the confirm
    void plans.refetch();
    setConfirm(v);
  }

  async function buy(v: PlanView) {
    setBusy(v.plan.id);
    try {
      const r = await run({ planId: v.plan.id }, (b, key) => API.asterSubscribe(b.planId, key, v.plan.price));
      haptic.success();
      setConfirm(null);
      // the final locked amount is the purchase's own answer
      const locked = planProfitLock(r);
      toast.success(t("Plan active until {date}", { date: fmtDateUtc(r.subscription.expiresAt) }), {
        description: locked ? t("{amount} USDT of your trial profit is locked until {until}.", { amount: fmt(locked.amount), until: fmtDateUtc(locked.until) }) : undefined,
      });
      // the price left the balance, and GET /trader now says pro.view "pro": read it before moving on
      void invalidateLedger();
      await Promise.all([qc.invalidateQueries({ queryKey: ["aster"] }), qc.invalidateQueries({ queryKey: qk.trader })]);
      router.replace(connected ? ASTER_TAB : "/aster/connect");
    } catch (e) {
      haptic.error();
      setConfirm(null);
      const a = asterError(e, "subscribe");
      if (a?.action === "reload_plans") void plans.refetch();
      if (a) {
        toast.error(a.title, { description: a.detail });
        // the usable balance falls short (money in open trades, a share owed): the deposit opens with what's missing
        if (a.action === "deposit" && a.price && a.spendable && cmp(a.price, a.spendable) > 0) openDeposit(undefined, ceilTo(sub(a.price, a.spendable), 2));
      } else if (e instanceof ApiError && e.uncertain)
        toast.error(t("We couldn't confirm the purchase"), { description: t("Tap Pay again for the same plan: the same request is sent, so you won't be charged twice.") });
      else {
        const d = describeError(e);
        toast.error(d.title, { description: d.detail });
      }
    } finally {
      setBusy(null);
    }
  }

  if (plans.isPending)
    return (
      <div className="flex flex-col gap-4" aria-busy>
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
    );
  if (!plans.data?.items.length) return null;
  const views = planViews(plans.data.items);
  // this plan's own lock, from the latest read
  const lock = confirm ? planProfitLock(views.find((v) => v.plan.id === confirm.plan.id)?.plan ?? confirm.plan) : null;

  return (
    <>
      <p className="-mt-1 mb-3 px-1 text-body-sm text-muted-foreground">{t("Choose a plan, upgrade to PRO and unlock everything it offers.")}</p>
      {pending && (
        <div className="mt-3">
          <Notice tone="warn" title={t("Your last purchase wasn't confirmed")}>
            {t("Pay again for the same plan to finish it safely: you won't be charged twice.")}
          </Notice>
        </div>
      )}
      <div className="flex flex-col gap-4 pt-5">
        {views.map((v, i) => (
          <PlanCard key={v.plan.id} v={v} tone={toneFor(v, i)} premium busy={busy === v.plan.id} onBuy={() => pick(v)} />
        ))}
      </div>
      {/* what pays for the plan, small under the last one, with a link to deposit */}
      <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-1 text-label text-muted-foreground">
        <span>{t("TradeXai balance")}:</span>
        {balance == null ? <span>—</span> : <Amount value={balance} unit="USDT" className="font-semibold text-foreground" />}
        <button
          type="button"
          onClick={() => {
            haptic.tap();
            openDeposit();
          }}
          className="hit-area font-semibold text-warning underline underline-offset-4"
        >
          {t("Deposit")}
        </button>
      </p>

      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm(null)}
          title={t("Buy the {months} plan?", { months: monthsLabel(confirm.plan.months) })}
          description={
            <>
              <p>{t("{price} USDT is paid from your TradeXai balance.", { price: shortPrice(confirm.plan.price) })}</p>
              <p>{t("It starts now.")}</p>
              {/* with trial profit about to be locked, "your balance stays withdrawable" wouldn't be true: the note says what is */}
              <p>
                {lock
                  ? t("The in-app agent stops opening new trades. Its open trades are still managed.")
                  : t("The in-app agent stops opening new trades. Its open trades are still managed, and your balance stays withdrawable.")}
              </p>
              {!connected && <p>{t("Next, connect your Aster account.")}</p>}
              <ProfitLockNote lock={lock} />
            </>
          }
          confirmLabel={t("Pay {price} USDT", { price: shortPrice(confirm.plan.price) })}
          confirmVariant="primary"
          // PRO's look: a glass panel with a touch of gold, and Pay in gold
          look={{
            // frosted: dark enough to read, the page blurred behind it, gold in the corner
            panelStyle: {
              background: "linear-gradient(160deg, rgb(255 182 72 / 0.18), transparent 55%), rgb(24 23 20 / 0.88)",
              backdropFilter: "blur(24px) saturate(1.2)",
              WebkitBackdropFilter: "blur(24px) saturate(1.2)",
            },
            confirm: "text-[#1a1408]!",
            confirmStyle: { backgroundImage: GOLD },
            cancel: "bg-white/10!",
          }}
          busy={busy === confirm.plan.id}
          onConfirm={() => void buy(confirm)}
        />
      )}
    </>
  );
}
