// The wallet side of connecting an Aster account: one EIP-712 signature (ApproveAgent) from the wallet the user signs in to Aster with.
// Two ways in: a wallet built into the browser (EIP-1193 window.ethereum: MetaMask, Trust, OKX in their own browsers) or WalletConnect
// to a wallet app, which is the only way inside Telegram. The WalletConnect library (and its wallet picker) is loaded only here, on demand.
import type { AsterTypedData } from "./api/types";
import { BSC_CHAIN, chainNumber, isEvmAddress, normalizeSignature, signChainHex, singleEncodedWcLink, typedDataPayload } from "./aster.ts";
import { WALLETCONNECT_PROJECT_ID } from "./env";

export type Eip1193 = { request(args: { method: string; params?: unknown[] }): Promise<unknown> };
export type WalletKind = "injected" | "walletconnect";
export type WalletSession = { kind: WalletKind; address: string; name: string | null; provider: Eip1193 };

/**
 * rejected: the user said no in the wallet. closed: the wallet picker was closed. no_wallet: nothing to connect with. chain: the wallet
 * couldn't move to BSC. account: the wallet now signs with another address than the one prepared. signature: a signature the server
 * can't take (a smart-contract wallet). failed: anything else, with the wallet's own text.
 */
export type WalletErrorKind = "rejected" | "closed" | "no_wallet" | "chain" | "account" | "signature" | "failed";
export class WalletError extends Error {
  constructor(
    public kind: WalletErrorKind,
    message: string = kind,
  ) {
    super(message);
  }
}

type Injected = Eip1193 & { isMetaMask?: boolean; isTrust?: boolean; isTrustWallet?: boolean; isOkxWallet?: boolean; isBinance?: boolean; isBitKeep?: boolean };

// Dev-only Aster preview (lib/aster-preview.ts): `next dev` with NEXT_PUBLIC_ASTER_PREVIEW=1. Folds to false in a production build.
const PREVIEW = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_ASTER_PREVIEW === "1";

/** The preview's pretend browser wallet: already on BSC, answers after a pause so each waiting step can be seen. */
function previewWallet(): Injected {
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
  return {
    async request({ method }) {
      await pause(method === "eth_signTypedData_v4" ? 1_800 : 500);
      if (method === "eth_requestAccounts" || method === "eth_accounts") return ["0x5ae3c1b7d2f04a9e8b6c3d1f7a2e9b4c8d0f6a13"];
      if (method === "eth_chainId") return "0x38";
      if (method === "eth_signTypedData_v4") return `0x${"11".repeat(64)}1b`;
      return null;
    },
  };
}

/** The browser's own wallet, if there is one (never inside Telegram's WebView). */
export function injectedProvider(): Injected | null {
  if (PREVIEW) return previewWallet();
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Injected }).ethereum;
  return eth && typeof eth.request === "function" ? eth : null;
}

function injectedName(p: Injected): string | null {
  if (p.isOkxWallet) return "OKX Wallet";
  if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
  if (p.isBinance) return "Binance Wallet";
  if (p.isBitKeep) return "Bitget Wallet";
  if (p.isMetaMask) return "MetaMask";
  return null;
}

/** WalletConnect needs the app's Reown project id. */
export const canUseWalletConnect = () => !!WALLETCONNECT_PROJECT_ID;

/** Each wallet step and its answer, in development only (next dev forwards the console to its log); addresses are public. */
const trace = (...a: unknown[]) => {
  if (process.env.NODE_ENV === "development") console.info("[aster-wallet]", ...a);
};

const errCode = (e: unknown) => (e && typeof e === "object" ? (e as { code?: unknown }).code : undefined);
const errText = (e: unknown) => (e instanceof Error ? e.message : typeof e === "string" ? e : (e as { message?: unknown } | null)?.message ? String((e as { message: unknown }).message) : "");

/** Any wallet or library error as one of the kinds above. */
export function walletError(e: unknown): WalletError {
  if (e instanceof WalletError) return e;
  const code = errCode(e);
  const text = errText(e);
  if (code === 4001 || code === "ACTION_REJECTED" || code === 5000 || /user (rejected|denied|cancel)|rejected by user|request rejected|cancell?ed/i.test(text))
    return new WalletError("rejected", text);
  if (/connection request reset|modal closed|proposal expired/i.test(text)) return new WalletError("closed", text);
  return new WalletError("failed", text || "Wallet error");
}

// ---- WalletConnect (one provider for the whole open: its library warns when set up twice)

