import { test } from "node:test";
import assert from "node:assert/strict";
import type { AgentControl, ProInfo } from "./api/types";
import { isProStartParam, proEnded, proLanding, proMode, riskTierLabel, signedPct } from "./pro.ts";

const pro = (p: Partial<ProInfo>): ProInfo => ({ enabled: true, active: false, expiresAt: null, riskTier: "normal", connection: "none", view: "normal", ...p });
const control = (c: Partial<AgentControl>): AgentControl => ({
  userPaused: false,
  userPausedAt: null,
  systemPaused: false,
  systemPauseReason: null,
  entriesActive: true,
  canPause: true,
  canResume: false,
  openPositionsManaged: true,
  pausedBy: null,
  ...c,
});

test("the view comes from pro alone: off without it or while the server has it off", () => {
  assert.equal(proMode(null), "off");
  assert.equal(proMode({}), "off");
  assert.equal(proMode({ pro: null }), "off");
  assert.equal(proMode({ pro: pro({ enabled: false, view: "pro" }) }), "off");
  assert.equal(proMode({ pro: pro({}) }), "normal");
  assert.equal(proMode({ pro: pro({ active: true, view: "pro" }) }), "pro");
});

test("a link to PRO opens PRO once it runs, the upgrade page before, nothing while it's off", () => {
  assert.equal(proLanding("pro"), "/agents");
  assert.equal(proLanding("normal"), "/pro");
  assert.equal(proLanding("off"), null);
});

test("PRO start params (guide §6)", () => {
  for (const s of ["pro", "aster", "cmp_launch_pro", "cmp_a-b_pro", `ntf_${"a".repeat(32)}_pro`]) assert.equal(isProStartParam(s), true, s);
  for (const s of [undefined, null, "", "normal", "cmp_launch", "cmp__pro_x", `ntf_${"a".repeat(32)}_home`, "doc_terms", "proo"]) assert.equal(isProStartParam(s), false, String(s));
});

test("the PRO-ended card only once PRO is over and the server lets the in-app agent resume", () => {
  const ended = { pro: pro({}), agentControl: control({ userPaused: true, pausedBy: "pro", canResume: true, canPause: false }) };
  assert.equal(proEnded(ended), true);
  // still running: no resume
  assert.equal(proEnded({ ...ended, pro: pro({ active: true, view: "pro" }), agentControl: control({ userPaused: true, pausedBy: "pro", canResume: false }) }), false);
  // the user's own pause isn't PRO's
  assert.equal(proEnded({ ...ended, agentControl: control({ userPaused: true, pausedBy: "user", canResume: true }) }), false);
  // PRO off at the server: nothing of PRO
  assert.equal(proEnded({ ...ended, pro: pro({ enabled: false }) }), false);
  assert.equal(proEnded(null), false);
});

test("risk tiers read as the app names them; an unknown one as the default", () => {
  assert.equal(riskTierLabel("low"), "Low risk");
  assert.equal(riskTierLabel("normal"), "Normal");
  assert.equal(riskTierLabel("high"), "High risk");
  assert.equal(riskTierLabel("aggressive"), "Aggressive");
  assert.equal(riskTierLabel(undefined), "Normal");
  assert.equal(riskTierLabel("extreme"), "Normal");
});

test("backtest figures as signed percentages", () => {
  assert.equal(signedPct("66"), "+66%");
  assert.equal(signedPct("-9"), "−9%");
  assert.equal(signedPct("0"), "0%");
  assert.equal(signedPct("x"), "—");
});
