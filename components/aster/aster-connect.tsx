"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight01Icon, LinkSquare02Icon, QrCodeIcon, Tick02Icon, Wallet02Icon } from "@hugeicons/core-free-icons";
import { API } from "@/lib/api/client";
import type { AsterStatus } from "@/lib/api/types";
import { apiErrorCode } from "@/lib/api/session";
import { ASTER_TAB, asterError } from "@/lib/aster";
import {
  canUseWalletConnect,
  connectWallet,
  endWallet,
  ensureChain,
  existingWalletConnect,
  injectedProvider,
  signApproval,
  walletAppLink,
  WalletError,
  walletError,
  type WalletKind,
  type WalletSession,
} from "@/lib/aster-wallet";
import { shortAddr } from "@/lib/format";
import { t } from "@/lib/i18n";
import { tx } from "@/lib/i18n/rich";
import { describeError } from "@/lib/labels";
import { qk } from "@/lib/queries";
import { haptic, openExternal } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card, Notice, Row } from "@/components/ui/primitives";

type Problem = { title: string; detail?: string; positionsOpen?: boolean };
type Phase = "prepare" | "chain" | "sign" | "submit";
type Step =
  | { kind: "choose"; problem?: Problem }
  | { kind: "wallet"; via: WalletKind }
  | { kind: "review"; w: WalletSession; problem?: Problem }
  | { kind: "working"; w: WalletSession; phase: Phase }
  /** Aster turned the approval down: not an HTTP error, the status comes back as error with Aster's text. */
  | { kind: "failed"; w: WalletSession; lastError: string | null };

/** What a wallet failure means for the user, and whether they start over from picking a wallet. */
function walletProblem(e: WalletError): { problem: Problem | null; restart: boolean } {
  switch (e.kind) {
    case "closed":
      return { problem: null, restart: true };
    case "rejected":
      return { problem: { title: t("You declined the request in your wallet"), detail: t("Nothing was changed. Tap Sign to try again.") }, restart: false };
    case "chain": {
      // the wallet's own words too, so a screenshot says what it wanted
      const said = e.message && e.message !== "chain" ? `\n${t("Your wallet said: {message}", { message: e.message.slice(0, 200) })}` : "";
      return { problem: { title: t("Couldn't switch to BNB Smart Chain"), detail: t("Switch your wallet to BNB Smart Chain (BSC) and try again.") + said }, restart: false };
    }
    case "account":
      return {
        problem: { title: t("Your wallet changed address"), detail: t("Sign with the address you connected, or start again with the new one.") },
        restart: true,
      };
    case "signature":
      return { problem: { title: t("This wallet's signature isn't supported"), detail: t("Use a regular wallet such as MetaMask, Trust Wallet or OKX Wallet.") }, restart: true };
    case "no_wallet":
      return { problem: { title: t("No wallet found") }, restart: true };
    default:
      return { problem: { title: t("Your wallet couldn't do that"), detail: e.message }, restart: false };
  }
}

/**
 * Connecting the user's Aster account with one signature: pick a wallet, read what the signature allows, then prepare → BSC →
 * sign → complete. The typed data goes to the wallet exactly as the server sent it. After complete the gate's polling follows
 * `approving` to `connected` on the dashboard. A request older than 10 minutes is prepared again once by itself.
 */
