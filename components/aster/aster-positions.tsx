"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartLineData01Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterPosition, AsterRange } from "@/lib/api/types";
import { asterCloseReason, asterCoin, asterNet, asterPositionStatus, asterSide, asterWinRate, isFailedEntry } from "@/lib/aster";
import { fmtDateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import { tx } from "@/lib/i18n/rich";
import { fmtPrice } from "@/lib/money";
import { qk } from "@/lib/queries";
import { Segmented } from "@/components/ui/controls";
import { Icon } from "@/components/ui/icon";
import { Amount, Card, EmptyState, ErrorState, ListSkeleton, Pill, Skeleton } from "@/components/ui/primitives";

/**
 * One position on the user's Aster account. Open: entry, the stop placed on Aster and its state. Closed: why it closed and its net
 * result (P&L + commission + funding, all Aster's own). An entry that never filled reads greyed, never as a result.
 */
export function AsterPositionRow({ p }: { p: AsterPosition }) {
  const failed = isFailedEntry(p);
  const closed = p.status === "closed";
  const net = closed && !failed ? asterNet(p) : null;
  return (
    <div className={`flex min-h-16 items-center gap-3 py-3 ${failed ? "opacity-50" : ""}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-raised text-label font-bold font-latin" dir="ltr">
        {asterCoin(p.symbol).slice(0, 4)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-body-sm font-medium">
          <span dir="ltr" className="font-latin">
            {asterCoin(p.symbol)}
          </span>
          <span className={`text-label ${p.side === "short" ? "text-destructive" : "text-primary"}`}>{asterSide(p.side)}</span>
        </div>
        {/* wraps rather than truncates: a cut price would read as a different number */}
        <div className="text-label font-normal text-muted-foreground">
          {closed
            ? `${asterCloseReason(p.closeReason)} · ${fmtDateTime(p.closedAt ?? p.openedAt)}`
            : tx("Entry {entry} · Stop loss {stop}", {
                entry: <bdi className="whitespace-nowrap">{p.entryPrice ? fmtPrice(p.entryPrice) : "—"}</bdi>,
                stop: <bdi className="whitespace-nowrap">{p.stopPrice ? fmtPrice(p.stopPrice) : "—"}</bdi>,
              })}
        </div>
      </div>
      {closed ? (
        failed ? null : net == null ? (
          <span className="text-label text-muted-foreground">{t("Pending")}</span>
        ) : (
          <Amount value={net} unit="USDT" signed colored className="text-body-sm font-semibold" />
        )
      ) : (
        <Pill tone={p.status === "open" ? "ok" : "pending"} live={p.status !== "open"}>
          {asterPositionStatus(p.status)}
        </Pill>
      )}
    </div>
  );
}

/** Positions open now (opening and closing ones too), polled with the dashboard. */
export function AsterOpenPositions() {
  const q = useQuery({ queryKey: qk.asterPositions("open"), queryFn: () => API.asterPositions({ status: "open", limit: 50 }), refetchInterval: 30_000 });
  if (q.isPending) return <ListSkeleton rows={2} />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data.items.length) return <EmptyState icon={<Icon icon={ChartLineData01Icon} size={28} />} title={t("No open positions")} body={t("XENO opens a trade here when its next signal fits your account.")} />;
  return (
    <Card className="divide-y divide-border px-4">
      {q.data.items.map((p) => (
        <AsterPositionRow key={p.id} p={p} />
      ))}
    </Card>
  );
}

/** Closed positions' results for 7 days, 30 days or all time; net = P&L + Aster's commission + funding. */
export function AsterPerformanceCard() {
  const [range, setRange] = useState<AsterRange>("30d");
  const q = useQuery({ queryKey: qk.asterPerformance(range), queryFn: () => API.asterPerformance(range) });
  const p = q.data;
  return (
    <Card className="p-4">
      <Segmented<AsterRange>
        layoutId="aster-range"
        value={range}
        onChange={setRange}
        options={[
          { value: "7d", label: t("7 days") },
          { value: "30d", label: t("30 days") },
          { value: "all", label: t("All time") },
        ]}
      />
      {q.isPending ? (
        <div className="mt-4 space-y-3" aria-busy>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : !p ? (
        <div className="mt-4">
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </div>
      ) : (
        <>
          <div className="mt-4">
            <div className="text-caption text-muted-foreground">{t("Net result (USDT)")}</div>
            <Amount value={p.net} signed colored className="text-display" />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-3 text-body-sm">
            <Fact label={t("Closed trades")}>{p.closed}</Fact>
            <Fact label={t("Win rate")}>{asterWinRate(p.wins, p.closed) ?? "—"}</Fact>
            <Fact label={t("Realized PnL")}>
              <Amount value={p.realizedPnl} signed />
            </Fact>
            <Fact label={t("Aster fees")}>
              <Amount value={p.commission} signed />
            </Fact>
            <Fact label={t("Funding")}>
              <Amount value={p.funding} signed />
            </Fact>
          </dl>
        </>
      )}
    </Card>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
