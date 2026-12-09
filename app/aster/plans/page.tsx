"use client";
import { t } from "@/lib/i18n";
import { AsterGate } from "@/components/aster/aster-gate";
import { AsterPlans } from "@/components/aster/aster-plans";

export default function AsterPlansPage() {
  return <AsterGate title={(s) => (s.subscription ? t("Your plan") : "")}>{(s) => <AsterPlans s={s} />}</AsterGate>;
}