type WcProvider = Eip1193 & {
  accounts: string[];
  session?: {
    peer: { metadata: { name?: string; redirect?: { universal?: string; native?: string } } };
    namespaces?: Record<string, { chains?: string[]; methods?: string[]; accounts?: string[] }>;
  };
  connect(opts?: { optionalChains?: number[] }): Promise<void>;
  disconnect(): Promise<void>;
};
let wcProvider: Promise<WcProvider> | null = null;

// wallets people use on BNB Chain first in the picker (WalletConnect registry ids; an id it doesn't know is skipped)
const FEATURED = [
  "c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96", // MetaMask
  "4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0", // Trust Wallet
  "971e689d0a5be527bac79629b4ee9b925e82208e5168b733496a09c0faed0709", // OKX Wallet
  "8a0ee50d1f22f6651afcae7eb4253e52a3310b90af5daef78a8c4929a9bb99d4", // Binance Wallet
  "38f5d18bd8522c244bdd70cb4a68e0e718865155811c043f052fb9f1c51de662", // Bitget Wallet
];

/**
 * The wallet picker opens a wallet with window.open; inside Telegram on Android its link carries the URI encoded twice, which no
 * wallet takes (see singleEncodedWcLink). Every link it opens goes out encoded once. Installed once, before the picker loads.
 */
let openGuarded = false;
function guardWalletLinks() {
  if (openGuarded || typeof window === "undefined") return;
  openGuarded = true;
  const open = window.open.bind(window);
  window.open = (url?: string | URL, target?: string, features?: string) => {
    if (typeof url === "string") {
      const fixed = singleEncodedWcLink(url);
      if (fixed !== url) trace("wallet link encoded once again");
      url = fixed;
    }
    return open(url, target, features);
  };
}

function walletConnect(): Promise<WcProvider> {
  if (!WALLETCONNECT_PROJECT_ID) return Promise.reject(new WalletError("no_wallet"));
  guardWalletLinks();
  wcProvider ??= import("@walletconnect/ethereum-provider")
    .then(({ EthereumProvider }) =>
      EthereumProvider.init({
        projectId: WALLETCONNECT_PROJECT_ID,
        // BSC only: Aster's approval is signed on chain 56
        optionalChains: [56],
        optionalMethods: ["eth_signTypedData_v4", "wallet_switchEthereumChain", "wallet_addEthereumChain", "eth_accounts", "eth_requestAccounts", "eth_chainId"],
        optionalEvents: ["accountsChanged", "chainChanged"],
        showQrModal: true,
        qrModalOptions: {
          themeMode: "dark",
          themeVariables: { "--w3m-z-index": 1000, "--w3m-accent": "#3fc77d" },
          explorerRecommendedWalletIds: FEATURED,
        } as never,
        metadata: {
          name: "TradeXai",
          description: "XENO on your own Aster account", // i18n-ignore: shown by the wallet app
          url: location.origin,
          icons: [`${location.origin}/icon.svg`],
        },
      }),
    )
    .then((p) => p as unknown as WcProvider)
    .catch((e) => {
      wcProvider = null;
      throw walletError(e);
    });
  return wcProvider;
}

/** A WalletConnect session still open from earlier in this open (or a reload), to sign again without picking a wallet. */
export async function existingWalletConnect(): Promise<WalletSession | null> {
  if (!wcProvider) return null;
  try {
    const p = await wcProvider;
    const address = p.session ? p.accounts[0] : undefined;
    return isEvmAddress(address) ? { kind: "walletconnect", address, name: p.session?.peer.metadata.name ?? null, provider: p } : null;
  } catch {
    return null;
  }
}

/** Asks the wallet for its address: the browser wallet's own prompt, or WalletConnect's wallet picker. */
export async function connectWallet(kind: WalletKind): Promise<WalletSession> {
  try {
    if (kind === "injected") {
      const p = injectedProvider();
      if (!p) throw new WalletError("no_wallet");
      const accounts = (await p.request({ method: "eth_requestAccounts" })) as unknown;
      const address = Array.isArray(accounts) ? accounts[0] : undefined;
      if (!isEvmAddress(address)) throw new WalletError("failed", "The wallet gave no address"); // i18n-ignore: an error detail
      return { kind, address, name: injectedName(p), provider: p };
    }
    const p = await walletConnect();
    // a session from an earlier try is used as it is; "Use another wallet" ends it first
    if (!p.session) await p.connect({ optionalChains: [56] });
    const ns = p.session?.namespaces?.eip155;
    trace("session", JSON.stringify({ wallet: p.session?.peer.metadata.name, chains: ns?.chains, methods: ns?.methods, accounts: ns?.accounts?.length }));
    const address = p.accounts[0];
    if (!isEvmAddress(address)) throw new WalletError("failed", "The wallet gave no address"); // i18n-ignore: an error detail
    return { kind, address, name: p.session?.peer.metadata.name ?? null, provider: p };
  } catch (e) {
    throw walletError(e);
  }
}

