# 📱 Telegram Bot Setup Guide - 24/7 Trading Control

## 🎯 Quick Setup (5 minutes)

### Step 1: Create Your Telegram Bot

1. Open Telegram and search for `@BotFather`
2. Send `/newbot` to BotFather
3. Give your bot a name (e.g., "Polymarket Trader")
4. Give it a username (must end in 'bot', e.g., "polymarket_trader_bot")
5. **Copy the bot token** - looks like: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`

### Step 2: Get Your Chat ID

1. Search for `@userinfobot` on Telegram
2. Send any message to it
3. **Copy your ID** - looks like: `123456789`

### Step 3: Update .env File

```bash
# Open .env file
nano .env

# Replace these lines:
TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz  # Your bot token
TELEGRAM_CHAT_ID=123456789  # Your chat ID

# Save and exit (Ctrl+X, Y, Enter)
```

### Step 4: Install Dependencies

```bash
npm install
```

### Step 5: Start the Bot

```bash
npm run telegram
```

Or keep it running 24/7 with PM2:

```bash
# Install PM2 globally (one time only)
npm install -g pm2

# Start bot with PM2
pm2 start polymarket-telegram-bot.js --name polymarket-bot

# Make it auto-start on reboot
pm2 startup
pm2 save
```

### Step 6: Test on Telegram

1. Open Telegram and search for your bot username
2. Send `/start` to your bot
3. You should see a welcome message!

---

## 🎮 Usage Guide

### Three Trading Modes

#### 1. 🟢 AUTO Mode (Fully Automated)
```
/auto
```
- Strategies run and execute automatically
- No approval needed
- Perfect for 24/7 trading
- **Best for**: Proven strategies with good backtest results

#### 2. 🟡 SEMI-AUTO Mode (Hybrid)
```
/semiauto
```
- Bot scans and finds opportunities
- Asks you to approve each trade
- ✅/❌ buttons for quick approve/reject
- **Best for**: Learning phase, testing new strategies

#### 3. 🔵 MANUAL Mode (Full Control)
```
/manual
```
- You initiate all trades
- Use `/scan` to find opportunities
- Use `/buy` or `/sell` to trade
- **Best for**: Experienced traders who want full control

---

## 📊 Common Commands

### Starting & Stopping

```
/auto          - Start auto trading
/semiauto      - Start with approvals
/manual        - Manual trading only
/stop          - Stop all trading
/emergency     - EMERGENCY STOP (panicsell button)
```

### Strategy Management

```
/strategies                - List all available strategies
/enable btcPriceTarget    - Enable a strategy
/disable btcMomentum      - Disable a strategy
```

### Portfolio & Monitoring

```
/portfolio     - Portfolio summary
/balance       - Check USDC balance
/positions     - View open positions
/stats         - Trading statistics
```

### Manual Trading

```
/scan          - Scan for opportunities now
/markets       - Show top markets
/buy [market]  - Manual buy order
/sell [market] - Manual sell order
```

### Emergency

```
/cancelall     - Cancel all open orders
/emergency     - Stop everything immediately
```

---

## 🚀 Example Workflow

### Day 1: Setup & Test (Paper Trading)

```bash
# In Telegram:
/start
/strategies
/enable btcPriceTarget
/enable arbitrage

# Keep trading disabled to test
/semiauto

# Watch the bot scan and show you opportunities
# Don't approve yet - just observe
```

### Day 2: Small Positions

```bash
# Update .env:
TRADING_ENABLED=true
MAX_POSITION_SIZE=10  # Only $10 per trade

# In Telegram:
/semiauto
# Now approve 1-2 trades to test execution
```

### Week 1: Automation

```bash
# If results are good:
MAX_POSITION_SIZE=50

