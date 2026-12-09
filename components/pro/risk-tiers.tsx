"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { IconSvgElement } from "@hugeicons/react";
import { Alert02Icon, CheckmarkCircle02Icon, Fire02Icon, FlashIcon, InformationCircleIcon, JusticeScale01Icon, Shield01Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterStatus, RiskTierName, RiskTiers } from "@/lib/api/types";
import { describeError } from "@/lib/labels";
import { isRiskTier, RISK_TIERS, riskTierLabel, signedPct } from "@/lib/pro";
import { qk } from "@/lib/queries";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Icon } from "@/components/ui/icon";
import { ErrorState, Skeleton } from "@/components/ui/primitives";

const riskTiersKey = ["aster", "risk-tiers"] as const;
const pct = (v: string) => `${+v}%`;

/**
 * Choosing PRO's risk level (guide §3): the four tiers as cards, each with three tiles: its backtest return, its risk per trade
 * and its total risk cap. A tap saves it at once. It changes new trades only, and works before the wallet is connected.
 */
export function RiskTierPicker({ s }: { s: AsterStatus }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: riskTiersKey, queryFn: API.asterRiskTiers, staleTime: 5 * 60_000 });
  const [saving, setSaving] = useState<RiskTierName | null>(null);
  const current = isRiskTier(s.riskTier) ? s.riskTier : (q.data?.default ?? "normal");

  async function pick(tier: RiskTierName) {
    if (tier === current || saving) return;
    haptic.tap();
    setSaving(tier);
    try {
      const r = await API.asterSetRiskTier(tier);
      await qc.cancelQueries({ queryKey: qk.asterStatus, exact: true });
      qc.setQueryData<AsterStatus>(qk.asterStatus, (old) => (old ? { ...old, riskTier: r.riskTier } : old));
      void qc.invalidateQueries({ queryKey: qk.trader });
      haptic.success();
      toast.success(t("Risk level set to {tier}", { tier: t(riskTierLabel(r.riskTier)) }));
    } catch (e) {
      haptic.error();
      const d = describeError(e);
      toast.error(d.title, { description: d.detail });
    } finally {
      setSaving(null);
    }
  }

  if (q.isPending)
    return (
      <div className="mt-2 flex flex-col gap-3" aria-busy>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-lg" />
        ))}
      </div>
    );
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  return (
    <>
      <div role="radiogroup" aria-label={t("Risk level")} className="mt-2 flex flex-col gap-3">
        {q.data.items.map((it) => (
          <TierCard key={it.name} it={it} selected={it.name === current} busy={saving === it.name} onPick={() => void pick(it.name)} />
        ))}
      </div>

      <p className="mt-4 flex gap-2 px-1 text-label font-normal text-muted-foreground">
        <Icon icon={InformationCircleIcon} size={16} className="mt-0.5 shrink-0" />
        {t("Applies to new trades only.")}
      </p>
    </>
  );
}

// each tier's colour and icon, calm to hot: the colour says the risk before the words do
const TIER: Record<RiskTierName, { icon: IconSvgElement; text: string; bg: string; fill: string; ring: string }> = {
  low: { icon: Shield01Icon, text: "text-primary", bg: "bg-primary/12", fill: "bg-primary", ring: "ring-primary" },
  normal: { icon: JusticeScale01Icon, text: "text-info", bg: "bg-info/14", fill: "bg-info", ring: "ring-info" },
  high: { icon: FlashIcon, text: "text-warning", bg: "bg-warning/12", fill: "bg-warning", ring: "ring-warning" },
  aggressive: { icon: Fire02Icon, text: "text-destructive", bg: "bg-destructive/12", fill: "bg-destructive", ring: "ring-destructive" },
};

function TierCard({ it, selected, busy, onPick }: { it: RiskTiers["items"][number]; selected: boolean; busy: boolean; onPick: () => void }) {
  const b = it.backtest;
  const look = TIER[it.name] ?? TIER.normal;
  // 1 to 4, in the order the tiers run from calm to aggressive
  const level = Math.max(1, RISK_TIERS.indexOf(it.name) + 1);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onPick}
      className={`w-full rounded-lg bg-surface p-4 text-start ring-2 transition-[box-shadow,opacity] active:opacity-80 ${selected ? look.ring : "ring-transparent"}`}
    >
      <div className="flex items-center gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${look.bg} ${look.text}`}>
          <Icon icon={look.icon} size={20} />
        </span>
        <span className="min-w-0 flex-1 text-body font-semibold">{t(riskTierLabel(it.name))}</span>
        {busy ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent text-muted-foreground" aria-hidden />
        ) : (
          selected && <Icon icon={CheckmarkCircle02Icon} size={22} className={look.text} />
        )}
      </div>

      {/* risk and profit side by side: both climb together from one tier to the next */}
      <div className="mt-3.5 grid grid-cols-2 gap-3">
        <Meter label={t("Risk")} level={level} fill={look.fill} />
        <Meter label={t("Profit")} level={level} fill="bg-primary" />
      </div>

      {/* three tiles: the backtest's return, and the tier's two limits */}
      <dl className="mt-3 grid grid-cols-3 gap-2">
        <Figure label={t("Backtest")} value={signedPct(b.returnPct)} cls="text-primary" />
        <Figure label={t("Per trade")} value={pct(it.riskPerTradePercent)} cls={look.text} />
        <Figure label={t("Total risk")} value={pct(it.portfolioRiskPercent)} cls={look.text} />
      </dl>
      {it.name === "aggressive" && (
        <p className="mt-3 flex items-start gap-1.5 rounded-md bg-destructive/10 px-3 py-2 text-label font-medium text-destructive">
          <Icon icon={Alert02Icon} size={16} className="mt-px shrink-0" />
          {t("Drops of about half the balance have happened before.")}
        </p>
      )}
    </button>
  );
}

/** Four bars, `level` of them lit: how much risk, or how much profit, compared with the other tiers. */
function Meter({ label, level, fill }: { label: string; level: number; fill: string }) {
  return (
    <div className="min-w-0">
      <div className="text-caption text-muted-foreground">{label}</div>
      <div className="mt-1.5 flex gap-1" aria-label={`${label} ${level}/4`} role="img">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= level ? fill : "bg-surface-raised"}`} />
        ))}
      </div>
    </div>
  );
}

function Figure({ label, value, cls }: { label: string; value: string; cls: string }) {
  return (
    <div className="min-w-0 rounded-md bg-surface-raised/60 px-2.5 py-2">
      <dt className="truncate text-caption text-muted-foreground">{label}</dt>
      <dd className={`mt-0.5 text-body-sm font-semibold tabular-nums ${cls}`}>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}
