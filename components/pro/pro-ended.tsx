"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CrownIcon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { Trader } from "@/lib/api/types";
import { describeError } from "@/lib/labels";
import { proEnded } from "@/lib/pro";
import { qk } from "@/lib/queries";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/primitives";

/**
 * PRO has ended and the in-app agent is still paused by it (guide §2): renew PRO, or carry on with the in-app agent
 * (POST /trader/resume). Never on its own: the user decides. Shown on Home and the Agent tab until one of them is chosen.
 */
export function ProEndedCard({ t: tr, className = "" }: { t: Trader; className?: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!proEnded(tr)) return null;

  async function resume() {
    haptic.tap();
    setBusy(true);
    try {
      await API.resumeAgent();
      await qc.invalidateQueries({ queryKey: qk.trader });
      haptic.success();
      toast.success(t("The in-app agent is trading again"));
    } catch (e) {
      haptic.error();
      const d = describeError(e);
      toast.error(d.title, { description: d.detail });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={`p-4 ${className}`}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warning/15 text-warning">
          <Icon icon={CrownIcon} size={20} />
        </span>
        <div className="min-w-0">
          <div className="text-body-sm font-semibold">{t("Your PRO plan has ended")}</div>
          <div className="text-label font-normal text-muted-foreground">{t("The in-app agent is paused.")}</div>
        </div>
      </div>
      {/* one under the other: each label stays on one line in both languages */}
      <div className="mt-3.5 flex flex-col gap-2">
        <Button as="a" href="/aster/plans" size="sm" block onClick={() => haptic.tap()}>
          {t("Renew PRO")}
        </Button>
        <Button size="sm" variant="secondary" block loading={busy} onClick={() => void resume()}>
          {t("Continue in normal mode")}
        </Button>
      </div>
    </Card>
  );
}
