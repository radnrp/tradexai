"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy01Icon, Exchange01Icon, Unlink04Icon, Wallet02Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterStatus } from "@/lib/api/types";
import { ASTER_TAB, asterError } from "@/lib/aster";
import { shortAddr } from "@/lib/format";
import { t } from "@/lib/i18n";
import { describeError } from "@/lib/labels";
import { qk } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { copyText } from "@/components/ui/controls";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

/**
 * The connected wallet in one row, with its two ways out in reach (guide §6): Change, which disconnects first (POST /aster/disconnect:
 * XENO stops, the key is deleted) and then opens connecting with a new wallet, and Disconnect. While positions are open on this
 * account the server turns a different wallet down (ASTER_POSITIONS_OPEN), so Change says so instead of leaving the user cut off.
 * Shown while a connection exists and isn't revoked. `inCard`: inside another card (a raised background).
 */
export function WalletBar({ s, inCard, className = "" }: { s: AsterStatus; inCard?: boolean; className?: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [confirm, setConfirm] = useState<"disconnect" | "change" | null>(null);
  const [busy, setBusy] = useState(false);
  const c = s.connection;
  const live = !!c && c.status !== "revoked";
  const open = useQuery({ queryKey: qk.asterPositions("open"), queryFn: () => API.asterPositions({ status: "open", limit: 50 }), enabled: live });
  if (!live || !c.wallet) return null;
  const wallet = c.wallet;
  const openCount = open.data?.items.length ?? 0;

  async function disconnect(then: "tab" | "connect") {
    setBusy(true);
    try {
      await API.asterDisconnect();
      await qc.cancelQueries({ queryKey: qk.asterStatus, exact: true });
      await qc.invalidateQueries({ queryKey: ["aster"] });
      haptic.success();
      setConfirm(null);
      toast.success(t("Aster account disconnected"));
      router.replace(then === "connect" ? "/aster/connect?new=1" : ASTER_TAB);
    } catch (e) {
      setConfirm(null);
      haptic.error();
      const d = asterError(e, "control") ?? describeError(e);
      toast.error(d.title, { description: d.detail });
    } finally {
      setBusy(false);
    }
  }

  const btn = "inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3 text-label font-semibold active:opacity-80";
  return (
    <div className={`rounded-lg p-2 ${inCard ? "bg-surface-raised" : "bg-surface"} ${className}`}>
      {/* the address on its own line, so it's never cut; the two ways out under it, the same width */}
      <button
        type="button"
        className="flex min-h-10 w-full items-center gap-2 px-2 text-start"
        onClick={() => {
          haptic.tap();
          void copyText(wallet).then(() => toast.success(t("Copied")));
        }}
      >
        <Icon icon={Wallet02Icon} size={16} className="shrink-0 text-muted-foreground" />
        <span className="flex-1 text-label text-muted-foreground">{t("Wallet")}</span>
        <span className="sr-only">{t("Copy")} </span>
        <span dir="ltr" className="font-latin text-body-sm">
          {shortAddr(wallet, 4)}
        </span>
        <Icon icon={Copy01Icon} size={14} className="shrink-0 text-muted-foreground" />
      </button>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${btn} ${inCard ? "bg-surface" : "bg-surface-raised"} text-foreground`}
          onClick={() => {
            haptic.tap();
            if (openCount > 0) toast.error(t("To change wallet, close your open positions on Aster first."));
            else setConfirm("change");
          }}
        >
          <Icon icon={Exchange01Icon} size={16} />
          {t("Change wallet")}
        </button>
        <button
          type="button"
          className={`${btn} bg-destructive/12 text-destructive`}
          onClick={() => {
            haptic.tap();
            setConfirm("disconnect");
          }}
        >
          <Icon icon={Unlink04Icon} size={16} />
          {t("Disconnect")}
        </button>
      </div>

      <ConfirmDialog
        open={confirm === "disconnect"}
        onClose={() => setConfirm(null)}
        title={t("Disconnect Aster?")}
        description={
          <>
            <p>{t("XENO will stop working on your account at once, and its key is deleted from our server.")}</p>
            {openCount > 0 && (
              <p>
                {t(
                  "Open positions are then no longer managed: no trailing stop, no 72-hour exit. Only the stop loss placed on Aster stays, and you can close them yourself on Aster's site.",
                )}
              </p>
            )}
          </>
        }
        confirmLabel={t("Disconnect")}
        busy={busy}
        onConfirm={() => void disconnect("tab")}
      />
      <ConfirmDialog
        open={confirm === "change"}
        onClose={() => setConfirm(null)}
        title={t("Change wallet?")}
        description={
          <>
            <p>{t("First this wallet is disconnected: XENO stops on it at once and its key is deleted. Then you sign with the new wallet.")}</p>
            <p>{t("Your plan stays: it belongs to your TradeXai account, not the wallet.")}</p>
          </>
        }
        confirmLabel={t("Disconnect and continue")}
        busy={busy}
        onConfirm={() => void disconnect("connect")}
      />
    </div>
  );
}
