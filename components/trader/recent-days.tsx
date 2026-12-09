"use client";
import type { Statement } from "@/lib/api/types";
import { utcDayKey } from "@/lib/format";
import { t } from "@/lib/i18n";
import { add } from "@/lib/money";
import { recentDays } from "@/lib/trade-stats";
import { dailyNet } from "@/components/statement/data";
import { PnlAmount } from "@/components/trading/pnl";

const DAYS = 14;

/**
 * How the agent has been going lately: one bar per UTC day for the last 14 days, up for a profit, down for a loss, scaled to the
 * biggest day; a day without a closed trade is an empty slot. Their sum sits beside the label. Display only, and nothing at all
 * when none of the 14 days has a result.
 * Personal results, from the statement's daily rows (the same figures as the Statement's daily chart).
 */
export function RecentDays({ daily, now, className = "" }: { daily: Statement["daily"]; now: number; className?: string }) {
  // `now` is the statement's last-success time, so the window follows the data it was fetched with
  const days = recentDays(dailyNet(daily, []), DAYS, utcDayKey(now));
  const known = days.flatMap((d) => (d.net == null ? [] : [d.net]));
  if (!known.length) return null;
  const sum = known.reduce(add, "0");
  const max = Math.max(...known.map((v) => Math.abs(Number(v))), 1e-9);

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-caption text-muted-foreground">{t("Last 14 days")}</span>
        <PnlAmount value={sum} unit="USDT" className="text-label font-semibold" />
      </div>
      <div dir="ltr" role="img" aria-label={t("Profit and loss, last 14 days")} className="relative mt-2 grid h-10 grid-cols-14 gap-1">
        <span className="absolute inset-x-0 top-1/2 h-px bg-border" aria-hidden />
        {days.map((d) => {
          const v = d.net == null ? 0 : Number(d.net);
          return (
            <span key={d.day} className="relative">
              {v !== 0 && (
                <span
                  className={`absolute inset-x-0 rounded-[2px] ${v > 0 ? "bottom-1/2 bg-primary" : "top-1/2 bg-destructive"}`}
                  style={{ height: `${(Math.abs(v) / max) * 50}%`, minHeight: 2 }}
                />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
