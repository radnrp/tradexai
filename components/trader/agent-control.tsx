"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import { ApiError, apiErrorCode } from "@/lib/api/session";
import type { Trader } from "@/lib/api/types";
import { describeError } from "@/lib/labels";
import { qk } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { pausedForPro } from "@/lib/pro";
import { pauseConfirmText, resumedNote } from "@/lib/trader";
import { t as tr } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

/**
 * The user's own pause of new entries (contract 2026-11-12), named "Pause agent" / "Resume agent" (the confirm still says open trades
 * stay managed), from GET /trader `agentControl`: Pause (after a confirm that says open
 * trades are still managed) or Resume, whichever the server allows; nothing while it allows neither (the account is being prepared)
 * or on an older answer without it. Pausing is safe to repeat and touches no money, so neither needs an idempotency key. The POST
 * answers with the new state, which goes straight into Home's cache; the rest of Home refreshes on its own poll. On Home under the
 * circle and on the Agent card alike.
 */
export function AgentControlButton({ t, className = "" }: { t: Trader; className?: string }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notReady, setNotReady] = useState(false);
  // said once after Resume while a system pause still holds new trades back
  const [resumed, setResumed] = useState(false);
  const c = t.agentControl;
  // paused by PRO (guide §2): no in-app pause or resume here; once PRO ends, its own card offers to carry on
  if (!c || pausedForPro(t)) return null;
  const note = resumed ? resumedNote(c, t) : null;
  if (!c.canResume && !c.canPause) return note ? <p className={`text-caption text-muted-foreground ${className}`}>{note}</p> : null;

  async function send(pause: boolean) {
    setBusy(true);
    try {
      const next = await (pause ? API.pauseAgent() : API.resumeAgent());
      // a poll that left before this POST would put the old state back
      await qc.cancelQueries({ queryKey: qk.trader, exact: true });
      qc.setQueryData<Trader>(qk.trader, (old) => (old ? { ...old, agentControl: next } : old));
      haptic.success();
      setConfirm(false);
      setResumed(!pause);
      // resumed under a system pause isn't "trading again": the line under the button says what still holds it instead
      if (!pause && !resumedNote(next, t)) toast.success(tr("Trading resumed"));
    } catch (e) {
      haptic.error();
      setConfirm(false);
      if (apiErrorCode(e) === "AGENT_NOT_READY") {
        setNotReady(true);
        toast.error(tr("Your account is still being prepared"), { description: tr("Pause and resume work once it's ready.") });
      } else if (e instanceof ApiError && e.status === 503) toast.error(tr("Your account is being set up"), { description: tr("Try again in a few seconds.") });
      else {
        const d = describeError(e);
        toast.error(d.title, { description: d.detail });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      {c.canResume ? (
        <Button
          block
          size="sm"
          loading={busy}
          disabled={notReady}
          icon={<Icon icon={PlayIcon} size={16} />}
          onClick={() => {
            haptic.tap();
            void send(false);
          }}
        >
          {tr("Resume agent")}
        </Button>
      ) : (
        <Button
          block
          size="sm"
          variant="secondary"
          disabled={notReady}
          icon={<Icon icon={PauseIcon} size={16} />}
          onClick={() => {
            haptic.tap();
            setConfirm(true);
          }}
        >
          {tr("Pause agent")}
        </Button>
      )}
      {notReady && <p className="mt-1.5 text-caption text-muted-foreground">{tr("Pause and resume work once it's ready.")}</p>}
      {note && <p className="mt-1.5 text-caption text-muted-foreground">{note}</p>}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={tr("Pause the agent?")}
        description={<p>{pauseConfirmText(t.quota.openPositions)}</p>}
        confirmLabel={tr("Pause")}
        busy={busy}
        onConfirm={() => void send(true)}
      />
    </div>
  );
}
