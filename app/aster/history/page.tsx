"use client";
import { t } from "@/lib/i18n";
import { AsterGate } from "@/components/aster/aster-gate";
import { AsterHistory } from "@/components/aster/aster-history";

export default function AsterHistoryPage() {
  return <AsterGate title={t("Aster history")}>{() => <AsterHistory />}</AsterGate>;
}
