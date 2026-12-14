"use client";
import Link from "next/link";
import { ArrowDown01Icon, ArrowRight01Icon, LinkSquare02Icon, WorkHistoryIcon } from "@hugeicons/core-free-icons";
import type { AsterStatus } from "@/lib/api/types";
import { ASTER_MIN_BALANCE, needsDeposit } from "@/lib/aster";
import { t, type Key } from "@/lib/i18n";
import { ASTER_SITE_URL } from "@/lib/env";
import { useTrader } from "@/lib/queries";
import { bpsPct } from "@/lib/strategy";
import { openExternal } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card, Notice, SectionTitle } from "@/components/ui/primitives";
import { AsterSteps } from "./aster-steps";
import { WalletBar } from "./aster-wallet-bar";
import { PlanChip } from "./aster-plan-chip";
import { GLASS, goldText, ProCompare, ProShowcase } from "@/components/pro/pro-showcase";
import { ProPlanBuy } from "@/components/pro/pro-buy";
import { ProOfferBanner } from "@/components/pro/pro-launch";

type HubKind = "new" | "pending" | "approving" | "deposit" | "failed" | "revoked";

const kindOf = (s: AsterStatus): HubKind => {
  const st = s.connection?.status;
  if (!st || st === "none") return "new";
  if (st === "approving") return needsDeposit(s) ? "deposit" : "approving";
  if (st === "error") return "failed";
  if (st === "revoked") return "revoked";
  return "pending";
};

/**
 * PRO before XENO trades (decision 2026-12-09), in the order the user goes: without a plan, what PRO is and what it gives, then the
 * plans to buy, then the steps ahead (plan, connect, fund); with a plan, where the setup stands (waiting, failed, disconnected) and
 * the step to do next. The risk level comes only once the account is connected and funded (the dashboard). Questions last.
 */
export function AsterHub({ s }: { s: AsterStatus }) {
  const kind = kindOf(s);
  const fresh = kind === "new";
  const planned = !!s.subscription;
  // the normal app's own figures for the comparison: its profit share and its open-trade limit
  const trader = useTrader().data;
  const shareRate = bpsPct(trader?.profitShare?.rateBps ?? 2500);
  const maxOpen = trader?.quota.maxOpenPositions ?? 6;
  return (
    <>
      {!planned ? (
        <>
          {/* the launch offer, while one runs: its biggest discount and the time left */}
          <ProOfferBanner className="mb-3" />
          {/* 1. what PRO is and what members get */}
          <ProShowcase />

          {/* 3. buy a plan */}
          {/* 2. the plans, bought right here */}
          <div id="plans" className="scroll-mt-4">
            <SectionTitle>
              <span style={goldText}>{t("Plans")}</span>
            </SectionTitle>
            <ProPlanBuy s={s} />
          </div>

          {/* 3. PRO next to the normal app, under the plans */}
          <SectionTitle>
            <span style={goldText}>{t("With PRO vs without")}</span>
          </SectionTitle>
          <ProCompare shareRate={shareRate} maxOpen={maxOpen} />

          {/* 4. the way there: the plan's button first, then connect and fund */}
          <AsterSteps s={s} className={`mt-6 ${GLASS}`} premium />
        </>
      ) : (
        <>
          {fresh ? (
            <Card hero className="p-5">
              <h2 className="text-h1">{t("Let XENO trade on your Aster account")}</h2>
              <p className="mt-1.5 text-body-sm text-white">{t("Your money stays in your own Aster account, and XENO can't withdraw it.")}</p>
            </Card>
          ) : (
            <StatusCard s={s} kind={kind} />
          )}
          <PlanChip s={s} className="mt-3" />
          {/* the plan is bought: connect, then fund */}
          <AsterSteps s={s} className="mt-3" />
        </>
      )}

      {s.connection?.wallet && (kind === "revoked" || kind === "failed") && (
        <Link href="/aster/history" className="mt-8 flex min-h-14 items-center gap-3 rounded-lg bg-surface px-4 py-2 active:opacity-80">
          <Icon icon={WorkHistoryIcon} size={18} className="text-muted-foreground" />
          <span className="flex-1 text-body-sm font-medium">{t("Trade history")}</span>
          <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100 text-muted-foreground" />
        </Link>
      )}

      <SectionTitle>{planned ? t("FAQ") : <span style={goldText}>{t("FAQ")}</span>}</SectionTitle>
      <Card className={`divide-y divide-border px-4 ${planned ? "" : GLASS}`}>
        <Faq q="What is Aster?" a="A futures exchange on BNB Smart Chain (BSC) that you sign in to with your own wallet." />
        <Faq q="What does connecting do?" a="One signature gives XENO a key that can only trade on your Aster account." />
        <Faq q="How much do I need on Aster?" a="At least {min} USDT. Below that, XENO opens no new trades." />
        <Faq q="What happens when my plan ends?" a="XENO opens no new trades; open ones are still managed until they close. Buying again adds the time to the end." />
        <Faq
          q="What if I disconnect?"
          a="XENO stops at once. Open positions keep only the stop loss placed on Aster, and you can close them on Aster's site. You can also delete the key under API Wallet in Aster's settings."
        />
      </Card>
    </>
  );
}

