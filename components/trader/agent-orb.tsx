"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Alert02Icon, ArrowDown02Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import xeno from "@/assets/agents/XENO_robot_icon.svg";
import type { Trader } from "@/lib/api/types";
import { type OrbMode, roiText } from "@/lib/trader";
import { t as tr } from "@/lib/i18n";
import { useFundXeno } from "@/components/deposit/deposit-sheet";
import { type ProfitBubble, type RecentBubble, useRecentProfitBubbles } from "@/components/trader/profit-events";
import { AgentControlButton } from "@/components/trader/agent-control";
import { useAgentStatus } from "@/components/trader/use-agent-status";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

const SIZE = 252;
const DISC = 192;
const COLOR: Record<OrbMode, string> = {
  scanning: "var(--color-primary)",
  managing: "var(--color-primary)",
  waiting: "var(--color-warning)",
  paused: "var(--color-warning)",
  alert: "var(--color-destructive)",
};

/**
 * Home's centrepiece: the agent as a big live circle saying what it's doing. It sweeps while it looks for entries and
 * pulses while trades are open; every new settled profit floats up as a bubble and pops, and between them the account's
 * own profits from the last 7 days rise again, each with its coin and age. The money is on the card below it.
 * Tapping it opens the agent. Under it, the user can pause the agent (new trades) or resume it.
 */
