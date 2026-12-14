"use client";
import { LockIcon } from "@hugeicons/core-free-icons";
import type { ProfitLock } from "@/lib/api/types";
import { fmtDateUtc } from "@/lib/format";
import { t } from "@/lib/i18n";
import { fmt } from "@/lib/money";
import { Icon } from "@/components/ui/icon";

/**
 * What buying or renewing this plan does to the trial profit, said right above Pay (guide 2026-12-14, the owner's wording: it has to
 * be read before the purchase). Only when something is really locked: the caller passes planProfitLock, null for a zero amount.
 */
export function ProfitLockNote({ lock }: { lock: ProfitLock | null }) {
  if (!lock) return null;
  return (
    <div className="flex items-start gap-2 rounded-md bg-warning/10 p-3 text-label font-medium text-warning">
      <Icon icon={LockIcon} size={16} className="mt-0.5 shrink-0" />
      <p className="min-w-0 tabular-nums">
        {t(
          "When PRO starts, {amount} USDT of your trial profit can't be withdrawn until {until}. You keep it: when your subscription ends, the usual withdrawal rules apply again. Your deposits, real-money profit and referral income are not locked.",
          { amount: fmt(lock.amount), until: fmtDateUtc(lock.until) },
        )}
      </p>
    </div>
  );
}
