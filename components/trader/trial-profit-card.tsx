"use client";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown02Icon, LockIcon } from "@hugeicons/core-free-icons";
import { timeLeft } from "@/lib/deposit-locks";
import { qk } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { trialProfitText, type trialProfitLock } from "@/lib/trader";
import { t } from "@/lib/i18n";
import { useFundXeno } from "@/components/deposit/deposit-sheet";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Amount, Card } from "@/components/ui/primitives";

type Lock = NonNullable<ReturnType<typeof trialProfitLock>>;

/**
 * Trial profit that can't be withdrawn yet (GET /trader `trialProfitProtection`), as a full-width card on Home (the production
 * layout): the lock, the name and the amount, what has to happen for it to unlock (in its 7-day hold, a countdown too), and
 * `fund`'s button that opens a new deposit with the missing amount filled in. Without `fund` (another step, like a payment under
 * way, comes first) the card only informs; a deposit during the hold doesn't bring it forward, so there's no button then.
 * It's already in the account value, so it's never added to anything.
 */
export function TrialProfitCard({ lock, fund, className = "" }: { lock: Lock; fund: boolean; className?: string }) {
  const fundXeno = useFundXeno();
  const hold = lock.state === "holding";
  return (
    <Card className={`p-4 ${className}`}>
      <div className="flex items-center gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${hold ? "bg-info/14 text-info" : "bg-warning/12 text-warning"}`}>
          <Icon icon={LockIcon} size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-label text-muted-foreground">{hold ? t("Trial profit on hold") : t("Trial profit")}</div>
          <Amount value={lock.locked} unit="USDT" className="block truncate text-h1" />
        </div>
      </div>
      <p className="mt-2.5 text-caption text-muted-foreground tabular-nums">{trialProfitText(lock)}</p>
      {lock.state === "holding" && lock.countdown && lock.unlockAt && <HoldCountdown unlockAt={lock.unlockAt} className="mt-1 text-label font-semibold text-info" />}
      {fund && !hold && (
        <Button
          size="lg"
          block
          className="mt-3.5"
          icon={<Icon icon={ArrowDown02Icon} size={18} />}
          onClick={() => {
            haptic.tap();
            fundXeno(lock.amount);
          }}
        >
          {t("Fund XENO")}
        </Button>
      )}
    </Card>
  );
}

/**
 * "Unlocks in 5d 3h", ticking on the device's clock. Only the server frees the profit, so when the time is up the account is read
 * once more (and "Unlocking now" shows until it answers), never treated as free here.
 */
export function HoldCountdown({ unlockAt, className = "" }: { unlockAt: string; className?: string }) {
  const qc = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const ms = Math.min(Math.max(Date.parse(unlockAt) - Date.now() + 1_500, 1_500), 2 ** 31 - 1);
    const id = setTimeout(() => qc.invalidateQueries({ queryKey: qk.trader }), ms);
    return () => clearTimeout(id);
  }, [unlockAt, qc]);
  const left = timeLeft(unlockAt, now);
  // a span, so it can sit inside a button row
  return <span className={`block tabular-nums ${className}`}>{left ? t("Unlocks in {left}", { left }) : t("Unlocking now")}</span>;
}