export function AsterConnect({ s }: { s: AsterStatus }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [earlier, setEarlier] = useState<WalletSession | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    // ?new=1 (Change wallet): the last wallet app's session is ended, so only a new wallet is offered
    const fresh = new URLSearchParams(window.location.search).get("new") === "1";
    void existingWalletConnect().then((w) => {
      if (fresh) void endWallet(w);
      else if (live.current) setEarlier(w);
    });
    return () => {
      live.current = false;
    };
  }, []);

  const injected = typeof window !== "undefined" && !!injectedProvider();
  const wc = canUseWalletConnect();
  const before = s.connection?.wallet && s.connection.status !== "revoked" ? s.connection.wallet : null;

  async function pick(via: WalletKind) {
    haptic.tap();
    setStep({ kind: "wallet", via });
    try {
      const w = await connectWallet(via);
      if (live.current) setStep({ kind: "review", w });
    } catch (e) {
      const { problem } = walletProblem(walletError(e));
      if (live.current) setStep({ kind: "choose", problem: problem ?? undefined });
    }
  }

  async function another() {
    haptic.tap();
    await endWallet(earlier);
    setEarlier(null);
    void pick("walletconnect");
  }

  async function run(w: WalletSession, again = false): Promise<void> {
    const phase = (p: Phase) => live.current && setStep({ kind: "working", w, phase: p });
    phase("prepare");
    let typedData;
    try {
      typedData = (await API.asterPrepare(w.address)).typedData;
    } catch (e) {
      const a = asterError(e, "prepare");
      const d = a ?? describeError(e);
      haptic.error();
      return void (live.current && setStep({ kind: "review", w, problem: { title: d.title, detail: d.detail, positionsOpen: apiErrorCode(e) === "ASTER_POSITIONS_OPEN" } }));
    }
    let signature: string;
    try {
      phase("chain");
      await ensureChain(w, typedData);
      phase("sign");
      signature = await signApproval(w, typedData);
    } catch (e) {
      haptic.error();
      const { problem, restart } = walletProblem(walletError(e));
      if (!live.current) return;
      return void setStep(restart ? { kind: "choose", problem: problem ?? undefined } : { kind: "review", w, problem: problem ?? undefined });
    }
    phase("submit");
    try {
      const status = await API.asterComplete(signature);
      await qc.cancelQueries({ queryKey: qk.asterStatus, exact: true });
      qc.setQueryData(qk.asterStatus, status);
      if (status.connection?.status === "error") {
        haptic.error();
        return void (live.current && setStep({ kind: "failed", w, lastError: status.connection.lastError }));
      }
      haptic.success();
      // the signature is done with; the wallet app can let the session go
      void endWallet(w);
      router.replace(ASTER_TAB);
    } catch (e) {
      const a = asterError(e, "complete");
      // the 10 minutes ran out while the wallet was open: prepare and sign again, once
      if (a?.action === "reprepare" && !again) return run(w, true);
      haptic.error();
      const d = a ?? describeError(e);
      if (!live.current) return;
      if (a?.action === "restart") setStep({ kind: "choose", problem: { title: d.title, detail: d.detail } });
      else setStep({ kind: "review", w, problem: { title: d.title, detail: d.detail } });
    }
  }

  // where the user is: 1 wallet, 2 signature, 3 Aster's confirmation (UI rules §5)
  const stage = step.kind === "choose" || step.kind === "wallet" ? 1 : step.kind === "working" && step.phase === "submit" ? 3 : 2;

  if (step.kind === "choose") {
    return (
      <>
        <FlowSteps stage={stage} />
        <Card className="mt-3 p-4">
          <h2 className="text-h2">{t("Choose your wallet")}</h2>
          <p className="mt-1 text-body-sm text-muted-foreground">{t("The one you sign in to Aster with. No Aster account yet? This signature creates it.")}</p>
        </Card>
        {s.connection?.status === "connected" && (
          <div className="mt-3">
            <Notice tone="info">{t("Already connected. Signing again renews XENO's key; trading goes on meanwhile.")}</Notice>
          </div>
        )}
        {step.problem && <ProblemNotice p={step.problem} />}
        <div className="mt-3 flex flex-col gap-2">
          {earlier && (
            <WalletButton
              primary
              icon={Wallet02Icon}
              title={t("Continue with {wallet}", { wallet: earlier.name ?? t("your wallet") })}
              sub={shortAddr(earlier.address, 4)}
              onClick={() => {
                haptic.tap();
                setStep({ kind: "review", w: earlier });
              }}
            />
          )}
          {injected && <WalletButton primary={!earlier} icon={Wallet02Icon} title={t("Wallet in this browser")} sub={t("MetaMask, Trust, OKX and others")} onClick={() => void pick("injected")} />}
          {wc && (
            <WalletButton
              primary={!earlier && !injected}
              icon={QrCodeIcon}
              title={earlier ? t("Use another wallet") : t("Wallet app")}
              sub={t("MetaMask, Trust, OKX, Binance and more")}
              onClick={() => void (earlier ? another() : pick("walletconnect"))}
            />
          )}
          {!injected && !wc && (
            <Notice tone="warn" title={t("Connecting a wallet isn't available here yet")}>
              {t("Try again later.")}
            </Notice>
          )}
        </div>
      </>
    );
  }

  if (step.kind === "wallet") {
    return (
      <>
        <FlowSteps stage={stage} />
        <Waiting
          title={t("Approve the connection in your wallet")}
          text={t("Come back here when your wallet says it's connected.")}
          onCancel={() => setStep({ kind: "choose" })}
        />
      </>
    );
  }

  if (step.kind === "working") {
    const text = {
      prepare: t("Preparing the request…"),
      chain: t("Checking your wallet's network…"),
      sign: t("Confirm the signature in your wallet"),
      submit: t("Sending the signature to Aster…"),
    }[step.phase];
    const link = step.phase === "sign" || step.phase === "chain" ? walletAppLink(step.w) : null;
    return (
      <>
        <FlowSteps stage={stage} />
        <Waiting title={text} text={step.phase === "sign" ? t("Open your wallet app if it didn't open by itself.") : t("This takes a moment.")}>
          {link && (
            <Button
              variant="secondary"
              block
              icon={<Icon icon={LinkSquare02Icon} size={18} />}
              onClick={() => {
                haptic.tap();
                openExternal(link);
              }}
            >
              {t("Open {wallet}", { wallet: step.w.name ?? t("your wallet") })}
            </Button>
          )}
        </Waiting>
      </>
    );
  }

  if (step.kind === "failed") {
    return (
      <>
        <FlowSteps stage={3} />
        <div className="mt-3">
          <Notice tone="bad" title={t("Connection didn't go through")}>
            {step.lastError ? t("Aster said: {error}", { error: step.lastError }) : t("Aster didn't accept the connection.")}
          </Notice>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <Button size="lg" block onClick={() => void run(step.w)}>
            {t("Try again")}
          </Button>
          <Button variant="ghost" block onClick={() => setStep({ kind: "choose" })}>
            {t("Use another wallet")}
          </Button>
        </div>
      </>
    );
  }

  // review: the wallet, then exactly what the signature allows (UI rules §7), then Sign
  const w = step.w;
  const switching = before && before.toLowerCase() !== w.address.toLowerCase();
  return (
    <>
      <FlowSteps stage={stage} />
      <Card className="mt-3 divide-y divide-border px-4 py-1">
        <Row label={t("Wallet")}>
          <span dir="ltr" className="font-latin">
            {shortAddr(w.address, 4)}
          </span>
          {w.name ? ` · ${w.name}` : ""}
        </Row>
      </Card>
      {switching && (
        <div className="mt-3">
          <Notice tone="warn" title={t("This is a different wallet")}>
            {tx("You connected {address} before. XENO will trade on this wallet's Aster account instead.", {
              address: (
                <span dir="ltr" className="font-latin">
                  {shortAddr(before, 4)}
                </span>
              ),
            })}
          </Notice>
        </div>
      )}
      <Card className="mt-3 p-4">
        <h2 className="text-body font-semibold">{t("With this signature")}</h2>
        <ul className="mt-2.5 flex flex-col gap-2">
          {(
            [
              "XENO can trade futures in your Aster account",
              "It can't withdraw your money",
              "No money moves and signing is free",
              "You can disconnect any time",
            ] as const
          ).map((k) => (
            <li key={k} className="flex items-center gap-2.5 text-body-sm">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                <Icon icon={Tick02Icon} size={12} strokeWidth={3} />
              </span>
              {t(k)}
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-2 px-1 text-label font-normal text-muted-foreground">{t("Next, Aster confirms it. A new Aster account is confirmed after its first deposit.")}</p>
      {step.problem && <ProblemNotice p={step.problem} />}
      <div className="mt-4 flex flex-col gap-2">
        <Button size="lg" block onClick={() => void run(w)}>
          {t("Sign in wallet")}
        </Button>
        {step.problem?.positionsOpen ? (
          <Button as="a" href={ASTER_TAB} variant="ghost" block>
            {t("See open positions")}
          </Button>
        ) : (
          <Button
            variant="ghost"
            block
            onClick={() => {
              setEarlier(w.kind === "walletconnect" ? w : earlier);
              setStep({ kind: "choose" });
            }}
          >
            {t("Use another wallet")}
          </Button>
        )}
      </div>
    </>
  );
}

/** Wallet → signature → Aster's confirmation, as three short labels; done ones ticked, the current one highlighted. */
function FlowSteps({ stage }: { stage: 1 | 2 | 3 }) {
  const labels = [t("Wallet"), t("Signature"), t("Confirmation")];
  return (
    <ol className="mt-1 flex items-center gap-2" aria-label={t("Step {n} of {total}", { n: stage, total: 3 })}>
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < stage ? "done" : n === stage ? "current" : "next";
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-1.5" aria-current={state === "current" ? "step" : undefined}>
            <span
              className={`grid size-6 shrink-0 place-items-center rounded-full text-caption font-bold tabular-nums ${state === "done" ? "bg-primary text-primary-foreground" : state === "current" ? "bg-primary/15 text-primary ring-2 ring-primary" : "bg-surface-raised text-muted-foreground"}`}
            >
              {state === "done" ? <Icon icon={Tick02Icon} size={12} strokeWidth={3} /> : n}
            </span>
            <span className={`truncate text-label ${state === "next" ? "text-muted-foreground" : "font-semibold"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function ProblemNotice({ p }: { p: Problem }) {
  return (
    <div className="mt-3">
      <Notice tone="bad" title={p.title}>
        {p.detail && <span className="whitespace-pre-line [unicode-bidi:plaintext]">{p.detail}</span>}
      </Notice>
    </div>
  );
}

function WalletButton({ icon, title, sub, onClick, primary }: { icon: typeof Wallet02Icon; title: string; sub: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-16 w-full items-center gap-3 rounded-lg px-4 py-3 text-start transition-opacity active:opacity-80 ${primary ? "bg-primary text-primary-foreground" : "bg-surface"}`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${primary ? "bg-black/12" : "bg-surface-raised"}`}>
        <Icon icon={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body-sm font-semibold">{title}</span>
        <span className={`block truncate text-label font-normal ${primary ? "text-primary-foreground/80" : "text-muted-foreground"}`} dir="auto">
          {sub}
        </span>
      </span>
      <Icon icon={ArrowRight01Icon} size={18} className="rtl:-scale-x-100 shrink-0 opacity-70" />
    </button>
  );
}

function Waiting({ title, text, onCancel, children }: { title: string; text: string; onCancel?: () => void; children?: React.ReactNode }) {
  return (
    <Card className="mt-3 flex flex-col items-center px-6 py-10 text-center" role="status">
      <span className="size-10 animate-spin rounded-full border-3 border-primary border-t-transparent" aria-hidden />
      <h2 className="mt-5 text-h2">{title}</h2>
      <p className="mt-1.5 max-w-75 text-body-sm text-muted-foreground">{text}</p>
      {(children || onCancel) && (
        <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
          {children}
          {onCancel && (
            <Button variant="ghost" block onClick={onCancel}>
              {t("Cancel")}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
