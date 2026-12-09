"use client";
import { useState } from "react";
import {
  Alert02Icon,
  Award01Icon,
  Calculator01Icon,
  ChartIncreaseIcon,
  Clock01Icon,
  Coins01Icon,
  DashboardSpeed01Icon,
  GiftIcon,
  PlayCircleIcon,
  RoboticIcon,
  Shield01Icon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import type { DocSet } from "@/lib/docs";
import { t as tr } from "@/lib/i18n";
import { useTrader } from "@/lib/queries";
import { haptic } from "@/lib/telegram";
import { DocArticle, type SectionIcon } from "@/components/docs/doc-view";
import { AgentTour } from "@/components/trader/agent-tour";
import { CalculatorDialog } from "@/components/trader/calculator";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { FlowHeader, Page } from "@/components/ui/primitives";

const GREEN = "bg-primary/12 text-primary";
const BLUE = "bg-info/14 text-info";
const AMBER = "bg-warning/12 text-warning";
const RED = "bg-destructive/12 text-destructive";

// content/docs/agent-info.md's sections, in order (both languages share it; a docs test keeps them in step)
const SECTION_ICONS: SectionIcon[] = [
  { icon: Clock01Icon, tone: BLUE }, // how XENO works
  { icon: ChartIncreaseIcon, tone: GREEN }, // strategy
  { icon: Target02Icon, tone: AMBER }, // exiting a trade
  { icon: Award01Icon, tone: GREEN }, // what to expect
  { icon: DashboardSpeed01Icon, tone: BLUE }, // size and risk
  { icon: Shield01Icon, tone: GREEN }, // protection
  { icon: Coins01Icon, tone: BLUE }, // costs
  { icon: GiftIcon, tone: AMBER }, // on the trial
  { icon: Alert02Icon, tone: RED }, // risks
];

/**
 * Agent info (Agent → Agent info): how XENO trades, written as a document (content/docs/agent-info.md), with the tutorial and the
 * calculator at the end. The text doesn't wait for GET /trader; only the two tools need it.
 */
export function AgentInfoDoc({ docs }: { docs: DocSet }) {
  const trader = useTrader();
  const t = trader.data;
  const [tour, setTour] = useState(false);
  const [calc, setCalc] = useState(false);
  return (
    <Page nav={false}>
      <FlowHeader title={tr("Agent info")} />
      <DocArticle docs={docs} icon={RoboticIcon} sectionIcons={SECTION_ICONS} />

      <div className="mt-8 grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          disabled={!t}
          icon={<Icon icon={PlayCircleIcon} size={18} />}
          onClick={() => {
            haptic.tap();
            setTour(true);
          }}
        >
          {tr("Tutorial")}
        </Button>
        <Button
          variant="secondary"
          icon={<Icon icon={Calculator01Icon} size={18} />}
          onClick={() => {
            haptic.tap();
            setCalc(true);
          }}
        >
          {tr("Calculator")}
        </Button>
      </div>
      {t && <AgentTour open={tour} t={t} onClose={() => setTour(false)} />}
      <CalculatorDialog open={calc} onClose={() => setCalc(false)} balance={t?.balances.nonTrialEquity} />
    </Page>
  );
}
