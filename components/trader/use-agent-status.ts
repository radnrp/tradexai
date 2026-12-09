"use client";
import { useQuery } from "@tanstack/react-query";
import { API } from "@/lib/api/client";
import type { Trader } from "@/lib/api/types";
import { fmtTime } from "@/lib/format";
import { t as tr } from "@/lib/i18n";
import { executionState } from "@/lib/labels";
import { qk } from "@/lib/queries";
import { strategyOf, v2EngineState } from "@/lib/strategy";
import { type OrbMode, traderState, tradingSource, trialCard } from "@/lib/trader";

// the plain "working" states, where the engine's own step ("Entry held back by risk rules") says more
const GENERIC = new Set(["scanning", "managing"]);
const ROUTINE_STEPS = new Set(["waiting_for_signal", "position_open"]);
const TRIAL_STOPS = new Set(["trial_draining", "trial_done", "real_funding"]);

/**
 * The agent's state for Home and the Agent page alike: GET /trader's priority order, plus what only the permanent
 * instance knows (the daily loss stop and the engine's current step). One source, so the two screens never disagree.
 */
export function useAgentStatus(t: Trader) {
  const inst = useQuery({ queryKey: qk.instance(t.instanceId), queryFn: () => API.instance(t.instanceId), refetchInterval: 12_000 });
  const i = inst.data;
  const s = traderState(t);
  const generic = GENERIC.has(s.key);
  const halted = !!i?.dailyRiskHalted;
  // XENO v2 (contract 2026-11-11): the platform's kill switch stops new entries for everyone, calmly; and with no trade open, when
  // the next hourly check is. The instance reads both as "waiting_for_signal", so they come from GET /trader's engine step.
  const v2 = v2EngineState(t);
  const paused = !halted && generic && v2 === "halted";
  const nextScan = !halted && !paused && s.key === "scanning" ? (strategyOf(t)?.nextScanAt ?? null) : null;

  // while it trades as usual, say what it's trading with ("XENO is trading on trial"), from GET /trader balances
  const title =
    halted && generic
      ? tr("New trades paused for today")
      : paused
        ? tr("New entries paused for now")
        : generic && i && !ROUTINE_STEPS.has(i.executionState)
          ? executionState(i.executionState)
          : generic
            ? tradingSource(t)
            : s.title;
  // the one sentence that matters most right now, or null when all is routine (the Agent card shows it in a coloured box)
  const note = halted
    ? tr("Daily loss limit reached: no new trades until {time}. Open trades are still managed.", { time: i?.dailyLimitResetsAt ? fmtTime(i.dailyLimitResetsAt) : tr("the next UTC day") })
    : paused
      ? tr("Platform risk control. Open trades are managed as planned.")
      : nextScan
        ? // just the time: that the market was checked and nothing fit is routine, not worth a sentence
          tr("Next check at {time}", { time: fmtTime(nextScan) })
        : s.key === "quota" && s.nextSlotAt
          ? tr("A new trade can open at {time}. Open trades are still managed.", { time: fmtTime(s.nextSlotAt) })
          : generic
            ? null
            : (s.body ?? null);
  // the same, in a few words for the chip under Home's circle (the circle already says what's happening, and for these so does the
  // trial card right below it)
  const onTrialCard = TRIAL_STOPS.has(s.key) && !!trialCard(t.trial, t.engagement.recommendedCta);
  const short = halted
    ? i?.dailyLimitResetsAt
      ? tr("Daily loss limit · resumes at {time}", { time: fmtTime(i.dailyLimitResetsAt) })
      : tr("Daily loss limit · resumes 00:00 UTC")
    : paused
      ? tr("Platform risk control · open trades managed")
      : nextScan
        ? tr("Next market check at {time}", { time: fmtTime(nextScan) })
        : s.key === "quota" && s.nextSlotAt
          ? tr("New trade at {time}", { time: fmtTime(s.nextSlotAt) })
          : generic || onTrialCard
            ? null
            : (s.body ?? null);
  // no new entries for the rest of the day: amber, not the green of a working agent. The kill switch is amber too, but its words
  // stay calm (not a warning): it's a platform decision, not something wrong with the account.
  const mode: OrbMode = (halted || paused) && generic ? "waiting" : s.mode;
  // the user's own pause is a choice, not something wrong: never the warning colour for it alone
  const warn = halted || (!generic && s.tone !== "ok" && !(s.key === "user_paused" && !t.agentControl?.systemPaused));

  return { s, inst, title, note, short, mode, warn };
}
