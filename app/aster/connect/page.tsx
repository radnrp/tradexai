"use client";
import { ASTER_TAB } from "@/lib/aster";
import { t } from "@/lib/i18n";
import { AsterConnect } from "@/components/aster/aster-connect";
import { AsterGate, GoTo } from "@/components/aster/aster-gate";

/** One wallet signature connects (or renews) the Aster account. While Aster confirms one, the exchange tab shows its steps. */
export default function AsterConnectPage() {
  return <AsterGate title={t("Connect Aster")}>{(s) => (s.connection?.status === "approving" ? <GoTo href={ASTER_TAB} /> : <AsterConnect s={s} />)}</AsterGate>;
}
