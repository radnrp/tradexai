"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AddCircleHalfDotIcon, Copy01Icon, Download04Icon, SentIcon, Share08Icon } from "@hugeicons/core-free-icons";
import type { HugeiconsIconProps } from "@hugeicons/react";
import { toast } from "sonner";
import { API } from "@/lib/api/client";
import type { Position } from "@/lib/api/types";
import { BOT_USERNAME } from "@/lib/env";
import { getLang, t, type Key } from "@/lib/i18n";
import { qk } from "@/lib/queries";
import { performanceShareCard, positionShareCard, shareModes, type ShareCard, type ShareMode, type ShareRange } from "@/lib/share-card";
import { copyImage, postStory, saveImage, sendToChat, uploadShare, type Uploaded } from "@/lib/share-actions";
import type { ShareFormat } from "@/lib/share-image";
import { at, canDownloadFile, canShareToStory, haptic, tg } from "@/lib/telegram";
import { Segmented } from "@/components/ui/controls";
import { Icon } from "@/components/ui/icon";
import { ErrorState, Notice, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { canvasBlob, drawShareCard } from "./draw-share-card";

/** A trade (frozen when the sheet opened, so a poll doesn't redraw it) or the whole account over a range. */
export type ShareSubject = { kind: "position"; position: Position } | { kind: "account" };

const MODE_LABEL: Record<ShareMode, Key> = { both: "Both", percent: "Percent", amount: "Amount" };
const RANGES: { value: ShareRange; label: Key }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
];

type Drawn = { png: Blob; jpeg: Blob; url: string };
type Busy = "story" | "send" | "save" | null;

/** The words that travel with the picture: a chat message or a story caption. */
function shareText(card: ShareCard, mode: ShareMode, subject: ShareSubject) {
  const amount = card.amount ? `${card.amount} USDT` : "";
  const result = mode === "percent" ? card.roi! : mode === "amount" || !card.roi ? amount : `${amount} (${card.roi})`;
  return subject.kind === "position" ? t("{result} on {symbol} with XENO on TradeXai", { result, symbol: card.title }) : t("{result} with XENO on TradeXai", { result });
}

export function ShareSheet({ subject, open, onClose }: { subject: ShareSubject | null; open: boolean; onClose: () => void }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("Share result")}
      icon={
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/12 text-primary">
          <Icon icon={Share08Icon} size={20} />
        </span>
      }
    >
      {subject && <ShareBody subject={subject} active={open} />}
    </Sheet>
  );
}

