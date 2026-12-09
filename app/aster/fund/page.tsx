"use client";
import { t } from "@/lib/i18n";
import { AsterFund } from "@/components/aster/aster-fund";
import { AsterGate } from "@/components/aster/aster-gate";

export default function AsterFundPage() {
  return <AsterGate title={t("Fund your Aster account")}>{(s) => <AsterFund s={s} />}</AsterGate>;
}
