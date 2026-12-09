# Agent tab declutter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A calm, minimal TradeXai side of the Agent tab (balance, profit/loss, 14-day trend, status, pause), compact trade cards, one
name per section ("TradeXai balance", "Aster"), and the Aster "not enough balance" error shown next to Pay.

**Architecture:** Re-arrange existing components in place; the moved parts go into native `<details>` sections. One new pure helper
(`recentDays`) with node tests, one new display component (`RecentDays`). No new API calls: the card already loads GET /trader,
the instance and the "all" statement.

**Tech Stack:** Next.js 16 (app router, client components), React 19, Tailwind 4, TanStack Query 5, `node --test` for lib tests.

**Spec:** `docs/superpowers/specs/2026-11-24-agent-tab-declutter-design.md`

## Global Constraints

- Never run `next build`, `npm i` or `yarn` in `/www/tradeXai`: prod serves its `.next` live on :3056. Builds happen in a scratchpad copy.
- If `next dev` (:3054, dev.tradexai.pro, live to testers) is running, never leave an import of a missing export between edits:
  create a file before importing it; remove imports before removing an export.
- Every `t()`/`tx()` key exists in `lib/i18n/fa.ts` with the same `{placeholders}` (`Key = keyof typeof fa`; `lib/i18n.test.ts`).
  Persian uses Persian digits (۱۴) and transliterated trading terms (ترید, لانگ); this card's P&L reads «سود و ضرر».
- Balance is `t.balances.nonTrialEquity`, labelled "Account balance (USDT)"; P&L is the personal `t.pnl.*`. Never count the Trial grant.
- RTL-safe: logical classes only (`ms-`, `ps-`, `text-start`), numbers `tabular-nums`, values through `t()`/`tx()` so they're isolated.
- Touch targets ≥ 44px (`min-h-11`) for every new tappable row.
- No commits: the working tree carries the user's other uncommitted work; the user commits.
- Checks per task: `npm test`, `npx tsc --noEmit`, `npx eslint <changed files>` (all safe in place).

## Review Focus

1. **Persian at 320–360px:** the "closed · open" line, the trades-count line and the strip label wrap without splitting a number from its sign; the strip runs `dir="ltr"` like Statement's daily chart. Checked in Task 6 (fa, 360px screenshots).
2. **Missing data:** balance null ("—" + "Updating…"), open P&L null ("Pending"), statement still loading (no count line, no strip), `performance.status` not `"available"` (no ROI), 0 closed trades (no count line, no strip). Checked in Task 6 with a fixture per state.
3. **Trial user:** the Trial-grant note and Trial usage still exist (inside Account details) and the balance excludes the grant. Task 6 trial fixture.
4. **Aster error in the bar:** a long detail plus the Deposit button fits at 320px, the page's last FAQ item can still scroll above the taller bar, and picking another plan clears the error. Task 6.
5. **Trade card collapsed:** an open trade with a delayed or missing price still shows its warning pill; a closed trade with funding pending still says so in its P&L label. Task 6.

---

### Task 1: One name per section

**Files:**
- Modify: `app/agents/page.tsx:97-98` (Segmented labels), `components/aster/aster-entry.tsx:42,62`, `app/aster/connect/page.tsx:9`, `app/aster/history/page.tsx:7`
- Modify: `lib/i18n/fa.ts` (add new keys; delete `"Aster exchange"`, `"TradeXai account"`, `"Connect Aster exchange"`, `"Aster exchange history"` once unused)
- Test: `lib/i18n.test.ts`

**Interfaces:** Produces fa keys `"TradeXai balance"`, `"Aster"`, `"Aster history"` (`"Connect Aster"` already exists).

- [ ] **Step 1: Write the failing test** in `lib/i18n.test.ts`:

```ts
test("each section has one name: TradeXai balance and Aster", () => {
  assert.equal(fa["TradeXai balance"], "موجودی TradeXai");
  assert.equal(fa["Aster"], "Aster");
  assert.equal(fa["Aster history"], "تاریخچهٔ Aster");
  assert.ok(!("Aster exchange" in fa) && !("TradeXai account" in fa));
  const left = SCREENS_TSX().filter((f) => /"Aster exchange|"TradeXai account"/.test(readFileSync(f, "utf8")));
  assert.deepEqual(left, []);
});
```
(`SCREENS_TSX` = the same recursive `.tsx` listing of `app` and `components` that `lib/i18n-coverage.test.ts` builds; import `readdirSync`/`readFileSync` from `node:fs`.)

