"use client";
import { useState } from "react";
import { InformationCircleIcon, PieChartIcon } from "@hugeicons/core-free-icons";
import type { ProfitShareView } from "@/lib/strategy";
import { fmtDateUtc } from "@/lib/format";
import { fmt } from "@/lib/money";
import { haptic } from "@/lib/telegram";
import { t as tr } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Amount, Card, Row } from "@/components/ui/primitives";

/**
 * The platform's share of realized profit (GET /trader `profitShare`, contract 2026-11-11), for a real account only: the caller
 * passes profitShareView(t), which is null on the trial. Amounts are the server's; the app never works the share out itself.
 * One short row (rate and this month's estimate); a tap opens the numbers and how it works. Shown on Home and on the Agent tab.
 */
export function ProfitShareCard({ v, embedded, className = "" }: { v: ProfitShareView; embedded?: boolean; className?: string }) {
  return <ProfitShareRow v={v} embedded={!!embedded} className={className} />;
}

/** How the share works: one sentence, the figures, and one line of rules. */
function ShareDialog({ v, open, onClose }: { v: ProfitShareView; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-3 overflow-y-auto p-5">
        <DialogTitle>{tr("Profit share")}</DialogTitle>
        <DialogDescription>{tr("{rate} of realized profit. No trade fee.", { rate: v.rate })}</DialogDescription>
        <ShareRows v={v} />
        <ShareRules />
        <Button variant="secondary" size="lg" block className="mt-1" onClick={onClose}>
          {tr("Got it")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/** Only what changes the user's picture: this month's estimate, a loss still to earn back, an unpaid share, and when it's settled. */
function ShareRows({ v }: { v: ProfitShareView }) {
  return (
    <div className="mt-2 divide-y divide-border">
      <Row label={tr("This month, est. (USDT)")}>{fmt(v.accrued)}</Row>
      {v.lossToRecover && <Row label={tr("Loss to earn back first (USDT)")}>{fmt(v.lossToRecover)}</Row>}
      {v.debt && <Row label={tr("Outstanding share (USDT)")}>{fmt(v.debt)}</Row>}
      {v.nextSettlementAt && <Row label={tr("Next settlement")}>{fmtDateUtc(v.nextSettlementAt)}</Row>}
    </div>
  );
}

/** How it works, in one short line. */
function ShareRules() {
  return <p className="text-label font-normal text-muted-foreground">{tr("Only closed trades count. Nothing is taken until past losses are earned back.")}</p>;
}

/** The row: the rate and this month's estimate. A tap opens the numbers and the rules. */
/** `embedded`: inside another card (Home's summary box), as an inner tile rather than a card of its own. */
function ProfitShareRow({ v, embedded, className }: { v: ProfitShareView; embedded: boolean; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card className={`p-0 ${embedded ? "rounded-md! bg-surface-raised/60!" : ""} ${className}`}>
        <button
          type="button"
          onClick={() => {
            haptic.tap();
            setOpen(true);
          }}
          className="flex min-h-16 w-full items-center gap-2.5 px-4 py-3 text-start transition-opacity duration-100 active:opacity-70"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-info/14 text-info">
            <Icon icon={PieChartIcon} size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 whitespace-nowrap text-body-sm font-semibold">
              <span className="truncate">{tr("Profit share")}</span>
              <Icon icon={InformationCircleIcon} size={16} className="shrink-0 text-muted-foreground" />
            </span>
            <span className="block truncate text-caption text-muted-foreground">{tr("{rate} of realized profit", { rate: v.rate })}</span>
          </span>
          <span className="shrink-0 text-end">
            <Amount value={v.accrued} unit="USDT" className="block text-body-sm font-semibold" />
            <span className="block text-caption text-muted-foreground">{tr("This month, est.")}</span>
          </span>
        </button>
      </Card>
      <ShareDialog v={v} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
