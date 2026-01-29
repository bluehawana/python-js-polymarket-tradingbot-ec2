# 📁 Project Structure

```
polymarket-trading-bot/
│
├── README.md                    # Main documentation
├── .env.example                 # Config template (SAFE to commit)
├── .gitignore                   # Security rules
├── package.json                 # Dependencies
├── package-lock.json
│
├── src/                         # Source code
│   ├── bots/
│   │   ├── btc-15min-market-maker.js    # ⭐ Main BTC 15-min bot
│   │   └── production-bot.js             # Generic multi-strategy bot
│   └── core/
│       └── polymarket-trader.js          # API wrapper
│
├── lib/                         # Reusable libraries
│   ├── utils/
│   │   └── polymarket-utils.js           # Position tracking, portfolio mgmt
│   ├── strategies/
│   │   └── market-making.js              # Market-making strategy logic
│   └── backtest/
│       └── backtester.js                 # Backtesting framework
│
├── tools/                       # Utility scripts
│   ├── check-balance.js                  # Check wallet balance
│   ├── check-bot-positions.js            # View current positions
│   ├── check-allowance.js                # USDC allowance
│   ├── check-native-usdc.js              # Native vs Bridged USDC
│   ├── create-api-key.js                 # Generate Polymarket API key
│   └── approve-usdc.js                   # Approve USDC for trading
│
├── docs/                        # Documentation
│   ├── PRODUCTION_GUIDE.md               # Complete manual
│   ├── FUNDING_GUIDE.md                  # How to fund bot wallet
│   ├── TELEGRAM_SETUP.md                 # Notification setup
│   ├── DRY_RUN_TEST_LOG.md               # Testing tracker
│   ├── UPGRADE_SUMMARY.txt               # System overview
│   └── moon-dev-analysis.txt             # Moon Dev methodology analysis
│
└── archive/                     # Old/deprecated code
    ├── btc-15min-scanner.js              # Old directional bot
    ├── btc-15min-arbitrage.js            # Old arb bot
    ├── polymarket-*.js                   # Old bot versions
    └── ...                                # Experimental scripts
```

---

## 🎯 Key Files

### To Run the Bot:
```bash
node src/bots/btc-15min-market-maker.js
```

### To Check Status:
```bash
node tools/check-balance.js
node tools/check-bot-positions.js
```

### To Read Documentation:
```bash
cat README.md                    # Overview
cat docs/PRODUCTION_GUIDE.md     # Detailed guide
cat docs/FUNDING_GUIDE.md        # Funding instructions
```

---

## 📝 Import Paths

**From root directory:**
```javascript
const { PolymarketTrader } = require('./src/core/polymarket-trader');
const { PolymarketUtils } = require('./lib/utils/polymarket-utils');
const { MarketMakingStrategy } = require('./lib/strategies/market-making');
```

**From src/bots/:**
```javascript
const { PolymarketTrader } = require('../core/polymarket-trader');
const { PolymarketUtils } = require('../../lib/utils/polymarket-utils');
```

---

## 🔒 Protected Files (Not in Git)

These are in `.gitignore` and **NEVER committed:**
- `.env` - Your credentials
- `*.log` - Log files
- `*-log.txt` - Test logs
- `node_modules/` - Dependencies
- `pairingkeys/` - Keys in archive
- `client_secret*.json` - OAuth secrets in archive

---

## ✅ Clean Root Directory

Only essential files in root:
- Configuration (`.env.example`, `.gitignore`, `package.json`)
- Documentation (`README.md`)
- Folders (`src/`, `lib/`, `tools/`, `docs/`, `archive/`)

**Everything else is organized into folders!**