- [ ] **Step 2:** `npm test` → FAIL on the missing keys.
- [ ] **Step 3:** Add `"TradeXai balance": "موجودی TradeXai"`, `"Aster": "Aster"`, `"Aster history": "تاریخچهٔ Aster"` to fa.ts; switch the four source sites to `"TradeXai balance"`, `"Aster"` (tab and both entry-card spots), `"Connect Aster"`, `"Aster history"`; then delete the four old keys. Update the `app/agents/page.tsx` doc comment ("TradeXai balance or Aster").
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit` → PASS, no errors.

---

### Task 2: `recentDays` helper

**Files:**
- Modify: `lib/trade-stats.ts` (append)
- Test: `lib/trade-stats.test.ts`

**Interfaces:**
- Produces: `export type DayResult = { day: string; net: string | null }` and
  `export function recentDays(days: readonly { day: string; net: string }[], n: number, today: string): DayResult[]` —
  the `n` UTC days ending `today` (`YYYY-MM-DD`), oldest first; `net` is that day's value or `null` when it has none; rows outside the window are ignored.

- [ ] **Step 1: Write the failing tests:**

```ts
test("recentDays: n days ending today, oldest first, gaps are null", () => {
  const r = recentDays([{ day: "2026-11-20", net: "5" }, { day: "2026-11-24", net: "-2" }], 5, "2026-11-24");
  assert.deepEqual(r, [
    { day: "2026-11-20", net: "5" }, { day: "2026-11-21", net: null }, { day: "2026-11-22", net: null },
    { day: "2026-11-23", net: null }, { day: "2026-11-24", net: "-2" },
  ]);
});
test("recentDays: ignores days outside the window and crosses month ends", () => {
  const r = recentDays([{ day: "2026-10-01", net: "9" }, { day: "2026-10-31", net: "1" }], 3, "2026-11-01");
  assert.deepEqual(r.map((d) => d.day), ["2026-10-30", "2026-10-31", "2026-11-01"]);
  assert.deepEqual(r.map((d) => d.net), [null, "1", null]);
});
test("recentDays: no rows gives n empty days", () => assert.ok(recentDays([], 14, "2026-11-24").every((d) => d.net === null)));
```

- [ ] **Step 2:** `npm test` → FAIL ("recentDays is not a function"/import error).
- [ ] **Step 3:** Implement with UTC date arithmetic (`Date.UTC` from the `today` parts, step back one day per slot, `toISOString().slice(0, 10)`).
- [ ] **Step 4:** `npm test` → PASS.

---

### Task 3: The calm agent card (TradeXai side)

**Files:**
- Create: `components/trader/recent-days.tsx`
- Modify: `components/trader/agent-card.tsx` (whole render), `components/statement/trades.tsx` (`showResult` prop), `app/agents/page.tsx` (pass it), `lib/i18n/fa.ts`

**Interfaces:**
- Consumes: `recentDays`, `DayResult` (Task 2); `dailyNet(daily, [])` from `components/statement/data.ts`; `utcDayKey` from `lib/format.ts`; `roiText` from `lib/trader.ts`.
- Produces: `export function RecentDays({ daily, className }: { daily: Statement["daily"]; className?: string })`;
  `Trades` gains `showResult?: boolean` (default `true`).

- [ ] **Step 1: fa keys** (add first, so every later step compiles):
  `"Profit / loss (USDT)": "سود و ضرر (USDT)"`, `"Closed {closed} · open {open}": "بسته {closed} · باز {open}"`,
  `"{n} closed trades: {wins} in profit · {losses} in loss": "{n} ترید بسته: {wins} سود · {losses} ضرر"`,
  `"Last 14 days": "۱۴ روز اخیر"`, `"Profit and loss, last 14 days": "سود و ضرر ۱۴ روز اخیر"`, `"Account details": "جزئیات حساب"`.
- [ ] **Step 2: `RecentDays`.** `recentDays(dailyNet(daily, []), 14, utcDayKey(Date.now()))`; render nothing when every `net` is null. Header row: "Last 14 days" (caption, muted) and the sum of non-null days as `PnlAmount` with `unit="USDT"`. Below, `dir="ltr"` `role="img"` `aria-label={t("Profit and loss, last 14 days")}`: 14 equal columns, h-10, a 1px zero line in the middle, each bar up (`bg-primary`) or down (`bg-destructive`) scaled to the largest `|net|` (min 2px when non-zero); null days show nothing above the line.
- [ ] **Step 3: Card render, top to bottom** (`Card p-4`):
  1. Status row: `StatusOrb size={40}`, `title` (`role="status"`), `Pill` — no caption above the title (drop the "Agent · target R/R" line and its now-unused imports).
  2. `note` as today.
  3. "Account balance (USDT)" + `text-display` number (unchanged logic, incl. "Updating…").
  4. `mt-4 border-t pt-3`: a row "Profit / loss (USDT)" ↔ `PnlAmount value={total}` in `text-h2`; under it a caption
     `tx("Closed {closed} · open {open}", …)` where `closed` is `PnlAmount(realized)` followed by ` (roiText(t.performance.roiPercent))`
     only when `t.performance.status === "available"`, and `open` is `PnlAmount(open)`; then, when `st.data` and
     `st.data.realized.closed_trades > 0`, `t("{n} closed trades: {wins} in profit · {losses} in loss", { n, wins, losses })`.
  5. `st.data && <RecentDays daily={st.data.daily} className="mt-4" />`.
  6. Deposit button when `s.cta === "deposit"`, then `AgentControlButton` (unchanged).
  7. `<details className="group mt-3 border-t border-border">` with a `summary` row (`min-h-11`, "Account details", chevron rotating on `group-open`, no marker) holding, in order: `EntryCheck` (same condition as today), `MoneySplit` or its skeleton, the Trial-grant note, the hourly line (`!v2`), the Trial usage line.
- [ ] **Step 4: Trades.** Add `showResult = true` to `Trades` and guard the result row with it; on `app/agents/page.tsx` render `<Trades range="all" showAgent={false} showResult={false} />`.
- [ ] **Step 5:** `npm test`, `npx tsc --noEmit`, `npx eslint components/trader app/agents components/statement` → PASS / clean (the i18n coverage test proves no bare English).

---

### Task 4: Compact trade card

**Files:**
- Modify: `components/trading/position-card.tsx`, `lib/i18n/fa.ts` (only if a key is missing)

**Interfaces:** `PositionCard` props unchanged (used by `components/statement/trades.tsx` and `app/agents/[id]/page.tsx`).

- [ ] **Step 1: Summary (always visible):** header row without the "Isolated" badge (keep symbol, chart icon, "Long 5×", elapsed / close reason); the P&L + ROI + share row; the valuation `Pill` for an open trade whose price isn't live; `RangeBar` / `TrailLine` for open trades. Remove the 6-cell `<dl>` and the local `Cell` if unused.
- [ ] **Step 2: Details:** the toggle reads `tr("Details")`. Its first rows, before "PnL before fees": "Size (USDT)", "Margin (USDT)" (value `fmt(margin)` + ` · ${tr("Isolated")}` when `lev != null`), open: "Liq. price (USDT)" / closed: "Held for", "Entry price (USDT)", open: "Mark price (USDT)" with the delayed dot / closed: "Exit price (USDT)". Leave the existing "Opened"/"Closed" rows as the time.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit`, `npx eslint components/trading/position-card.tsx` → PASS / clean.

