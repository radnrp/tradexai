"use client";
import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LinkSquare02Icon, PauseIcon, PlayIcon, WorkHistoryIcon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterStatus } from "@/lib/api/types";
import { asterError, asterSetup, asterState, asterWarnings, type AsterWarningAction } from "@/lib/aster";
import { ASTER_SITE_URL } from "@/lib/env";
import { fmtAgo } from "@/lib/format";
import { t } from "@/lib/i18n";
import { describeError } from "@/lib/labels";
import { fmt } from "@/lib/money";
import { qk } from "@/lib/queries";
import { haptic, openExternal } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Card, Notice, Pill, SectionTitle } from "@/components/ui/primitives";
import { AsterOpenPositions, AsterPerformanceCard } from "./aster-positions";
import { AsterSteps } from "./aster-steps";
import { PlanChip } from "./aster-plan-chip";
import { WalletBar } from "./aster-wallet-bar";
import { RiskRow } from "@/components/pro/pro-bits";

// what stops XENO now comes before what's coming up
const WARNING_ORDER = ["hedge_mode", "low_balance", "agent_expiring", "subscription_expiring"];

/**
 * A working (or broken after working) connection (UI rules §1): the balance and what XENO is doing, with the plan as one small button;
 * the server's warnings with their way out; the steps only during a first setup; quick actions; open positions; results; and the
 * connection with a small Disconnect. No plans to buy here. No "close all positions" and no deposit to Aster: both happen on Aster.
 */
export function AsterDashboard({ s, lost, lastError }: { s: AsterStatus; lost: boolean; lastError: string | null }) {
  const state = asterState(s);
  const setup = asterSetup(s);
  // the steps only for a first setup (no plan yet); afterwards the warnings say what's missing. Not while the connection is lost:
  // its own notice carries the way back.
  const showSteps = !setup.done && !s.subscription && !lost;
  const warnings = asterWarnings([...s.warnings].sort((a, b) => WARNING_ORDER.indexOf(a) - WARNING_ORDER.indexOf(b))).filter((w) => !(showSteps && w.code === "low_balance"));
  // one primary action in view (UI rules §1.2): the lost notice's, the current step's, or else the first warning's
  const firstPrimary = !lost && !showSteps;
  return (
    <>
      {lost && (
        <div className="mb-3">
          <Notice tone="bad" title={t("Connection lost")}>
            {lastError ? t("Aster said: {error}", { error: lastError }) : t("XENO can't reach your Aster account and won't open new trades.")}
            <div className="mt-3">
              <Button as="a" href="/aster/connect" size="sm">
                {t("Connect again")}
              </Button>
            </div>
          </Notice>
        </div>
      )}

      <Card hero className="p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-label text-white">{t("Aster balance (USDT)")}</span>
          {/* a dark backing keeps the pill readable on the green glow */}
          <span className="rounded-full bg-black/50">
            <Pill tone={state.tone}>{state.label}</Pill>
          </span>
        </div>
        <div className="mt-1 text-display tabular-nums" dir="ltr">
          {s.account ? fmt(s.account.equity) : "—"}
        </div>
        <div className="mt-1 text-label font-normal text-white">
          {s.account
            ? t("Available {amount} USDT · updated {ago}", { amount: fmt(s.account.available), ago: fmtAgo(s.account.syncedAt) })
            : t("Reading your Aster account…")}
        </div>
        <PlanChip s={s} onHero className="mt-4" />
      </Card>

      {/* Pause/Resume, History and Aster's site, right under the balance */}
      <QuickActions s={s} />

      {/* the wallet, with Change and Disconnect */}
      <WalletBar s={s} className="mt-5" />
      {/* PRO's risk level for new trades (guide §3): once the account is connected and funded */}
      {setup.fund && <RiskRow tier={s.riskTier} className="mt-3" />}

      {warnings.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {warnings.map((w, i) => (
            <Notice key={w.code} tone="warn">
              {w.text}
              <WarningAction action={w.action} primary={firstPrimary && i === 0} />
            </Notice>
          ))}
        </div>
      )}

      {showSteps && <AsterSteps s={s} className="mt-3" />}


      <SectionTitle>{t("Open positions")}</SectionTitle>
      <AsterOpenPositions />

      <SectionTitle>{t("Results")}</SectionTitle>
      <AsterPerformanceCard />
    </>
  );
}

