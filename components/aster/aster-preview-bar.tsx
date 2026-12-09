"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { t, type Key } from "@/lib/i18n";
import { Icon } from "@/components/ui/icon";

// The same two locks as lib/api/client.ts: `next dev`, and NEXT_PUBLIC_ASTER_PREVIEW=1. A production build folds this to false.
const PREVIEW = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ASTER_PREVIEW === "1";

const SCENARIOS: { value: string; label: Key }[] = [
  { value: "new", label: "New user" },
  { value: "deposit", label: "Waiting for your deposit" },
  { value: "connected", label: "Connected and trading" },
  { value: "warnings", label: "All warnings" },
  { value: "nosub", label: "No subscription" },
  { value: "poor", label: "Not enough balance to buy" },
  { value: "lost", label: "Connection lost" },
  { value: "failed", label: "Connection refused by Aster" },
  { value: "revoked", label: "Disconnected" },
];

/** Says the Aster screens show fake data, and switches between the states worth seeing. Nothing at all outside the preview. */
export function AsterPreviewBar() {
  return PREVIEW ? <PreviewBar /> : null;
}

function PreviewBar() {
  const qc = useQueryClient();
  const router = useRouter();
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem("txai.asterPreview") ?? "new";
    } catch {
      return "new";
    }
  });

  async function pick(v: string) {
    setValue(v);
    // written out at the import, so a production build never emits the fake module (see lib/api/client.ts)
    if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ASTER_PREVIEW === "1") {
      const p = await import("@/lib/aster-preview");
      p.setScenario(v as never);
    }
    await qc.resetQueries({ queryKey: ["aster"] });
    router.replace("/agents?tab=exchange");
  }

  return (
    <div className="mt-1 flex items-center gap-2 rounded-md bg-warning/12 px-3 py-2 text-label text-warning" role="note">
      <Icon icon={Alert02Icon} size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 leading-tight">{t("Preview: fake data, not from the server")}</span>
      <select
        aria-label={t("Scenario")}
        value={value}
        onChange={(e) => void pick(e.target.value)}
        className="h-8 max-w-40 shrink-0 rounded-full bg-surface-raised px-3 text-label text-foreground"
      >
        {SCENARIOS.map((s) => (
          <option key={s.value} value={s.value}>
            {t(s.label)}
          </option>
        ))}
      </select>
    </div>
  );
}
