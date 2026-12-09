"use client";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ChartLineData01Icon, Invoice03Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterActivityItem, AsterPage } from "@/lib/api/types";
import { asterActivity, asterCoin, hasMore } from "@/lib/aster";
import { fmtDateTime } from "@/lib/format";
import { t } from "@/lib/i18n";
import { qk } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Icon } from "@/components/ui/icon";
import { Card, EmptyState, ErrorState, ListSkeleton } from "@/components/ui/primitives";
import { AsterPositionRow } from "./aster-positions";

const LIMIT = 20;
// the API sends no total: a short page is the last
const next = <T,>(last: AsterPage<T>) => (hasMore(last.items, LIMIT) ? last.page + 1 : undefined);

/** Closed positions with their results, and every order sent or signal skipped on the account, page by page. */
export function AsterHistory() {
  const [tab, setTab] = useState<"closed" | "activity">("closed");
  return (
    <>
      <div className="mt-2">
        <Segmented
          layoutId="aster-history"
          value={tab}
          onChange={setTab}
          options={[
            { value: "closed", label: t("Closed positions") },
            { value: "activity", label: t("Activity") },
          ]}
        />
      </div>
      <div className="mt-4">{tab === "closed" ? <ClosedPositions /> : <ActivityList />}</div>
    </>
  );
}

function ClosedPositions() {
  const q = useInfiniteQuery({
    queryKey: qk.asterPositions("closed"),
    queryFn: ({ pageParam }) => API.asterPositions({ status: "closed", page: pageParam, limit: LIMIT }),
    initialPageParam: 1,
    getNextPageParam: next,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!items.length) return <EmptyState icon={<Icon icon={ChartLineData01Icon} size={28} />} title={t("No closed positions yet")} />;
  return (
    <>
      <Card className="divide-y divide-border px-4">
        {items.map((p) => (
          <AsterPositionRow key={p.id} p={p} />
        ))}
      </Card>
      {q.hasNextPage && (
        <Button variant="secondary" block className="mt-4" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {t("Load more")}
        </Button>
      )}
    </>
  );
}

function ActivityList() {
  const q = useInfiniteQuery({
    queryKey: qk.asterActivity,
    queryFn: ({ pageParam }) => API.asterActivity(pageParam, LIMIT),
    initialPageParam: 1,
    getNextPageParam: next,
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!items.length) return <EmptyState icon={<Icon icon={Invoice03Icon} size={28} />} title={t("No activity yet")} />;
  return (
    <>
      <Card className="divide-y divide-border px-4">
        {items.map((a, i) => (
          <ActivityRow key={`${a.at}-${a.type}-${a.code}-${i}`} a={a} />
        ))}
      </Card>
      {q.hasNextPage && (
        <Button variant="secondary" block className="mt-4" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {t("Load more")}
        </Button>
      )}
    </>
  );
}

function ActivityRow({ a }: { a: AsterActivityItem }) {
  const v = asterActivity(a);
  return (
    <div className="flex min-h-16 items-center gap-3 py-3">
      <span className={`size-2 shrink-0 rounded-full ${v.skipped ? "bg-muted-foreground" : "bg-primary"}`} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-body-sm font-medium">
          <span>{v.title}</span>
          {a.symbol && (
            <span dir="ltr" className="font-latin text-muted-foreground">
              {asterCoin(a.symbol)}
            </span>
          )}
        </div>
        <div className="truncate text-label font-normal text-muted-foreground">{v.detail}</div>
      </div>
      <span className="shrink-0 text-label font-normal text-muted-foreground">{fmtDateTime(a.at)}</span>
    </div>
  );
}
