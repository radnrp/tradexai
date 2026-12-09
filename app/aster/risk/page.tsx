"use client";
import { t } from "@/lib/i18n";
import { AsterGate } from "@/components/aster/aster-gate";
import { RiskTierPicker } from "@/components/pro/risk-tiers";

/** PRO's risk level (Agent → Risk level, or the upgrade page). */
export default function RiskPage() {
  return <AsterGate title={t("Risk level")}>{(s) => <RiskTierPicker s={s} />}</AsterGate>;
}