/** Where a returning user is, said first (UI rules §1.3, §7). A connection Aster turned down reads as an error, Aster's own words below. */
function StatusCard({ s, kind }: { s: AsterStatus; kind: Exclude<HubKind, "new"> }) {
  const copy: Record<Exclude<HubKind, "new" | "failed">, { title: Key; text: Key }> = {
    deposit: { title: "Waiting for your first deposit", text: "Aster activates a new account after its first deposit. The connection then finishes by itself." },
    approving: { title: "Aster is confirming your connection", text: "Usually a few seconds. This page updates by itself." },
    revoked: { title: "You disconnected", text: "XENO no longer trades on your Aster account, and its key was deleted from our server. You can connect again any time." },
    pending: { title: "Finish connecting", text: "You started but didn't sign yet." },
  };
  if (kind === "failed")
    return (
      <>
        <Notice tone="bad" title={t("Aster didn't accept the connection")}>
          {t("Sign again. If it happens again, try another wallet.")}
          {s.connection?.lastError && (
            <span className="mt-1 block text-label text-muted-foreground" dir="ltr">
              {s.connection.lastError}
            </span>
          )}
        </Notice>
        <WalletBar s={s} className="mt-3" />
      </>
    );
  return (
    <Card className="p-4">
      <h2 className="text-h2">{t(copy[kind].title)}</h2>
      <p className="mt-1 text-body-sm text-muted-foreground">{t(copy[kind].text)}</p>
      {kind === "revoked" && (
        // guide §6: the key's approval can't be revoked from here; the user can remove it on Aster too
        <div className="mt-3 rounded-md bg-surface-raised p-3">
          <p className="text-label font-normal text-muted-foreground">{t("To be thorough, also delete XENO's key under API Wallet in Aster's settings.")}</p>
          <Button size="sm" variant="secondary" className="mt-2" icon={<Icon icon={LinkSquare02Icon} size={16} />} onClick={() => openExternal(ASTER_SITE_URL)}>
            {t("Open Aster")}
          </Button>
        </div>
      )}
      {/* the wallet being connected, with Change and Disconnect in reach */}
      <WalletBar s={s} inCard className="mt-3" />
    </Card>
  );
}

function Faq({ q, a }: { q: Key; a: Key }) {
  return (
    <details className="group py-1">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-body-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{t(q)}</span>
        <Icon icon={ArrowDown01Icon} size={18} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <p className="pb-3 text-body-sm text-muted-foreground">{t(a, { min: ASTER_MIN_BALANCE })}</p>
    </details>
  );
}