---

### Task 5: Aster purchase error beside Pay

**Files:**
- Modify: `components/aster/aster-plans.tsx` (`AsterPlans` buying branch, `CheckoutBar`)

**Interfaces:** `CheckoutBar({ top, children }: { top?: React.ReactNode; children: React.ReactNode })` — `top` renders above the plan/Pay row inside the same max-width container.

- [ ] **Step 1:** Delete the mid-page `{problem && <Notice …>}` block. Pass it as `top`: a `role="alert"` block (`rounded-md bg-destructive/10 p-3 mb-3`), title in `text-body-sm font-semibold text-destructive`, the detail (`[unicode-bidi:plaintext]`, `text-label`), and when `problem.deposit` a `Button size="sm"` "Deposit" (primary: Pay is already secondary then) calling `openDeposit(undefined, problem.deposit)`.
- [ ] **Step 2:** The bottom spacer grows with it: `h-28` without a problem, `h-56` with one.
- [ ] **Step 3:** `npx tsc --noEmit`, `npx eslint components/aster/aster-plans.tsx`, `npm test` → clean / PASS.

---

### Task 6: See it (scratchpad build, mocked API)

**Files:** scratchpad only (reuse `/tmp/claude-0/-www-tradeXai/759331fb-2f2a-45d2-9b4c-824284bf29f9/scratchpad/e2e` if intact, else build one per the visual-check memory).

- [ ] **Step 1:** rsync the source to the scratchpad, `cp -a node_modules`, `.env.local` with the mock API base and Aster on, `next build`, `next start` on a free port; note the real `next-server` PID from `ss -ltnp`.
- [ ] **Step 2:** Playwright screenshots at 360×780, en and fa: Agent tab (active trader with open + closed trades and daily rows; trial user; balance null + open P&L null + `performance.status: "funding_pending"` + 0 closed trades), Account details opened, a trade card collapsed and opened (open with `valuationStatus: "stale"`; closed with funding pending), Statement's trades (result row still there), the tab labels, Home's Aster card, and Aster plans after POST /aster/subscribe answers 400 `ASTER_INSUFFICIENT_BALANCE` (320px too; scroll to the bottom: last FAQ visible above the bar; tap another plan: the error clears).
- [ ] **Step 3:** Look at every screenshot against the Review Focus list; fix and re-run anything off. Stop the server by its PID.
