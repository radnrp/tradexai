# The XENO agent

XENO is TradeXai's trading agent: it trades the futures market for you. Here you can read how it decides, how much it risks, and how your funds are protected.

## How XENO works

Every hour, after the hourly candle closes, XENO checks the main coins on the USDT futures market. It decides on closed candles only, so short spikes and fake moves don't trigger a trade. If there's no good setup, it doesn't trade and looks again the next hour, so several hours without a trade is normal.

## Strategy: hunting big moves

After a calm stretch, the market often makes a sharp move. XENO looks for a coin whose volatility has become very low compared with the last 30 days (a squeeze), and whose price then breaks out of its 20-hour high or low. A breakout up in an uptrend means a long; a breakout down in a downtrend means a short.

## Exiting a trade

Every trade has a stop loss from the moment it opens, between 1% and 3% of the price depending on the coin's volatility. When the price moves in the trade's favor, the stop loss follows it every hour (a trailing stop) and never moves back. There's no fixed target, so big moves can run in full, and a trade still open after 72 hours is closed.

## What to expect from results

With this method, many trades close with a small loss and most of the profit comes from a few big trades. Usually 2 to 5 trades open a day, and you may see several small losses in a row; that's part of the strategy. Judge the results over a few weeks, not a single day.

## Trade size and risk

Each trade is sized so that hitting the stop loss costs about 0.33% of the account's value (on small accounts at least 0.25 USDT and at most 1%). At most 6 trades are open at once, and the total risk of open trades stays under 2% of the account. Margin is isolated, and the risk is set by the stop-loss distance, not by the leverage.

## Protecting your funds

If a day's loss reaches 10% of the account, no new trades open until the next day. On real funds you have two more protections: once your loss reaches 2% of your total deposits, XENO stops opening new trades, then resumes on its own. And loss insurance returns 60% of your total loss, up to 1,000 USDT, to your withdrawable balance.

## Costs

On real funds there's no trade fee. TradeXai takes 25% of realized profit, meaning profit from closed trades only, never your capital or open trades. It's settled monthly and before each withdrawal, and after a loss nothing is taken until that loss is earned back. Funding, when it applies, is counted separately.

## XENO on the trial

On the trial, XENO scalps: one-minute candles, long and short, with a fixed target. Each trade risks about 0.5% of the account, with at most 3 trades open at once and up to 10 new trades an hour. The trial lasts up to 50 trades, and once your deposits reach 50 USDT, XENO trades your real funds with the main strategy.

## Risks

Futures trading is risky, and you may lose part of your funds. Past results, the trial and the calculator don't guarantee future profit. Orders are simulated at real market prices, but the profit and loss are recorded on your real balance. Before you deposit, read the [Rules](rules.md) and [Terms of use](terms-of-use.md).
