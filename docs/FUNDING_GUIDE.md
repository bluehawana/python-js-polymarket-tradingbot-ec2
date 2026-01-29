# 💰 HOW TO FUND YOUR BOT WALLET

## 📍 Your Bot Wallet Address:
```
0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6
```

---

## ✅ RECOMMENDED: Transfer $10 USDC First (Testing Phase)

### **Option 1: Transfer from Polymarket (EASIEST)**

1. **Go to Polymarket.com**
   - Log into your main account
   - Click "Wallet" in top right

2. **Withdraw to MetaMask**
   - Click "Withdraw"
   - Select "USDC" (NOT Native USDC - use Bridged USDC)
   - Amount: **$10 USDC**
   - Destination: **`0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6`**
   - Network: **Polygon**

3. **Confirm Transaction**
   - Review the address carefully
   - Pay the small gas fee
   - Wait for confirmation (~1-2 minutes)

---

### **Option 2: Transfer from MetaMask to MetaMask**

If you have USDC in another MetaMask wallet:

1. **Open your main MetaMask**
   - Switch to Polygon network
   - Select "Bridged USDC" token
   - Click "Send"

2. **Enter Details:**
   - To: `0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6`
   - Amount: `10 USDC`
   - Network: Polygon (confirm it's NOT Ethereum mainnet!)

3. **Confirm**
   - Double-check the address
   - Approve the transaction
   - Wait for confirmation

---

## ⚠️ CRITICAL: Use BRIDGED USDC (NOT Native USDC)

**Token Address (Bridged USDC):**
```
REDACTED_ROTATE_ME
```

**Why?**
- Polymarket uses **Bridged USDC** (6 decimals)
- Native USDC won't work with the trading bot
- Make sure you're sending the right one!

---

## 🔍 Verify Transfer

After sending, verify it arrived:

```bash
# Check USDC balance on Polygonscan
https://polygonscan.com/address/0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6

# Or run this command:
node check-balance.js
```

You should see:
```
💰 USDC Balance: 10.00 USDC
⛽ MATIC Balance: 7.50 POL
```

---

## 📋 Testing Checklist

### **Before Enabling Trading:**

- [ ] Transfer $10 USDC to bot wallet
- [ ] Verify balance on Polygonscan
- [ ] Watch bot in DRY RUN for 24-48 hours
- [ ] Review what orders it WOULD place
- [ ] Verify the logic makes sense
- [ ] Check for any errors or crashes

### **Enable Live Trading:**

Update `.env`:
```bash
TRADING_ENABLED=true
MAX_TOTAL_EXPOSURE=10    # Start with $10 max
AI_POSITION_SIZE=2       # $2 per trade
```

Restart bot:
```bash
# Stop current bot (Ctrl+C)
node btc-15min-market-maker.js
```

### **Monitor for 1 Week:**

- [ ] Check Telegram notifications daily
- [ ] Review portfolio every 2-3 days
- [ ] Track win rate
- [ ] Note any issues

### **After 1 Week:**

**If Profitable (Win Rate > 50%):**
- Transfer another $10 (total $20)
- Increase position sizes to $3-5
- Continue monitoring

**If Breaking Even:**
- Keep testing for another week
- Don't add more capital yet
- Analyze what's working/not working

**If Losing Money:**
- **STOP TRADING**
- Analyze what went wrong
- Fix strategy
- Backtest more

---

## 🎯 Expected Results (1 Week with $10)

**Conservative Estimate:**
- Win rate: 50-60%
- Trades per day: 2-3 
- Avg profit per trade: 3-5%
- **Weekly profit: $1-3** (10-30% ROI)

**Best Case:**
- Win rate: 70%+
- **Weekly profit: $5-7** (50-70% ROI)

**Worst Case:**
- Win rate: 30-40%
- **Weekly loss: -$2 to -$5** (-20-50%)
  
If losing more than $5 in first week → STOP and analyze!

---

## ⚠️ SAFETY REMINDERS

1. **Start with $10 ONLY**
   - Don't send $20 immediately
   - Test the system first
   - Can always add more later

2. **Keep DRY RUN for 1-2 Days First**
   - Watch what it does
   - Verify the logic
   - Check for bugs

3. **Use Bridged USDC**
   - Token address: `REDACTED_ROTATE_ME`
   - NOT Native USDC!

4. **Monitor Daily**
   - Check portfolio
   - Review trades
   - Watch for errors

5. **Have Exit Plan**
   - If losing >$5: STOP
   - Analyze what failed
   - Don't revenge trade

---

## 📱 Need Help?

**Check Balance:**
```bash
node check-balance.js
```

**Check Portfolio:**
```bash
node -e "
const { PolymarketTrader } = require('./polymarket-trader');
const { PolymarketUtils } = require('./utils/polymarket-utils');
(async () => {
  const trader = new PolymarketTrader();
  await trader.initialize();
  const utils = new PolymarketUtils(trader);
  await utils.printPortfolio();
})();
"
```

**View on Polygonscan:**
```
https://polygonscan.com/address/0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6
```

---

## 🚀 Ready to Transfer?

**Recommended Steps:**

1. ✅ Transfer $10 USDC to `0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6`
2. ✅ Verify it arrived
3. ✅ Let bot run in DRY RUN for 24-48 hours
4. ✅ Review the orders it WOULD place
5. ✅ If everything looks good → enable TRADING_ENABLED=true
6. ✅ Monitor for 1 week
7. ✅ Add more capital if profitable

**Good luck! 🍀**