/** On its own line under the warning's text (a Notice lays its content out inline). */
function WarningAction({ action, primary }: { action: AsterWarningAction; primary: boolean }) {
  return (
    <div className="mt-2.5">
      <WarningButton action={action} variant={primary ? "primary" : "secondary"} />
    </div>
  );
}

function WarningButton({ action, variant }: { action: AsterWarningAction; variant: "primary" | "secondary" }) {
  if (action === "fund")
    return (
      <Button as="a" href="/aster/fund" size="sm" variant={variant}>
        {t("How to deposit")}
      </Button>
    );
  if (action === "renew")
    return (
      <Button as="a" href="/aster/plans?extend=1" size="sm" variant={variant}>
        {t("Extend")}
      </Button>
    );
  if (action === "reconnect")
    return (
      <Button as="a" href="/aster/connect" size="sm" variant={variant}>
        {t("Connect again")}
      </Button>
    );
  return (
    <Button size="sm" variant={variant} icon={<Icon icon={LinkSquare02Icon} size={16} />} onClick={() => openExternal(ASTER_SITE_URL)}>
      {t("Open Aster")}
    </Button>
  );
}

function useFail() {
  return (e: unknown) => {
    haptic.error();
    const d = asterError(e, "control") ?? describeError(e);
    toast.error(d.title, { description: d.detail });
  };
}

/**
 * Round buttons under the balance, like Home's: pause or resume new trades (only with a plan: without one XENO opens nothing anyway),
 * the history, and Aster's own site.
 */
function QuickActions({ s }: { s: AsterStatus }) {
  const qc = useQueryClient();
  const fail = useFail();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = s.connection;
  if (!c || c.status === "revoked") return null;

  async function setPaused(pause: boolean) {
    setBusy(true);
    try {
      const r = await (pause ? API.asterPause() : API.asterResume());
      // a poll that left before this POST would bring the old state back
      await qc.cancelQueries({ queryKey: qk.asterStatus, exact: true });
      qc.setQueryData<AsterStatus>(qk.asterStatus, (old) => (old?.connection ? { ...old, connection: { ...old.connection, paused: r.paused } } : old));
      haptic.success();
      setConfirm(false);
      toast.success(r.paused ? t("New trades paused") : t("Trading resumed"));
    } catch (e) {
      setConfirm(false);
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const cls = "group flex flex-col items-center gap-1.5 text-label text-foreground disabled:opacity-50";
  const dot = "grid size-12 place-items-center rounded-full transition-transform duration-100 group-active:scale-95";
  return (
    <nav className={`mt-5 grid gap-2 ${s.subscription ? "grid-cols-3" : "grid-cols-2"}`} aria-label={t("Quick actions")}>
      {s.subscription ? (
        <button
          type="button"
          className={cls}
          disabled={busy}
          onClick={() => {
            haptic.tap();
            if (c.paused) void setPaused(false);
            else setConfirm(true);
          }}
        >
          <span className={`${dot} ${c.paused ? "bg-primary text-primary-foreground" : "bg-surface-raised"}`}>
            {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon icon={c.paused ? PlayIcon : PauseIcon} size={22} />}
          </span>
          {c.paused ? t("Resume") : t("Pause")}
        </button>
      ) : null}
      <Link href="/aster/history" onClick={() => haptic.tap()} className={cls}>
        <span className={`${dot} bg-surface-raised`}>
          <Icon icon={WorkHistoryIcon} size={22} />
        </span>
        {t("History")}
      </Link>
      <button
        type="button"
        className={cls}
        onClick={() => {
          haptic.tap();
          openExternal(ASTER_SITE_URL);
        }}
      >
        <span className={`${dot} bg-surface-raised`}>
          <Icon icon={LinkSquare02Icon} size={22} />
        </span>
        {t("Aster site")}
      </button>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t("Pause new trades?")}
        description={<p>{t("XENO won't open new trades on your Aster account. Open positions are still managed with their stop loss and 72-hour exit. You can resume any time.")}</p>}
        confirmLabel={t("Pause")}
        busy={busy}
        onConfirm={() => void setPaused(true)}
      />
    </nav>
  );
}
