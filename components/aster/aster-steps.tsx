"use client";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import type { AsterStatus } from "@/lib/api/types";
import { asterSteps, type AsterStep } from "@/lib/aster";
import { t } from "@/lib/i18n";
import { haptic } from "@/lib/telegram";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Card } from "@/components/ui/primitives";
import { GOLD } from "@/components/pro/pro-showcase";

/**
 * The exchange's three steps as one vertical stepper (UI rules §5): done (green tick), current (highlighted, the only one with a
 * button), waiting (spinner: on Aster or the deposit, nothing to tap) and upcoming (dimmed). Progress next to the title. The same
 * component on the hub and on the dashboard, so the steps never look two ways.
 */
export function AsterSteps({ s, className = "", premium }: { s: AsterStatus; className?: string; premium?: boolean }) {
  const { steps, done } = asterSteps(s);
  return (
    <Card className={`p-4 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-body font-semibold">{t("Steps to start")}</h2>
        <span className={`text-label font-semibold tabular-nums ${premium ? "text-warning" : "text-primary"}`}>{t("{done} of {total}", { done, total: steps.length })}</span>
      </div>
      {/* polite: a step finishing on its own (Aster confirming, a deposit arriving) is read out */}
      <ol className="mt-3 flex flex-col" aria-live="polite">
        {steps.map((step, i) => (
          <StepRow key={step.key} step={step} n={i + 1} last={i === steps.length - 1} premium={premium} />
        ))}
      </ol>
    </Card>
  );
}

function StepRow({ step, n, last, premium }: { step: AsterStep; n: number; last: boolean; premium?: boolean }) {
  const current = step.state === "current";
  // said in words for screen readers; the marker shows it to the eye
  const said = { done: t("Done"), current: t("Current step"), waiting: t("Waiting"), upcoming: t("Next") }[step.state];
  return (
    <li className="flex gap-3" aria-current={current ? "step" : undefined}>
      <div className="flex flex-col items-center">
        <span className={step.state === "upcoming" ? "opacity-60" : undefined}>
          <Marker step={step} n={n} premium={premium} />
        </span>
        {!last && <span className={`my-1 w-0.5 flex-1 rounded-full ${step.state === "done" ? "bg-primary/60" : "bg-border"}`} aria-hidden />}
      </div>
      <div className={`min-w-0 flex-1 ${last ? "" : "pb-4"}`}>
        <h3 className={`text-body-sm font-semibold ${step.state === "done" || step.state === "upcoming" ? "text-muted-foreground" : ""}`}>
          {step.title}
          <span className="sr-only"> ({said})</span>
        </h3>
        <p className="mt-0.5 text-label font-normal text-muted-foreground">{step.text}</p>
        {current && step.action && (
          <Button
            as="a"
            href={step.action.href}
            size="sm"
            className={`mt-2.5 ${premium ? "text-[#1a1408]!" : ""}`}
            style={premium ? { backgroundImage: GOLD } : undefined}
            onClick={() => haptic.tap()}
          >
            {step.action.label}
          </Button>
        )}
      </div>
    </li>
  );
}

function Marker({ step, n, premium }: { step: AsterStep; n: number; premium?: boolean }) {
  if (step.state === "done")
    return (
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden>
        <Icon icon={Tick02Icon} size={14} strokeWidth={3} />
      </span>
    );
  if (step.state === "waiting")
    return (
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-warning/12" aria-hidden>
        <span className="size-3.5 animate-spin rounded-full border-2 border-warning border-t-transparent" />
      </span>
    );
  return (
    <span
      aria-hidden
      className={`grid size-7 shrink-0 place-items-center rounded-full text-label font-bold tabular-nums ${step.state === "current" ? (premium ? "bg-warning/15 text-warning ring-2 ring-warning" : "bg-primary/15 text-primary ring-2 ring-primary") : "bg-surface-raised text-muted-foreground"}`}
    >
      {n}
    </span>
  );
}