# In Telegram:
/auto
# Bot now trades automatically!
```

---

## 💡 Pro Tips

### 1. Start Small
```
MAX_POSITION_SIZE=10
MIN_PROBABILITY=0.8
```
Only trade when confidence is very high (80%+).

### 2. Enable Best Strategies First
```
/enable btcPriceTarget   # High accuracy
/enable teamRating        # Statistical edge
```

### 3. Monitor Performance Daily
```
/stats    # Check win rate
/portfolio # Check P&L
```

### 4. Use Semi-Auto During Uncertain Times
```
/semiauto
```
Approve trades manually during volatile markets.

### 5. Set Alerts
The bot will automatically notify you about:
- ✅ Trades executed
- 📊 Trading cycles completed
- 🚨 Errors or issues
- 💰 Significant profits

---

## 📱 Mobile Commands Cheat Sheet

Save this to your Telegram "Saved Messages" for quick access:

```
🟢 Start: /auto
🟡 Careful: /semiauto  
🔴 Stop: /stop
📊 Stats: /stats
💼 Portfolio: /portfolio
💵 Balance: /balance
🎯 Scan: /scan
⚙️ Strategies: /strategies
🚨 PANIC: /emergency
```

---

## 🔧 Troubleshooting

### Bot doesn't respond

1. Check if bot is running:
```bash
pm2 status
```

2. Restart if needed:
```bash
pm2 restart polymarket-bot
```

3. Check logs:
```bash
pm2 logs polymarket-bot
```

### "Bot token invalid"

- Make sure you copied the FULL token from @BotFather
- Token should look like: `123456789:ABCdef...`
- No spaces or extra characters

### Bot responds but doesn't trade

1. Check `.env`:
```bash
TRADING_ENABLED=true   # Must be true
```

2. Check balance:
```
/balance
```

3. Make sure strategies are enabled:
```
/strategies
```

### Can't enable/disable strategies

- Use exact strategy name (case-sensitive)
- Check available names with `/strategies`
- Example: `/enable btcPriceTarget` (not "BTC Price Target")

---

## 🎓 Advanced: Custom Notifications

You can customize what the bot notifies you about by editing the bot code.

For example, only notify on profits > $50:

```javascript
// In polymarket-telegram-bot.js
if (profit > 50) {
    await this.sendMessage(`💰 Big win: $${profit}!`);
}
```

---

## 🔐 Security Best Practices

### ✅ DO:
- Keep your bot token private
- Only add YOUR chat ID to .env
- Use strong passwords for your EC2 instance
- Enable 2FA on your Polymarket account
- Start with small position sizes

### ❌ DON'T:
- Share your bot token publicly
- Add unknown chat IDs
- Run with TRADING_ENABLED=true before testing
- Use your entire balance at once
- Blindly approve all trades in semi-auto

---

## 📊 Monitoring on EC2

### Keep Bot Running 24/7

```bash
# Using PM2 (recommended)
pm2 start polymarket-telegram-bot.js --name polymarket-bot
pm2 save
pm2 startup  # Auto-start on reboot

# Check status
pm2 status

# View logs
pm2 logs polymarket-bot

# Restart if needed
pm2 restart polymarket-bot
```

### Monitor System Resources

```bash
# CPU & Memory
pm2 monit

# Or use htop
htop
```

---

## 🎯 Expected Notifications

### When Bot Starts
```
🤖 Polymarket Trading Bot Online!

Use /help to see available commands.
```

### During Auto Trading
```
🔍 Starting trading cycle...

📊 Running: BTC Price Target
  📊 BTC Price: $98,500 (24h: +2.5%)
  🎯 Target: $100,000
  
🎯 Trade Signal
Strategy: BTC Price Target
Market: Will BTC hit $100k by Feb?
Action: BUY
Size: $100
Confidence: 82.5%

⚡ Executing...
✅ Trade executed successfully!

✅ Trading cycle complete
```

### During Semi-Auto
```
🎯 Trade Signal
Strategy: Team Rating
Market: Will Barcelona beat Arsenal?
Action: BUY
Size: $80
Confidence: 75.3%

[✅ Approve] [❌ Reject]
```

### Emergency Situations
```
🚨 EMERGENCY STOP ACTIVATED

All trading halted immediately.
Use /cancelall to cancel open orders.
```

---

## 🎓 Next Steps

1. **Week 1**: Run in semi-auto mode, approve manually
2. **Week 2**: Switch to auto mode for proven strategies
3. **Week 3**: Increase position sizes gradually
4. **Month 2**: Apply for Polymarket Builders Grant!

---

## 💬 Questions?

The bot is designed to be self-explanatory. Just send `/help` anytime!

**Remember**: Start small, test thoroughly, and scale up as you gain confidence.

Good luck with your 24/7 trading operation! 🚀💰
