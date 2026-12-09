# Aster UX Redesign Plan (اتصال به صرافی)

**Goal:** make connecting an exchange account easy to find, clear, short and professional, following `docs/UI-UX-RULES.md`.
**Scope:** frontend only (`app/aster/*`, `components/aster/*`, Home and Profile entry points, copy). Backend contract unchanged.

## Problems found in the current UI

1. **Hard to find.** Home's card sits low, under Recent-activity's neighbours; the Profile link is last in its list. (Rules §4)
2. **Five names for one section:** "XENO on Aster", "XENO on your own Aster account", "Connect Aster", "XENO subscription", "Aster history". (§4)
3. **Never says what Aster is**, or what "connecting an exchange" means. (§3)
4. **Steps shown two different ways:** static "How it works" on the intro, and a separate "Before XENO can trade" card on the dashboard. (§5)
5. **Plans hidden** behind a faint link; no "what a plan is", no "what every plan includes", no savings. (§6)
6. **Explanations repeated** (safety promises on intro, connect and fund; fund steps on intro and fund page); long paragraphs. (§2, §3)

## Tasks, in priority order

| # | Priority | Task | Category |
|---|---|---|---|
| 1 | P0 | One name everywhere: **"صرافی" / "Exchange"** for the section; page title "اتصال به صرافی" / "Connect exchange" | A |
| 2 | P0 | Entry points: high on Home (right under the quick actions) with live status and progress; Profile link moved up; navigation decision below | A |
| 3 | P0 | Hub page (`/aster`) for everyone not yet trading: short hero → "what is Aster / what is connecting" → one vertical stepper (3 steps) → plans comparison → FAQ (collapsed) | B |
| 4 | P0 | One stepper component used on the hub and on the dashboard (instead of two different step UIs), with done / current / upcoming states and one button on the current step only | B |
| 5 | P1 | Plans: "what a plan is" (one line), "included in every plan" (once), comparison rows with total, per month and savings vs the shortest plan; recommended plan with its reason; plans visible before connecting | D |
| 6 | P1 | Connect flow: wallet choice screen without repeated text; the permissions as 4 short check items right before the signature; compact progress for prepare → network → sign → send | C |
| 7 | P1 | Waiting for the first deposit: the stepper itself shows step 1 "waiting for deposit" and step 2 as current | B |
| 8 | P2 | Dashboard cleanup: status hero, warnings, positions, results, subscription and controls; remove text that repeats the hub | E |
| 9 | P2 | Fund guide: 3 steps, no repeated promises | C |
| 10 | P2 | Copy pass: remove duplicates, ≤ 2 lines per card text, Persian for every new key | F |
| 11 | P0 (gate) | Review: three reviewer subagents (comprehension, accessibility and findability, plans and pricing) check screenshots in fa/en against the rules; fix what they find | G |
| 12 | P0 (gate) | Tests, type check, lint, i18n coverage, scratchpad build and browser check | G |

## Categories

- **A. Information architecture and findability:** tasks 1, 2.
- **B. Hub and stepper:** tasks 3, 4, 7.
- **C. Flows (connect, fund):** tasks 6, 9.
- **D. Plans:** task 5.
- **E. Dashboard:** task 8.
- **F. Copy and i18n:** task 10.
- **G. Review and verification:** tasks 11, 12.

## Decisions

- Stepper order follows what Aster actually allows: **connect → fund (a new account is confirmed only after its first deposit) → buy a plan** (plan time starts at purchase). Plans are visible from the start, buyable any time.
- **Navigation (user's decision, 2026-11-21):** the exchange lives **inside the Agent tab**, as a switch at the top: "حساب TradeXai" | "صرافی Aster" (`/agents?tab=exchange`). The bottom bar keeps its 5 tabs. Home's card (moved right under the quick actions), Profile's link and the bot's `startapp=aster` all open that tab; `/aster` redirects there. Connect, plans, fund and history stay focused sub-pages with Back.
- **One name:** the section is **"صرافی Aster" / "Aster exchange"** everywhere it's linked.

## Result (2026-11-21)

All tasks 1–12 done. Three reviewer subagents (comprehension, findability and hierarchy, accessibility and plans) checked 19 screens in two rounds against `docs/UI-UX-RULES.md`. Round-two verdicts: understandable for a first-time user; findable, with status first and one primary action per screen; plans comparable (length, total, per month, saving against the shortest plan, one recommended with its reason).

Found on the way and fixed:
- `app/globals.css`: the unlayered `* { border-color }` overrode every border-colour utility app-wide (selected cards, radio rings, spinners). It's now in `@layer base`.
- `[unicode-bidi:plaintext]` on Persian lines that start with "Aster" or "XENO" laid them out left to right. It's now kept only for raw server text.
- Addresses in the Persian font showed Persian digits; they now use `font-latin`.
- The Agent tab showed the account side until the exchange status loaded; it now shows the exchange side (with a skeleton) when that's the side asked for or the last one used.