export function AgentOrb({ t, bubbles, onBubbleDone }: { t: Trader; bubbles: ProfitBubble[]; onBubbleDone: (id: string) => void }) {
  const { s, title, short, mode, warn } = useAgentStatus(t);
  const reduce = useReducedMotion();
  const fundXeno = useFundXeno();
  const color = COLOR[mode];
  const live = !reduce && (mode === "scanning" || mode === "managing");
  const ring = (SIZE - DISC) / 2;
  const recent = useRecentProfitBubbles(t.instanceId, !reduce && mode !== "alert", bubbles.length > 0);

  return (
    <section className="flex flex-col items-center">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <div className="absolute inset-4 rounded-full blur-2xl" style={{ background: `radial-gradient(circle, color-mix(in oklab, ${color} 34%, transparent), transparent 70%)` }} aria-hidden />
        <div className="absolute inset-1.5 rounded-full border border-white/8" aria-hidden />
        {mode === "scanning" && !reduce && (
          <motion.div
            aria-hidden
            className="absolute inset-1.5 rounded-full"
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, color-mix(in oklab, ${color} 45%, transparent) 70deg, transparent 72deg)`,
              mask: "radial-gradient(circle, transparent 62%, black 63%)",
              WebkitMask: "radial-gradient(circle, transparent 62%, black 63%)",
            }}
            animate={{ rotate: 360 }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          />
        )}
        {live &&
          [0, 1].map((k) => (
            <motion.span
              key={k}
              aria-hidden
              className="absolute rounded-full border"
              style={{ inset: ring, borderColor: color }}
              animate={{ scale: [1, 1.3], opacity: [0.45, 0] }}
              transition={{ duration: 2.6, delay: k * 1.3, repeat: Infinity, ease: "easeOut" }}
            />
          ))}
        {live && (
          <motion.div aria-hidden className="absolute inset-1.5" animate={{ rotate: 360 }} transition={{ duration: 9, repeat: Infinity, ease: "linear" }}>
            <span className="absolute left-1/2 top-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
          </motion.div>
        )}

        <Link
          href="/agents"
          aria-label={tr("Agent: {title}. Open the agent", { title })}
          // green only while it's working; paused or waiting reads neutral, so the centre never contradicts the ring
          className={`absolute grid place-items-center rounded-full text-white ring-1 ring-white/10 transition-transform duration-150 active:scale-[0.97] ${
            mode === "scanning" || mode === "managing" ? "hero-gradient shadow-[0_24px_60px_-24px_rgb(2_233_73/0.45)]" : "bg-surface-raised"
          }`}
          style={{ inset: ring }}
        >
          <span className="flex flex-col items-center px-6 text-center">
            <Image src={xeno} alt="" width={56} height={56} className={mode === "paused" ? "opacity-60 grayscale" : ""} />
            <span className="mt-2 line-clamp-2 text-body font-semibold leading-tight">{title}</span>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-caption text-white/80 tabular-nums">
              <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden />
              {tr("{progress} trades open", { progress: `${t.quota.openPositions}/${t.quota.maxOpenPositions}` })}
            </span>
          </span>
        </Link>

        {/* the last 7 days' profits on repeat: decoration, so screen readers only hear the new ones below */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {recent.bubbles.map((b) => (
            <RecentBubbleView key={b.key} b={b} onDone={recent.done} />
          ))}
        </div>

        {/* real profits only, as they settle */}
        <div className="pointer-events-none absolute inset-0" role="status" aria-live="polite">
          {bubbles.map((b) => (
            <Bubble key={b.id} b={b} onDone={onBubbleDone} />
          ))}
        </div>
      </div>

      {/* under the circle, one centred column of one width: why it's in this state (plain text unless it's a warning), then the
          one action, so the line and the button line up instead of two pills of different sizes */}
      <div className="mt-2 flex w-full max-w-64 flex-col items-center gap-3">
        {short && (
          <p
            role={warn ? "alert" : "status"}
            className={`inline-flex max-w-full items-center gap-1.5 text-center text-label tabular-nums ${warn ? "rounded-2xl bg-warning/10 px-3 py-1.5 text-warning" : "text-muted-foreground"}`}
          >
            <Icon icon={warn ? Alert02Icon : InformationCircleIcon} size={14} className="shrink-0" />
            <span className="line-clamp-2">{short}</span>
          </p>
        )}
        {s.cta === "deposit" && (
          <Button size="sm" block icon={<Icon icon={ArrowDown02Icon} size={16} />} onClick={() => fundXeno()}>
            {tr("Deposit to trade")}
          </Button>
        )}
        <AgentControlButton t={t} className="flex w-full flex-col items-center text-center" />
      </div>
    </section>
  );
}

// a stable sideways drift per bubble, so they don't all rise on the same line
const drift = (id: string) => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) % 41) - 20;
const SPARKS = Array.from({ length: 8 }, (_, k) => (k / 8) * Math.PI * 2);

/** "+2.40%" over "SOL · 3 hours ago" drifts up out of the circle to one side and fades: lighter than a new profit's bubble. */
function RecentBubbleView({ b, onDone }: { b: RecentBubble; onDone: (key: string) => void }) {
  return (
    <motion.div
      className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2"
      initial={{ y: 0, x: 0, opacity: 0, scale: 0.5 }}
      animate={{ y: -150, x: b.side * (36 + (Math.abs(drift(b.key)) % 24)), opacity: [0, 1, 1, 0], scale: [0.5, 1, 1, 1.08] }}
      transition={{ duration: 2.8, ease: [0.22, 0.8, 0.36, 1], opacity: { duration: 2.8, times: [0, 0.12, 0.78, 1] }, scale: { duration: 2.8, times: [0, 0.12, 0.78, 1] } }}
      onAnimationComplete={() => onDone(b.key)}
    >
      <span className="flex flex-col items-center whitespace-nowrap rounded-2xl border border-primary/30 bg-surface/90 px-3 py-1.5 shadow-[0_8px_24px_-8px_rgb(2_233_73/0.45)] backdrop-blur-sm">
        <span className="text-body-sm font-bold text-primary tabular-nums">
          <bdi>{roiText(b.roi)}</bdi>
        </span>
        <span className="text-caption text-muted-foreground">
          {b.coin} · {b.when}
        </span>
      </span>
    </motion.div>
  );
}

/** A new profit's ROI ("+2.40%") rises out of the circle, then pops in a small burst. */
function Bubble({ b, onDone }: { b: ProfitBubble; onDone: (id: string) => void }) {
  const [popped, setPopped] = useState(false);
  useEffect(() => {
    if (!popped) return;
    const t = setTimeout(() => onDone(b.id), 650);
    return () => clearTimeout(t);
  }, [popped, onDone, b.id]);

  return (
    <motion.div
      className="absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2"
      initial={{ y: 0, x: 0, opacity: 0, scale: 0.4 }}
      animate={{ y: -168, x: drift(b.id), opacity: 1, scale: 1 }}
      transition={{ duration: 1.7, delay: b.delay, ease: [0.22, 0.8, 0.36, 1] }}
      onAnimationComplete={() => setPopped(true)}
    >
      <motion.span
        className="relative block whitespace-nowrap rounded-full bg-primary px-3.5 py-1.5 text-body-sm font-bold text-primary-foreground tabular-nums shadow-[0_8px_24px_-6px_rgb(2_233_73/0.7)]"
        style={{ backgroundImage: "radial-gradient(circle at 30% 25%, rgb(255 255 255/0.45), transparent 45%)" }}
        animate={popped ? { scale: 1.4, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={{ duration: 0.22 }}
      >
        <bdi>{roiText(b.roiPercent)}</bdi>
      </motion.span>
      {popped && (
        <>
          <motion.span
            aria-hidden
            className="absolute left-1/2 top-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary"
            initial={{ scale: 0.4, opacity: 0.9 }}
            animate={{ scale: 1.9, opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
          {SPARKS.map((a) => (
            <motion.span
              key={a}
              aria-hidden
              className="absolute left-1/2 top-1/2 size-1.5 rounded-full bg-primary"
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x: Math.cos(a) * 42, y: Math.sin(a) * 42, opacity: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
            />
          ))}
        </>
      )}
    </motion.div>
  );
}
