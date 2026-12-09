# Agent tab declutter: design (short)

Approved by the user on 2026-11-24 (chat, Persian). Size: a small change.

## Why

Testers and the user find the Agent tab crowded and vague: too many numbers with unclear names, the same figure twice, and the
Aster "not enough balance" error only visible after scrolling. Goal: at a glance, how much the agent made or lost, how it has been
going lately, and what it's doing now. Nothing is deleted: the less important or duplicated parts move behind one tap.

## Goals

- **TradeXai side, agent card:** status in one line (orb, title, pill; the note only when it matters), the balance as the one big
  number, total profit/loss with % of the balance, "closed · open" in one line, "N closed trades: W profit · L loss" in place of the
  bare win rate, a 14-day profit/loss strip (green/red bars) from the statement's `daily` rows the card already loads, Deposit only
  when the agent needs it, Pause/Resume.
- **Behind a collapsed "Account details" on the card:** where the money is (MoneySplit), the last entry check (EntryCheck), the
  hourly new-trade count (v1 only), Trial usage, the Trial-grant note. The "Agent · target R/R" caption goes (Agent info has it).
- **Trades list:** drop the "Open result now / Closed result" row above the list (the card already says it).
- **Trade card (PositionCard, shared with Statement and the legacy agent page):** collapsed it shows coin, side and leverage, time,
  profit/loss and ROI, share, plus the trailing/range line for an open trade; size, margin, liq., entry, mark/exit and time move
  into the existing details section with fees, funding and order steps.
- **Names:** tab "TradeXai account" → "TradeXai balance" (fa: «موجودی TradeXai»); "Aster exchange" → "Aster" in the tab, Home's
  entry card, and the connect and history page titles.
- **Aster plans:** the purchase error shows inside the fixed checkout bar, right above Pay, with the Deposit-the-shortfall button
  there; nothing about it stays mid-page.

## Non-goals

- Decluttering the Aster dashboard or plans page beyond the error (a later, separate pass).
- New API calls or backend changes. Home, Wallet and Statement layouts stay as they are, apart from the shared trade card.

## Anti-goals

- Hiding anything needed for a decision (balance, open-trade risk, why it isn't trading when that's a warning).
- Counting the Trial grant as the user's money (balance stays `nonTrialEquity`; P&L stays personal).
- Breaking the live dev server mid-edit (dev.tradexai.pro): every step must compile.

## Approaches

1. **Re-arrange the existing card in place, details in a native `<details>`** (picked): smallest change, keeps every query, matches
   how Agent info / plans already collapse things.
2. A new "Details" dialog or page for the moved parts: one more screen to maintain, and the parts are short enough to fold inline.
3. Move the moved parts to Wallet / Statement: splits the agent's own state across pages; rejected.

## Calls made by the builder (correctable)

- Persian labels use plain «سود و ضرر» for P&L on this card (the user's own words); other trading terms stay transliterated.
- The % is the server's own `performance.roiPercent` (closed results, the same figure Home shows), placed next to the closed
  figure; nothing is computed in the app. Hidden unless `performance.status === "available"`.
- The 14-day strip is display only (no tap-to-read): 14 UTC days ending today, a day with no closed trade is an empty slot, its
  sum shown beside the label; hidden when none of the 14 days has a result.
- "Account details" always starts closed: anything warning-worthy already shows in the status note above it.
- The "Open result now / Closed result" row is dropped on the Agent page only (a `showResult` prop on Trades); Statement keeps it.
- In the trade card's details the moved figures become rows (Size, Margin with "· Isolated", Liq. price or Held for, Entry, Mark or
  Exit); the time cell goes, since Opened/Closed rows are already there. The details toggle reads "Details". The "Isolated" badge
  leaves the header; the delayed/no-price pill stays visible.
