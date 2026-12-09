"use client";
import { ASTER_TAB } from "@/lib/aster";
import { GoTo } from "@/components/aster/aster-gate";

/** The exchange now lives in the Agent tab (Agent → Aster); old links and bot buttons that open /aster land there. */
export default function AsterPage() {
  return <GoTo href={ASTER_TAB} />;
}
