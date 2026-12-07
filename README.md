# Polymarket market-making bot (Node.js)

A personal research project: an automated market-making bot for Polymarket prediction markets, focused on the Bitcoin 15-minute markets. It scans for markets with a wide bid/ask spread and places two-sided limit orders through the Polymarket CLOB API. It runs in dry-run mode by default and was designed to run around the clock on a small AWS EC2 instance under PM2.

This is an experiment, not financial advice and not a proven strategy. Trading with real funds can lose all of them.

## Features

- Polymarket CLOB client wrapper with wallet setup through ethers (`src/core/polymarket-trader.js`)
- BTC 15-minute market maker (`src/bots/btc-15min-market-maker.js`): finds markets whose spread is above `MIN_ARB_SPREAD`, quotes both sides around `TARGET_SPREAD`, cancels open orders before placing new ones and on shutdown (Ctrl+C)
- Dry-run mode: with `TRADING_ENABLED=false` (the default) orders are only logged
- Risk limits from the environment: position size and maximum total exposure (a daily trade limit exists only in `production-bot.js`)
- Position and order helpers (`lib/utils/polymarket-utils.js`)
- A simple backtester (`lib/backtest/backtester.js`) that replays market snapshots from a JSON file; fills are simulated at random, so its results are only a rough check
- Wallet tools in `tools/`: check balance, USDC allowance and positions, approve USDC, create Polymarket API keys

## Tech stack

Node.js, `@polymarket/clob-client`, ethers v5 (Polygon), dotenv, PM2 for deployment.

## Run it

```bash
npm install
cp .env.example .env   # fill in your own values
node src/bots/btc-15min-market-maker.js
```

Environment variables:

| Variable | Purpose |
|---|---|
| `PRIVATE_KEY`, `POLYMARKET_PROXY_ADDRESS` (optional) | Wallet used for trading |
| `POLYMARKET_API_KEY`, `POLYMARKET_API_SECRET`, `POLYMARKET_API_PASSPHRASE` | Polymarket CLOB API credentials (`tools/create-api-key.js` can create them) |
| `TRADING_ENABLED` | `false` for dry run, `true` to place real orders |
| `TARGET_SPREAD`, `MIN_ARB_SPREAD` | Quoting spread and minimum spread to trade |
| `AI_POSITION_SIZE`, `MAX_TOTAL_EXPOSURE` | Risk limits |
| `CHECK_INTERVAL_SECONDS` | Time between scans |

Use a separate wallet with a small balance for testing, and never commit `.env`.

## Deploy on EC2 with PM2

```bash
sudo npm install -g pm2
pm2 start src/bots/btc-15min-market-maker.js --name polymarket-bot
pm2 save && pm2 startup
pm2 logs polymarket-bot
```

Allow only SSH inbound in the security group; the bot needs outbound access only.

## Project status and limitations

- Experimental. No live trading results are recorded in this repository.
- `src/bots/production-bot.js` still uses old `require` paths from before the folder restructure and does not run as is. The `npm` scripts in `package.json` also point to files that now live in `archive/`; run the bot with `node` as shown above.
- `archive/` holds earlier experiments (directional and arbitrage bots, a Telegram control bot) that are no longer maintained.
- The repository name mentions Python, but the bot is written in JavaScript.

## License

MIT, as declared in `package.json`.
