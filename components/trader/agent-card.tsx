"use client";
import { Alert02Icon, ArrowDown02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { rrText, targetRROf } from "@/lib/agent-info";
import type { Trader } from "@/lib/api/types";
import { instanceStatus } from "@/lib/labels";
import { add, fmt } from "@/lib/money";
import { useStatement } from "@/lib/queries";
import { isTrailing, strategyName, strategyOf } from "@/lib/strategy";
import { trialUsage } from "@/lib/trader";
import { t as tr } from "@/lib/i18n";
import { Cell, EntryCheck } from "@/components/agents/shared";
import { useFundXeno } from "@/components/deposit/deposit-sheet";
import { StatusOrb } from "@/components/trader/status";
import { AgentControlButton } from "@/components/trader/agent-control";
import { useAgentStatus } from "@/components/trader/use-agent-status";
import { PnlAmount } from "@/components/trading/pnl";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card, Pill } from "@/components/ui/primitives";

/**
 * The agent as one account: what it's doing (with a short chip when something matters), the balance (without the Trial grant,
 * same as Wallet) beside the total P&L, then closed and open P&L and the win rate, then Deposit when it needs money and Pause/Resume.
 * The server runs the account; the user can only pause and resume new entries (open trades are always managed).
 * Total P&L is realized + open from GET /trader, never "value − first deposit", so deposits never look like profit.
 * Both are personal (losses the Trial grant covered are left out); win rate stays the actual one.
 */
export function AgentCard({ t }: { t: Trader }) {
  const { s, inst, title, note, mode, warn } = useAgentStatus(t);
  // win rate of this agent's own settled trades
  const st = useStatement("all", t.instanceId);
  const fundXeno = useFundXeno();
  const i = inst.data;
  // the user's own pause doesn't change the account's status, so the pill says it from agentControl
  const pill = instanceStatus(t.agentControl?.userPaused ? "paused" : t.status);
  // XENO v2: no fixed target and no hourly entry counter; its name goes in the caption instead
  const v2 = isTrailing(t);
  const name = strategyName(strategyOf(t)?.key);
  const rr = i && !v2 ? targetRROf(i) : null;

  const realized = t.pnl.realizedNet;
  const open = t.pnl.unrealizedNetEstimate;
  // unknown open P&L keeps the total pending rather than pretending it's zero
  const total = open == null ? null : add(realized, open);
  const wr = st.data?.observedWinrate;
  const balance = t.balances.nonTrialEquity;

  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <StatusOrb mode={mode} size={44} />
        <div className="min-w-0 flex-1">
          <div className="text-caption text-muted-foreground">
            {rr != null ? tr("Agent · target R/R {rr}", { rr: rrText(rr) }) : v2 && name ? tr("Agent · {name}", { name }) : tr("Agent")}
          </div>
          <div className="line-clamp-2 text-body-sm font-semibold leading-snug" role="status">
            {title}
          </div>
        </div>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </div>
      {/* what matters right now, in its own coloured box across the card: amber when it's a warning, blue otherwise */}
      {note && (
        <div className={`mt-3 flex w-full items-start justify-start gap-2 rounded-md px-3 py-2 text-start text-label font-medium ${warn ? "bg-warning/12 text-warning" : "bg-info/12 text-info"}`}>
          <Icon icon={warn ? Alert02Icon : InformationCircleIcon} size={16} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{note}</span>
        </div>
      )}
      {/* while the user has paused entries there's no entry check to explain */}
      {i?.entryRejection && t.status === "active" && !t.agentControl?.userPaused && <EntryCheck r={i.entryRejection} trading={i.openPositions > 0} />}

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-caption text-muted-foreground">{tr("Account balance (USDT)")}</div>
          <div className={`text-display tabular-nums ${balance == null ? "text-muted-foreground" : ""}`}>{balance == null ? "—" : fmt(balance)}</div>
        </div>
        <div className="shrink-0 text-end">
          <div className="text-caption text-muted-foreground">{tr("Total PnL (USDT)")}</div>
          <div className="text-h2">
            <PnlAmount value={total} />
          </div>
        </div>
      </div>
      {balance == null && <p className="mt-1 text-caption text-muted-foreground">{tr("Updating…")}</p>}

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-3">
        <Cell label={tr("Closed PnL (USDT)")}>
          <PnlAmount value={realized} />
        </Cell>
        <Cell label={tr("Open PnL (USDT)")}>
          <PnlAmount value={open} />
        </Cell>
        <Cell label={st.data ? tr("Win rate ({n})", { n: st.data.realized.closed_trades }) : tr("Win rate")}>{wr == null ? "—" : `${Number(wr).toFixed(0)}%`}</Cell>
      </dl>

      {!v2 && (
        <p className="mt-3 text-caption text-muted-foreground tabular-nums">
          {tr("{used} of {limit} new trades in the last hour", { used: t.quota.entriesLastHour, limit: t.quota.hourlyEntryLimit })}
        </p>
      )}
      {t.trial && t.trial.status !== "converted" && <p className="mt-0.5 text-caption text-muted-foreground tabular-nums">{tr("Trial: {usage}", { usage: trialUsage(t.trial) })}</p>}

      {s.cta === "deposit" && (
        <Button size="sm" block className="mt-3.5" icon={<Icon icon={ArrowDown02Icon} size={16} />} onClick={() => fundXeno()}>
          {tr("Deposit")}
        </Button>
      )}
      <AgentControlButton t={t} className="mt-3.5" />
    </Card>
  );
}
