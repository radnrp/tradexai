import type { ProInfo, RiskTierName, Trader } from "./api/types";
import type { Key } from "./i18n/index.ts";

// TradeXai PRO (guide 2026-12-08): the Aster mode offered as an upgrade of the app. The server decides everything: `pro.enabled`
// whether anything of PRO shows at all, `pro.view` which app the user sees. Nothing here is worked out on the device.

/** off: PRO isn't on at the server (or an older API), so no PRO anywhere; normal: the in-app agent, with a way to upgrade; pro: the PRO app. */
export type ProMode = "off" | "normal" | "pro";

export function proMode(t: { pro?: ProInfo | null } | null | undefined): ProMode {
  const p = t?.pro;
  if (!p?.enabled) return "off";
  return p.view === "pro" ? "pro" : "normal";
}

/** The upgrade page (what PRO is, the setup steps, the plans). In the PRO view the Agent tab is PRO's home instead. */
export const PRO_PAGE = "/pro";
/** Where PRO lives for a user in the PRO view. */
export const PRO_HOME = "/agents";

/** Where a link to PRO lands: the PRO page once it's running, otherwise the upgrade page; null while PRO is off. */
export function proLanding(mode: ProMode): string | null {
  if (mode === "off") return null;
  return mode === "pro" ? PRO_HOME : PRO_PAGE;
}

/**
 * Start params that open PRO (guide §6): the bot's PRO buttons (`pro`), old Aster messages (`aster`), a PRO campaign
 * (`cmp_<code>_pro`) and a PRO offer notification (`ntf_<token>_pro`). The server says the same through the sign-in's `landing`.
 */
export function isProStartParam(start: string | null | undefined): boolean {
  if (!start) return false;
  return start === "pro" || start === "aster" || /^cmp_[a-zA-Z0-9_-]+_pro$/.test(start) || /^ntf_[a-f0-9]{32}_pro$/.test(start);
}

/**
 * PRO ended and the in-app agent is still paused by it (guide §2): the user picks renew or carry on with the in-app agent. Only
 * once the server allows the resume, so never while PRO is still running.
 */
export function proEnded(t: Pick<Trader, "pro" | "agentControl"> | null | undefined): boolean {
  const c = t?.agentControl;
  return proMode(t) === "normal" && c?.pausedBy === "pro" && c.canResume === true && c.userPaused === true;
}

/** The in-app agent is paused because PRO is running: its own pause and resume aren't the user's to use then. */
export const pausedForPro = (t: Pick<Trader, "agentControl"> | null | undefined) => t?.agentControl?.pausedBy === "pro";

export const RISK_TIERS: RiskTierName[] = ["low", "normal", "high", "aggressive"];
export const isRiskTier = (v: unknown): v is RiskTierName => typeof v === "string" && (RISK_TIERS as string[]).includes(v);

/** The tier's name as the app shows it; the default (normal) when the server sends none or one this build doesn't know. */
export function riskTierLabel(v: string | null | undefined): Key {
  switch (isRiskTier(v) ? v : "normal") {
    case "low":
      return "Low risk";
    case "high":
      return "High risk";
    case "aggressive":
      return "Aggressive";
    default:
      return "Normal";
  }
}

/** "66" → "+66%", "-9" → "−9%": the backtest's figures as signed percentages. Display only. */
export function signedPct(v: string): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
}
