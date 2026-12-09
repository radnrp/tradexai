"use client";
import { LinkSquare02Icon } from "@hugeicons/core-free-icons";
import type { AsterStatus } from "@/lib/api/types";
import { ASTER_MIN_BALANCE, needsDeposit } from "@/lib/aster";
import { ASTER_SITE_URL } from "@/lib/env";
import { fmtAgo, shortAddr } from "@/lib/format";
import { t } from "@/lib/i18n";
import { tx } from "@/lib/i18n/rich";
import { fmt } from "@/lib/money";
import { haptic, openExternal } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card, Notice, Row, SectionTitle } from "@/components/ui/primitives";

/**
 * How to put money on the user's own Aster account. Only a guide and a link: TradeXai never takes this money, and there is no
 * deposit to Aster from inside the app.
 */
export function AsterFund({ s }: { s: AsterStatus }) {
  const wallet = s.connection?.wallet;
  // the address in Latin type: the Persian font would draw its digits as Persian ones
  const address = wallet ? (
    <span dir="ltr" className="font-latin">
      {shortAddr(wallet, 4)}
    </span>
  ) : null;
  const steps: { title: string; text: React.ReactNode }[] = [
    {
      title: t("Open Aster"),
      text: address ? tx("Sign in on Aster's site with the wallet you connected ({address}).", { address }) : t("Sign in on Aster's site with the wallet you connect here."),
    },
    { title: t("Deposit USDT on BNB Smart Chain (BSC)"), text: t("Only USDT, only on BSC; anything else can be lost.") },
    { title: t("Keep at least {min} USDT", { min: ASTER_MIN_BALANCE }), text: t("If the balance is under {min} USDT, XENO opens no new trades. It shows here within about a minute.", { min: ASTER_MIN_BALANCE }) },
  ];
  return (
    <>
      <Card className="mt-2 p-4">
        <p className="text-body-sm text-muted-foreground">{t("XENO trades with the money in your own Aster account. You add it on Aster's site, not here.")}</p>
      </Card>

      {needsDeposit(s) && (
        <div className="mt-3">
          <Notice tone="info">{t("Your connection finishes by itself once your first deposit arrives on Aster.")}</Notice>
        </div>
      )}

      {s.account && (
        <Card className="mt-3 divide-y divide-border px-4 py-1">
          <Row label={t("Aster balance")}>{`${fmt(s.account.equity)} USDT`}</Row>
          <Row label={t("Updated")}>{fmtAgo(s.account.syncedAt)}</Row>
        </Card>
      )}

      <SectionTitle>{t("Step by step")}</SectionTitle>
      <Card className="p-4">
        <ol className="flex flex-col gap-4">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/12 text-label font-bold text-primary tabular-nums">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="text-body-sm font-semibold">{step.title}</h3>
                <p className="mt-0.5 text-body-sm text-muted-foreground">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Button
        size="lg"
        block
        className="mt-4"
        icon={<Icon icon={LinkSquare02Icon} size={18} />}
        onClick={() => {
          haptic.tap();
          openExternal(ASTER_SITE_URL);
        }}
      >
        {t("Open Aster")}
      </Button>
    </>
  );
}