function ShareBody({ subject, active }: { subject: ShareSubject; active: boolean }) {
  const [range, setRange] = useState<ShareRange>("7d");
  const [picked, setMode] = useState<ShareMode>("both");
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  // the picture that couldn't be drawn; another card or mode tries again
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const uploads = useRef(new Map<string, Promise<Uploaded>>());
  const lang = getLang();

  const account = subject.kind === "account";
  const perf = useQuery({ queryKey: [...qk.trader, "range", range], queryFn: () => API.traderRange(range), enabled: account && active, staleTime: 60_000 });
  // the sharer's own invite link goes with the picture; read once, it rarely changes
  const referrals = useQuery({ queryKey: qk.referrals, queryFn: API.referrals, enabled: active, staleTime: 5 * 60_000 });
  const link = referrals.data?.referralUrl ?? null;

  const card = useMemo<ShareCard | null>(() => {
    if (subject.kind === "position") return positionShareCard(subject.position);
    return perf.data ? performanceShareCard(perf.data.performance, range) : null;
  }, [subject, perf.data, range]);
  const modes = card ? shareModes(card) : [];
  const mode = modes.includes(picked) ? picked : (modes[0] ?? "amount");
  // a different card or mode is a different picture: earlier uploads no longer match it
  const key = `${subject.kind === "position" ? subject.position.id : range}:${mode}:${card?.amount}:${card?.roi}`;

  const failed = failedKey === key;

  const draw = (format: ShareFormat) =>
    drawShareCard(card!, {
      mode,
      format,
      rtl: lang === "fa",
      handle: BOT_USERNAME ? `@${BOT_USERNAME}` : "",
      sharedOnLabel: t("Shared on"),
      ctaText: t("Trade with XENO on Telegram"),
    });

  useEffect(() => {
    if (!card) return;
    let gone = false;
    (async () => {
      const canvas = await draw("post");
      const [png, jpeg] = await Promise.all([canvasBlob(canvas, "image/png"), canvasBlob(canvas, "image/jpeg", 0.92)]);
      if (gone) return;
      setDrawn((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { png, jpeg, url: URL.createObjectURL(png) };
      });
    })().catch(() => !gone && setFailedKey(key));
    return () => {
      gone = true;
    };
    // draw reads card and mode, which `key` stands for
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => setDrawn((prev) => (prev && URL.revokeObjectURL(prev.url), null)), []);

  /** One upload per picture and format, reused by every later tap. */
  const uploaded = (format: ShareFormat) => {
    const k = `${format}:${key}`;
    let p = uploads.current.get(k);
    if (!p) {
      p = (async () => {
        const jpeg = format === "post" ? drawn!.jpeg : await canvasBlob(await draw("story"), "image/jpeg", 0.9);
        return uploadShare(jpeg, { link, text: shareText(card!, mode, subject), lang });
      })();
      uploads.current.set(k, p);
      p.catch(() => uploads.current.delete(k));
    }
    return p;
  };

  const run = async (what: Exclude<Busy, null>, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    try {
      await fn();
    } catch {
      haptic.error();
      toast.error(t("Couldn't upload the picture. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const onCopy = async () => {
    if (!drawn) return;
    // straight from the tap: Safari only lets a page write to the clipboard during one
    if (await copyImage(drawn.png)) {
      haptic.success();
      toast.success(t("Image copied"));
    } else toast(t("Copying a picture isn't supported here. Save it or send it instead."));
  };
  const onStory = () => {
    if (!canShareToStory()) {
      const phone = ["android", "android_x", "ios"].includes(tg()?.platform ?? "");
      toast(t(phone && !at("7.8") ? "Update Telegram to use this." : "Stories can be posted from Telegram on your phone."));
      return;
    }
    void run("story", async () => postStory((await uploaded("story")).imageUrl, shareText(card!, mode, subject), link));
  };
  const onSend = () => void run("send", async () => sendToChat((await uploaded("post")).pageUrl, shareText(card!, mode, subject)));
  const onSave = () =>
    void run("save", async () => {
      // inside Telegram a browser download goes nowhere: its own save prompt needs the picture's URL
      const url = canDownloadFile() ? (await uploaded("post")).imageUrl : null;
      if (await saveImage(drawn!.jpeg, url)) haptic.success();
    });

  const unavailable =
    subject.kind === "position"
      ? !card && t("Waiting for a live price before this trade can be shared.")
      : perf.data?.performance.status === "funding_pending" && t("Funding is still settling. You can share these results once it's done.");

  return (
    <div className="flex flex-col gap-4">
      {account && (
        <Segmented layoutId="share-range" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.value, label: t(r.label) }))} />
      )}

      {account && perf.isError ? (
        <ErrorState error={perf.error} onRetry={() => perf.refetch()} />
      ) : unavailable ? (
        <Notice tone="info">{unavailable}</Notice>
      ) : (
        <>
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[260px] overflow-hidden rounded-lg bg-surface-raised">
            {drawn && !failed && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={drawn.url} alt={card ? shareText(card, mode, subject) : ""} className="size-full object-cover" />
            )}
            {!drawn && !failed && (
              <>
                <Skeleton className="absolute inset-0 rounded-none" />
                <span className="sr-only">{t("Preparing the picture…")}</span>
              </>
            )}
            {failed && <p className="grid size-full place-items-center p-6 text-center text-body-sm text-muted-foreground">{t("Couldn't make the picture. Try again.")}</p>}
          </div>

          {modes.length > 1 && (
            <div>
              <div className="mb-2 px-1 text-label text-muted-foreground">{t("Show on the picture")}</div>
              <Segmented layoutId="share-mode" value={mode} onChange={setMode} options={modes.map((m) => ({ value: m, label: t(MODE_LABEL[m]) }))} />
            </div>
          )}

          <div className="grid grid-cols-4 gap-2">
            <Action icon={Copy01Icon} label={t("Copy image")} onClick={onCopy} disabled={!drawn} />
            <Action icon={AddCircleHalfDotIcon} label={t("Story")} onClick={onStory} disabled={!drawn} loading={busy === "story"} />
            <Action icon={SentIcon} label={t("Send")} onClick={onSend} disabled={!drawn} loading={busy === "send"} />
            <Action icon={Download04Icon} label={t("Save")} onClick={onSave} disabled={!drawn} loading={busy === "save"} />
          </div>
        </>
      )}
    </div>
  );
}

function Action({ icon, label, onClick, disabled, loading }: { icon: HugeiconsIconProps["icon"]; label: string; onClick: () => void; disabled?: boolean; loading?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        haptic.tap();
        onClick();
      }}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className="flex flex-col items-center gap-1.5 rounded-md py-1 text-label text-foreground transition-opacity active:opacity-70 disabled:opacity-40"
    >
      <span className="grid size-12 place-items-center rounded-full bg-surface-raised">
        {loading ? <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : <Icon icon={icon} size={22} />}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}