/** Ends a WalletConnect session (the wallet app drops it too). Nothing to do for a browser wallet. */
export async function endWallet(w: WalletSession | null) {
  if (w?.kind !== "walletconnect") return;
  try {
    await (w.provider as WcProvider).disconnect();
  } catch {}
}

const sameChain = (a: unknown, hex: string) => chainNumber(a) === parseInt(hex, 16);

/**
 * Asks the wallet to move to the chain the typed data names (BSC), adding BSC first when the wallet doesn't know it. Best effort:
 * the chain is inside the signed data, so the wallet's own network doesn't change the signature, and most wallets sign on any
 * network. Only a "no" from the user stops here; any other failure goes on to the signature, and a wallet that does insist on
 * the network says so there (signApproval reads that as `chain`).
 */
export async function ensureChain(w: WalletSession, td: AsterTypedData) {
  const want = signChainHex(td);
  try {
    const current = await w.provider.request({ method: "eth_chainId" });
    trace("eth_chainId", JSON.stringify(current), "want", want);
    if (sameChain(current, want)) return;
    try {
      await w.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: want }] });
      trace("switch ok", JSON.stringify(await w.provider.request({ method: "eth_chainId" }).catch(() => null)));
    } catch (e) {
      const code = errCode(e);
      trace("switch failed", code, errText(e));
      // 4902 (and -32603 on some mobile wallets): the chain isn't added yet
      if (want !== BSC_CHAIN.chainId || !(code === 4902 || code === -32603 || /unrecognized|not (been )?added|unknown chain/i.test(errText(e)))) throw e;
      await w.provider.request({ method: "wallet_addEthereumChain", params: [BSC_CHAIN] });
      trace("add ok");
      await w.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: want }] }).catch((x) => trace("switch after add failed", errCode(x), errText(x)));
    }
  } catch (e) {
    const err = walletError(e);
    trace("network step gave up", err.kind, err.message);
    if (err.kind === "rejected") throw err;
  }
}

// a wallet that won't sign typed data for another chain than its active one (MetaMask's "must match the active chainId")
const CHAIN_MISMATCH = /chain ?id|active chain|wrong network|switch (to )?(the )?(right |correct )?network|unsupported chain/i;

/**
 * The one signature: the server's typed data exactly as received (only EIP712Domain added for v4), from the address it was prepared
 * for. The answer is checked to be a plain 65-byte signature before it goes back.
 */
export async function signApproval(w: WalletSession, td: AsterTypedData): Promise<string> {
  const user = td.message.User;
  if (typeof user === "string" && user.toLowerCase() !== w.address.toLowerCase()) throw new WalletError("account");
  let raw: unknown;
  try {
    raw = await w.provider.request({ method: "eth_signTypedData_v4", params: [w.address, typedDataPayload(td)] });
    trace("signed", typeof raw === "string" ? raw.length : typeof raw);
  } catch (e) {
    trace("sign failed", errCode(e), errText(e));
    const err = walletError(e);
    throw err.kind === "failed" && CHAIN_MISMATCH.test(err.message) ? new WalletError("chain", err.message) : err;
  }
  const sig = normalizeSignature(raw);
  if (!sig) throw new WalletError("signature");
  return sig;
}

/**
 * A link that brings the WalletConnect wallet app forward to approve the signature, when the wallet gave one (https only: Telegram
 * opens nothing else). Its library also tries this by itself, but a phone may block that when it isn't a tap.
 */
export function walletAppLink(w: WalletSession | null): string | null {
  if (w?.kind !== "walletconnect") return null;
  const fromSession = (w.provider as WcProvider).session?.peer.metadata.redirect?.universal;
  let choice: string | undefined;
  try {
    choice = (JSON.parse(localStorage.getItem("WALLETCONNECT_DEEPLINK_CHOICE") ?? "null") as { href?: string } | null)?.href;
  } catch {}
  const link = [fromSession, choice].find((l) => typeof l === "string" && l.startsWith("https://"));
  return link ?? null;
}
