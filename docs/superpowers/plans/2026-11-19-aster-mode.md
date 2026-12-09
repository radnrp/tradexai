# Aster Mode (XENO on the user's own Aster account) Implementation Plan

**Goal:** Add the optional Aster mode next to the current app: buy a XENO subscription with in-app money, connect the user's Aster
futures account with one wallet signature, and follow XENO's trades on that account. Nothing in the current mode changes.

**Spec:** `/www/api.tradexai/docs/ASTER-MODE-FRONTEND.md` (2026-11-19, API commit `c69286c`, schema 39). Source of truth for edge
cases: `src/aster/{aster.controller,connections,subscriptions,reports,signing}.ts`.

**Tech:** Next 16, React 19, TanStack Query, `node --test`. Wallet: `@walletconnect/ethereum-provider@2.26.0` (its AppKit modal
handles WalletConnect deep links inside Telegram), loaded only when the user starts a connection; an injected wallet is used
directly through EIP-1193.

## Global constraints

- The mode ships dark: `GET /aster/status` answering 404 hides every entry point, and an `/aster` page opened anyway goes Home.
- Decide on `code`, never on `message`. Amounts stay decimal strings (`lib/money`), never floats.
- The signed `typedData` is passed on exactly as received; only `EIP712Domain` is added to `types` for `eth_signTypedData_v4`.
- The wallet is switched to BSC (`0x38`) before signing, and the chain is added when the wallet doesn't know it.
- One `Idempotency-Key` per purchase tap, the same key on a retry of an uncertain answer (`usePendingAction`).
- With `feeRate` 0 no text mentions a TradeXai trade fee. No "close all positions" button, no deposit to Aster inside the app.
- Persian copy follows the glossary: ترید، پوزیشن، استاپ‌لاس، لانگ/شورت، فی، والت.
- No `next build` in `/www/tradeXai`; build and browser-check in a scratchpad copy. No deploy, no commit unless asked.

## Findings from checking the spec against the code

1. The app only runs inside Telegram, whose WebView has no injected wallet, so WalletConnect is the main path and needs
   `NEXT_PUBLIC_REOWN_PROJECT_ID` (cloud.reown.com, with the app's domain allow-listed). Without it the connect sheet offers
   an injected wallet only when one exists and otherwise says connecting isn't available yet.
2. No endpoint gives the spendable amount before a purchase. The plans page shows the Account balance as context, says the
   Trial grant and locked trial profit can't be spent, and the exact figure comes with `ASTER_INSUFFICIENT_BALANCE`.
3. `/aster/connect/complete` validates a 132-character signature. Smart-contract wallets sign longer (ERC-1271/6492) and get a
   validation 400: say a regular wallet is needed.
4. `pause`/`resume` without a connection answer `400 ASTER_NOT_CONNECTED` (not in the guide).
5. A new `prepare` while connected keeps trading on the current key until the new approval completes (renewal for
   `agent_expiring`); a different wallet with open positions is refused with `ASTER_POSITIONS_OPEN`.
6. `typedData.message.Nonce` is a microsecond timestamp (~1.8e15), below 2^53, so JSON keeps it exact.
7. Telegram buttons open `startapp=aster`; it is not a campaign code (`cmp_` prefix) and must not trigger the feedback prompt.

## Patches

### Patch 0: wallet dependency and config
- `sudo -u www yarn add --exact @walletconnect/ethereum-provider@2.26.0` (as `www`, never root).
- `lib/env.ts`: `WALLETCONNECT_PROJECT_ID`, `ASTER_SITE_URL`; `.env.example` documents both.

### Patch 1: contract layer
- `lib/api/types.ts`: Aster status, plans, subscription, typed data, positions, activity, performance.
- `lib/api/client.ts`: the eleven endpoints.
- `lib/queries.ts`: query keys and `useAsterStatus` (404 = off, 3 s polling while approving, 15 s after a minute).

### Patch 2: pure logic + tests (`lib/aster.ts`, `lib/aster.test.ts`)
- Availability, connection stage, approving poll interval, warnings, error codes to text.
- Plans (monthly price, best value by lowest monthly price, never a fixed id), positions (coin, side, status, close reason,
  net = realizedPnl + commission + funding), activity texts, win rate, setup steps (connect, fund to 50, subscribe).
- `typedDataForSigning` (adds `EIP712Domain`, never touches the rest) and the start param check.

### Patch 3: wallet layer (`lib/aster-wallet.ts`)
- Injected provider discovery, WalletConnect provider (lazy import, BSC only), `ensureBsc`, `signApproval`, error kinds
  (rejected, wrong chain, unsupported signature), cleanup after signing.

### Patch 4: copy
- Every new English key with its Persian entry in `lib/i18n/fa.ts`.

### Patch 5: screens
- `/aster`: intro (connection null, pending, revoked), approving, dashboard (balance, subscription, connection, warnings,
  setup steps, open positions, performance, pause/resume, disconnect with the open-positions warning and the API Wallet note).
- Connect sheet: wallet choice, the security text, network switch, signature, approving with polling, every error code.
- `/aster/plans`: plan cards, confirm (no refunds), purchase, insufficient balance with Deposit, plan unavailable reload.
- `/aster/fund`: three steps to deposit USDT on BSC to Aster, the 50 USDT minimum, link to Aster's site.
- `/aster/history`: closed positions and activity, page by page.

### Patch 6: entry points
- Home: one compact card above Recent activity, only when the mode answers 200. Profile: a link, same rule.
- `startapp=aster` lands on `/aster` once per open; the feedback prompt stays quiet on that open.

### Patch 7: verification
- `node --test lib/*.test.ts`, `tsc --noEmit`, `eslint`.
- The signing payload checked against the server's own viem (`hashTypedData` of server typed data equals the payload's).
- Scratchpad build + Playwright with a mocked API: off (404), intro, approving, dashboard with warnings, plans with
  insufficient balance, history; English and Persian.
