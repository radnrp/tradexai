"use client";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDataTransferHorizontalIcon, CheckmarkCircle02Icon, Clock01Icon, CrownIcon, NewTwitterIcon, RefreshIcon, SecurityCheckIcon, TelegramIcon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import { ApiError, apiErrorCode } from "@/lib/api/session";
import type { ProCommission, ProCommissionSummary } from "@/lib/api/types";
import { docMeta } from "@/lib/docs";
import { SUPPORT_URL } from "@/lib/env";
import { fmtDateTime, fmtDateUtc } from "@/lib/format";
import { t } from "@/lib/i18n";
import { describeError } from "@/lib/labels";
import { cmp, fmt, sign } from "@/lib/money";
import { proCommissionStatus, proCommissionTerms, sharePct } from "@/lib/partner";
import { qk, useInvalidateLedger } from "@/lib/queries";
import { haptic, openExternal } from "@/lib/telegram";
import { usePendingAction } from "@/lib/use-pending-action";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Amount, Card, dotCls, EmptyState, ErrorState, Fact, ListSkeleton, Notice } from "@/components/ui/primitives";
import { InviteTicket } from "./invite-ticket";

/** A share of a small purchase can be under a cent. */
const dpOf = (v: string) => (sign(v) > 0 && cmp(v, "0.01") < 0 ? 4 : 2);

/**
 * Commission on friends' PRO purchases (guide 2026-12-18): what can be moved to the main balance, what's still waiting and, while the
 * program is on (`full`), its terms and the invite link that opens PRO. Apart from the fee income above: this money has its own
 * balance until the user moves it.
 */
export function ProCommissionCard({ p, code, full }: { p: ProCommissionSummary; code: string; full: boolean }) {
  const refresh = useInvalidateLedger();
  // one key per transfer, kept after an unsure answer (network, 5xx), so tapping again can't move the money twice
  const { pending, run, settle } = usePendingAction<Record<string, never>>("pro-commission-transfer");
  const [busy, setBusy] = useState(false);
  // two taps can land before `busy` disables the button
  const sending = useRef(false);
  const empty = sign(p.available) <= 0;

  // nothing left to move: the unsure transfer did go through, and its key mustn't answer for a later commission
  useEffect(() => {
    if (pending && !busy && empty) settle();
  }, [pending, busy, empty, settle]);

  async function move() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const r = await run({}, (_, key) => API.transferProCommission(key));
      haptic.success();
      toast.success(t("{amount} {asset} moved to your main balance", { amount: fmt(r.transferred, dpOf(r.transferred)), asset: p.asset }));
    } catch (e) {
      haptic.error();
      if (apiErrorCode(e) === "PARTNER_BALANCE") toast.error(t("Nothing to move right now"), { description: t("Your figures were refreshed.") });
      else if (e instanceof ApiError && e.uncertain) toast.error(t("Not sure it worked"), { description: t("Tap again to finish it. It won't move twice.") });
      else {
        const d = describeError(e);
        toast.error(d.title, { description: d.detail });
      }
    } finally {
      // the figures, the main balance and Wallet are always reread, never worked out here
      await refresh().catch(() => {});
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-body-sm font-semibold">
        <Icon icon={CrownIcon} size={18} className="text-warning" />
        {t("PRO commission")}
      </h2>
      {full && <p className="mt-1.5 text-caption text-muted-foreground">{proCommissionTerms(p)}</p>}

      <div className="mt-3 text-caption text-muted-foreground">{t("Available to move")}</div>
      <Amount value={p.available} dp={dpOf(p.available)} unit={p.asset} className="block text-h1 rtl:text-end" />
      {pending && !busy && !empty && (
        <div className="mt-3">
          <Notice tone="warn" title={t("Last transfer wasn't confirmed")}>
            {t("Tap again to finish it. It won't move twice.")}
          </Notice>
        </div>
      )}
      <Button block className="mt-3" disabled={empty} loading={busy} icon={<Icon icon={ArrowDataTransferHorizontalIcon} size={18} />} onClick={() => void move()}>
        {t("Move to main balance")}
      </Button>
      <p className="mt-2 text-caption text-muted-foreground">{t("Once moved, XENO can trade with it and the usual withdrawal rules apply.")}</p>

      <dl className="mt-3 grid grid-cols-2 gap-2">
        <Fact
          icon={Clock01Icon}
          label={t("On hold")}
          note={sign(p.pending) > 0 && <span className="text-muted-foreground">{p.nextReleaseAt ? t("Next: {at}. May still change.", { at: fmtDateTime(p.nextReleaseAt) }) : t("May still change.")}</span>}
        >
          <Amount value={p.pending} dp={dpOf(p.pending)} unit={p.asset} />
        </Fact>
        <Fact icon={CheckmarkCircle02Icon} label={t("All released")}>
          <Amount value={p.totalCredited} dp={dpOf(p.totalCredited)} unit={p.asset} />
        </Fact>
        {sign(p.inReview) > 0 && (
          <div className="col-span-2">
            <Fact icon={SecurityCheckIcon} label={t("Under review")}>
              <Amount value={p.inReview} dp={dpOf(p.inReview)} unit={p.asset} />
            </Fact>
          </div>
        )}
        <Fact icon={CrownIcon} label={t("Purchases")}>
          {p.purchases}
        </Fact>
        <Fact icon={RefreshIcon} label={t("Renewals")}>
          {p.renewals}
        </Fact>
      </dl>

      {full && <ProInvite p={p} code={code} />}
    </Card>
  );
}

/** The link that opens PRO, with the disclosure already in the shared text, and the owner's links when there are any. */
function ProInvite({ p, code }: { p: ProCommissionSummary; code: string }) {
  const link = p.referralUrl;
  const text = encodeURIComponent(t("TradeXai PRO: XENO trades on your own Aster account, and your money stays with you. Trading can lose money. If you buy PRO through this link, I earn a commission:"));
  const { channel, rules } = p.links;
  return (
    <>
      {link && (
        <>
          <h3 className="mt-4 text-body-sm font-semibold">{t("Your PRO invite link")}</h3>
          <InviteTicket link={link} code={`${code}_pro`} />
          <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
            <Button block variant="secondary" icon={<Icon icon={TelegramIcon} size={18} />} onClick={() => openExternal(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${text}`)}>
              {t("Share in Telegram")}
            </Button>
            <Button variant="secondary" icon={<Icon icon={NewTwitterIcon} size={18} />} onClick={() => openExternal(`https://x.com/intent/post?text=${text}&url=${encodeURIComponent(link)}`)}>
              {t("Post")}
            </Button>
          </div>
        </>
      )}
      <div className="mt-2 flex flex-wrap justify-center gap-x-2">
        {channel && (
          <Button size="sm" variant="ghost" onClick={() => openExternal(channel)}>
            {t("Partner channel")}
          </Button>
        )}
        {/* the owner's own link when the panel has one, otherwise the rules page in the app */}
        {rules ? (
          <Button size="sm" variant="ghost" onClick={() => openExternal(rules)}>
            {t("Program rules")}
          </Button>
        ) : (
          <Button as="a" href={docMeta("partners").path} size="sm" variant="ghost" onClick={() => haptic.tap()}>
            {t("Program rules")}
          </Button>
        )}
      </div>
    </>
  );
}

/** Each commission, newest first. Who bought and why one is held or cancelled isn't in the answer: support has that. */
export function ProCommissions() {
  const q = useInfiniteQuery({
    queryKey: qk.proCommissions,
    queryFn: ({ pageParam }) => API.proCommissions(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.limit < last.total ? last.page + 1 : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (q.isPending) return <ListSkeleton rows={4} />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!items.length) return <EmptyState icon={<Icon icon={CrownIcon} size={28} />} title={t("No PRO commission yet")} body={t("A friend's PRO purchase paid with fresh deposits shows up here.")} />;
  return (
    <>
      <Card className="divide-y divide-border px-4">
        {items.map((c) => (
          <CommissionRow key={c.id} c={c} />
        ))}
      </Card>
      {q.hasNextPage && (
        <Button variant="secondary" block className="mt-4" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
          {t("Load more")}
        </Button>
      )}
      {SUPPORT_URL && items.some((c) => c.status === "review" || c.status === "cancelled") && (
        <button type="button" onClick={() => openExternal(SUPPORT_URL)} className="hit-area mx-auto mt-4 block text-label text-muted-foreground underline decoration-subtle underline-offset-2 active:opacity-70">
          {t("Question about a commission? Contact support")}
        </button>
      )}
    </>
  );
}

function CommissionRow({ c }: { c: ProCommission }) {
  const status = proCommissionStatus(c);
  const cancelled = c.status === "cancelled";
  return (
    <div className="flex min-h-16 items-center gap-3 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warning/12 text-warning">
        <Icon icon={c.type === "pro_renewal" ? RefreshIcon : CrownIcon} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-body-sm font-medium">{t(c.type === "pro_renewal" ? "PRO renewal" : "PRO purchase")}</div>
        <div className="text-label font-normal text-muted-foreground">{fmtDateUtc(c.purchasedOn)}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-caption text-muted-foreground">
          <span className={`size-1.5 shrink-0 rounded-full ${dotCls[status.tone]}`} aria-hidden />
          <span>{status.label}</span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-0.5">
        {/* only released money reads as income */}
        <Amount
          value={c.amount}
          dp={dpOf(c.amount)}
          unit={c.asset}
          signed={c.status === "credited"}
          colored={c.status === "credited"}
          className={`text-body-sm font-semibold ${cancelled ? "text-muted-foreground line-through" : ""}`}
        />
        <span className="text-caption text-muted-foreground">{sharePct(c.rateBps)}</span>
      </div>
    </div>
  );
}
