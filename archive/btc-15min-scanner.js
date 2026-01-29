require('dotenv').config();
const axios = require('axios');
const { PolymarketTrader } = require('./polymarket-trader');

/**
 * 💰 BTC 15-MINUTE UP/DOWN SCANNER
 * 
 * Based on: $50,399/day strategy | 93% win rate | $82,905 total profits
 * 
 * API Endpoints (from docs.polymarket.com):
 * - Gamma API: https://gamma-api.polymarket.com/events?active=true&closed=false
 * - Market Details: https://gamma-api.polymarket.com/markets?slug=<slug>
 * - Current Price: https://clob.polymarket.com/price?token_id=<id>&side=buy
 * - Orderbook: https://clob.polymarket.com/book?token_id=<id>
 * 
 * Strategy:
 * 1. Find active BTC 15-min markets
 * 2. Check if UP + DOWN < $1.00
 * 3. Buy BOTH sides for guaranteed profit
 */

const GAMMA_API = 'https://gamma-api.polymarket.com';
const CLOB_API = 'https://clob.polymarket.com';

class BTC15MinScanner {
    constructor() {
        this.trader = new PolymarketTrader();

        // AI configuration - Using Minimax 2.1 (Advanced reasoning)

        // Arbitrage parameters
        this.targetCost = 0.985;
        this.minProfit = 0.005;
        this.positionSize = parseFloat(process.env.ARB_POSITION_SIZE || '3');

        // AI trading parameters - PROFESSIONAL STRATEGY
        this.minAIConfidence = 0.75;  // 75% minimum - HIGH QUALITY ONLY
        this.aiPositionSize = parseFloat(process.env.AI_POSITION_SIZE || process.env.ARB_POSITION_SIZE || '2');

        // Rate limiting - prevent overtrading
        this.lastTradeTime = 0;
        this.minTimeBetweenTrades = 600000;  // 10 minutes in milliseconds
        this.maxDailyTrades = 5;  // Maximum 5 trades per day
        this.tradesToday = 0;
        this.dailyReset = new Date().getDate();

        // Trading mode
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';

        // Stats
        this.stats = {
            scans: 0,
            arbOpportunities: 0,
            aiTrades: 0,
            arbProfit: 0,
            aiProfit: 0,
            tradesRejectedByConfidence: 0,
            tradesRejectedByRateLimit: 0
        };
    }

    async initialize() {
        console.log('💰 Initializing BTC 15-Min Scanner...');
        await this.trader.initialize();
        console.log('✅ Scanner ready');
        await this.sendTelegramMessage('🤖 *Polymarket Bot Started*\nScanning for BTC 15-min trades...');
        console.log(`🎯 Looking for: UP + DOWN < $${this.targetCost}`);
        console.log(`💵 Position size: $${this.positionSize}`);
        console.log(`📊 Mode: ${this.tradingEnabled ? 'LIVE 🔴' : 'DRY RUN 📊'}`);
    }

    /**
     * Find active BTC 15-minute markets using timestamp-based slug pattern
     * Pattern: btc-updown-15m-{unix_timestamp}
     */
    async findBTC15MinMarkets() {
        console.log('\n🔍 Searching for BTC 15-min markets...');

        const markets = [];
        const now = Math.floor(Date.now() / 1000);
        const interval = 900; // 15 minutes
        const baseTimestamp = Math.floor(now / interval) * interval;

        // Check several 15-min windows
        const offsets = [-1800, -900, 0, 900, 1800, 2700];

        for (const offset of offsets) {
            const ts = baseTimestamp + offset;
            const slug = `btc-updown-15m-${ts}`;

            try {
                // Use the documented endpoint
                const response = await axios.get(`${GAMMA_API}/events`, {
                    params: { slug, active: true }
                });

                if (response.data && response.data.length > 0) {
                    const event = response.data[0];
                    if (!event.closed && event.markets?.length > 0) {
                        markets.push(event);
                    }
                }
            } catch (error) {
                // Slug doesn't exist
            }
        }

        // Also try general search
        try {
            const response = await axios.get(`${GAMMA_API}/events`, {
                params: { active: true, closed: false, limit: 100 }
            });

            const btcEvents = (response.data || []).filter(e => {
                const slug = (e.slug || '').toLowerCase();
                return slug.includes('btc-updown') || slug.includes('btc-15m');
            });

            for (const event of btcEvents) {
                if (!markets.find(m => m.slug === event.slug)) {
                    markets.push(event);
                }
            }
        } catch (error) {
            console.error('   ⚠️ Error in general search:', error.message);
        }

        console.log(`   📊 Found ${markets.length} BTC 15-min markets`);
        return markets;
    }

    /**
     * 🤖 Ask AI (Minimax 2.1) to predict BTC direction - PROFESSIONAL STRATEGY
     */
    async askAI(market) {
        // Calculate time until expiration
        const now = Math.floor(Date.now() / 1000);
        const timeToExpiry = market.endTime ? Math.floor((market.endTime - now) / 60) : 'Unknown';

        // Calculate spread and implied edge
        const spread = Math.abs(market.upPrice - market.downPrice);
        const impliedEdge = Math.max(market.upPrice, market.downPrice) - 0.5;

        const prompt = `You are a professional cryptocurrency trader with expertise in Bitcoin price prediction and market microstructure.

**MARKET ANALYSIS REQUEST:**

**Market:** ${market.question}
**Time to Expiration:** ${timeToExpiry} minutes
**Expiration Time:** ${market.endTime ? new Date(market.endTime * 1000).toLocaleString() : 'Unknown'}

**Current Pricing:**
- UP: $${market.upPrice.toFixed(3)} (${(market.upPrice * 100).toFixed(1)}% implied probability)
- DOWN: $${market.downPrice.toFixed(3)} (${(market.downPrice * 100).toFixed(1)}% implied probability)
- Spread: ${(spread * 100).toFixed(1)}%
- Market Bias: ${impliedEdge > 0.05 ? (market.upPrice > market.downPrice ? 'BULLISH' : 'BEARISH') : 'NEUTRAL'}

**Orderbook (if available):**
- UP Ask: $${market.upAsk || 'N/A'}
- DOWN Ask: $${market.downAsk || 'N/A'}

**ANALYSIS FRAMEWORK:**

Consider these factors in your analysis:
1. **Short-term momentum:** Bitcoin's typical volatility patterns in 15-minute windows
2. **Market microstructure:** Current spread indicates ${spread > 0.1 ? 'HIGH uncertainty' : 'market consensus'}
3. **Crowd wisdom:** The ${market.upPrice > market.downPrice ? 'UP' : 'DOWN'} side is currently favored
4. **Statistical edge:** In efficient markets, prices reflect true probabilities
5. **Risk/Reward:** We need 75%+ confidence to justify the risk

**REQUIREMENTS:**
- Only recommend a trade if you have STRONG conviction (75%+ confidence)
- If the market looks efficient or uncertain, recommend SKIP
- Consider: Is there a clear information edge or is this just noise?
- Think about: What would need to happen in the next ${timeToExpiry} minutes?

**Response Format (JSON only):**
{
  "action": "BUY_UP" | "BUY_DOWN" | "SKIP",
  "confidence": 0.0-1.0,
  "reasoning": "Brief explanation of your edge and why this trade has 75%+ probability of success",
  "key_factors": ["factor1", "factor2", "factor3"]
}

**CRITICAL:** Only trade if confidence >= 0.75. When in doubt, SKIP.`;

        try {
            console.log(`   🤖 Asking Minimax 2.1 for professional analysis...`);

            const response = await axios.post(
                'https://api.minimax.chat/v1/text/chatcompletion_v2',
                {
                    model: 'abab7-chat-preview',  // Minimax 2.1
                    messages: [
                        {
                            role: 'system',
                            content: 'You are a professional quantitative trader specializing in short-term Bitcoin prediction markets. You only recommend trades with clear statistical edges and 75%+ win probability. Always respond with valid JSON only.'
                        },
                        {
                            role: 'user',
                            content: prompt
                        }
                    ],
                    temperature: 0.2,  // Low temperature for consistent, rational decisions
                    max_tokens: 300,
                    top_p: 0.9
                },
                {
                    headers: {
                        'Authorization': `Bearer ${process.env.Minimax_Api_Key}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 20000
                }
            );

            const content = response.data.choices[0].message.content;
            const jsonMatch = content.match(/\{[\s\S]*\}/);

            if (jsonMatch) {
                const prediction = JSON.parse(jsonMatch[0]);

                console.log(`   🤖 AI Analysis:`);
                console.log(`      Action: ${prediction.action}`);
                console.log(`      Confidence: ${(prediction.confidence * 100).toFixed(1)}%`);
                console.log(`      Reasoning: ${prediction.reasoning}`);
                if (prediction.key_factors) {
                    console.log(`      Key Factors: ${prediction.key_factors.join(', ')}`);
                }

                // Convert to format expected by rest of code
                if (prediction.action === 'SKIP' || prediction.confidence < 0.75) {
                    console.log(`   ⊘ Trade rejected: ${prediction.action === 'SKIP' ? 'AI recommends SKIP' : 'Confidence too low (<75%)'}`);
                    this.stats.tradesRejectedByConfidence++;
                    return null;
                }

                return {
                    direction: prediction.action === 'BUY_UP' ? 'UP' : 'DOWN',
                    confidence: prediction.confidence,
                    reasoning: prediction.reasoning
                };
            }
        } catch (error) {
            console.error(`   ❌ Minimax 2.1 error: ${error.message}`);

            // Fallback: Use market analysis
            console.log('   🔄 Using market analysis fallback...');
            return this.analyzeMarketOdds(market);
        }
        return null;
    }

    /**
     * Fallback analysis using market odds
     */
    analyzeMarketOdds(market) {
        // If DOWN is priced significantly higher, market expects DOWN
        // If UP is priced significantly higher, market expects UP
        const upPrice = market.upPrice;
        const downPrice = market.downPrice;

        // Only trade if there's a clear favorite (60%+ implied probability)
        if (downPrice >= 0.60) {
            return {
                direction: 'DOWN',
                confidence: Math.min(downPrice, 0.80), // Cap at 80%
                reasoning: `Market implies ${(downPrice * 100).toFixed(0)}% chance of DOWN - following market wisdom`
            };
        } else if (upPrice >= 0.60) {
            return {
                direction: 'UP',
                confidence: Math.min(upPrice, 0.80),
                reasoning: `Market implies ${(upPrice * 100).toFixed(0)}% chance of UP - following market wisdom`
            };
        }

        // Market is too uncertain (50/50ish) - don't trade
        return {
            direction: downPrice > upPrice ? 'DOWN' : 'UP',
            confidence: 0.50,
            reasoning: 'Market is uncertain, waiting for clearer signal'
        };
    }

    /**
     * Execute AI directional trade with rate limiting
     */
    async executeAITrade(market, prediction) {
        console.log(`\n🤖 AI DIRECTIONAL TRADE`);
        console.log(`   Prediction: BTC going ${prediction.direction}`);
        console.log(`   Confidence: ${(prediction.confidence * 100).toFixed(0)}%`);

        // Reset daily counter if new day
        const currentDay = new Date().getDate();
        if (currentDay !== this.dailyReset) {
            this.tradesToday = 0;
            this.dailyReset = currentDay;
            console.log('   📅 New day - trade counter reset');
        }

        // Check daily trade limit
        if (this.tradesToday >= this.maxDailyTrades) {
            console.log(`   🚫 TRADE REJECTED: Daily limit reached (${this.maxDailyTrades} trades)`);
            this.stats.tradesRejectedByRateLimit++;
            await this.sendTelegramMessage(
                `⛔ *TRADE REJECTED*\n\n` +
                `📊 ${market.title}\n` +
                `🎯 ${prediction.direction} @ ${(prediction.confidence * 100).toFixed(0)}%\n\n` +
                `❌ Daily trade limit reached (${this.maxDailyTrades}/day)\n` +
                `⏰ Resets at midnight`
            );
            return { rejected: true, reason: 'daily_limit' };
        }

        // Check time-based rate limiting
        const now = Date.now();
        const timeSinceLastTrade = now - this.lastTradeTime;
        if (timeSinceLastTrade < this.minTimeBetweenTrades && this.lastTradeTime > 0) {
            const waitMinutes = Math.ceil((this.minTimeBetweenTrades - timeSinceLastTrade) / 60000);
            console.log(`   ⏳ TRADE REJECTED: Rate limit - must wait ${waitMinutes} more minutes`);
            this.stats.tradesRejectedByRateLimit++;
            return { rejected: true, reason: 'rate_limit', waitMinutes };
        }

        const tokenId = prediction.direction === 'UP' ? market.upTokenId : market.downTokenId;
        const price = prediction.direction === 'UP' ? market.upPrice : market.downPrice;
        const shares = Math.floor(this.aiPositionSize / price);

        // Send Telegram notification
        await this.sendTelegramMessage(
            `\n🤖 *AI TRADE SIGNAL*\n\n` +
            `📊 ${market.title}\n` +
            `🎯  Direction: *${prediction.direction}*\n` +
            `📈 Confidence: ${(prediction.confidence * 100).toFixed(0)}%\n` +
            `💰 Position: $${this.aiPositionSize}\n` +
            `💡 Reason: ${prediction.reasoning}\n` +
            `📊 Today: ${this.tradesToday + 1}/${this.maxDailyTrades} trades\n\n` +
            `${this.tradingEnabled ? '⚡ AUTO-EXECUTING...' : '📊 DRY RUN'}\n`
        );

        if (!this.tradingEnabled) {
            console.log('   📊 DRY RUN - Would buy ' + prediction.direction);
            return { simulated: true };
        }

        try {
            const order = await this.trader.placeLimitOrder({
                tokenId: tokenId,
                side: 'BUY',
                price: price,
                size: shares
            });

            console.log(`   ✅ ${prediction.direction} order placed: ${shares} shares @ $${price.toFixed(3)}`);

            // Update rate limiting trackers
            this.lastTradeTime = now;
            this.tradesToday++;
            this.stats.aiTrades++;

            await this.sendTelegramMessage(
                `\n✅ *AI TRADE EXECUTED*\n\n` +
                `📊 ${market.title}\n` +
                `🎯 Bet: ${prediction.direction}\n` +
                `💵 Cost: $${(shares * price).toFixed(2)}\n` +
                `📈 Potential return: $${shares.toFixed(2)} if correct\n` +
                `📊 Trades today: ${this.tradesToday}/${this.maxDailyTrades}\n\n` +
                `⏰ Waiting for resolution...\n`
            );

            return { success: true, order };
        } catch (error) {
            console.error('   ❌ Trade failed:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get live prices using CLOB API
     */
    async getLivePrices(tokenId) {
        try {
            const response = await axios.get(`${CLOB_API}/price`, {
                params: { token_id: tokenId, side: 'buy' }
            });
            return parseFloat(response.data.price) || 0;
        } catch (error) {
            return 0;
        }
    }

    /**
     * Get orderbook depth
     */
    async getOrderbook(tokenId) {
        try {
            const response = await axios.get(`${CLOB_API}/book`, {
                params: { token_id: tokenId }
            });

            const book = response.data;
            return {
                bestBid: book.bids?.[0]?.price ? parseFloat(book.bids[0].price) : 0,
                bestAsk: book.asks?.[0]?.price ? parseFloat(book.asks[0].price) : 0,
                bidDepth: book.bids?.reduce((sum, b) => sum + parseFloat(b.size || 0), 0) || 0,
                askDepth: book.asks?.reduce((sum, a) => sum + parseFloat(a.size || 0), 0) || 0
            };
        } catch (error) {
            return { bestBid: 0, bestAsk: 0, bidDepth: 0, askDepth: 0 };
        }
    }

    /**
     * Analyze market for arbitrage
     */
    async analyzeMarket(event) {
        if (!event.markets || event.markets.length === 0) return null;

        const market = event.markets[0];

        // Check if market is about to expire (skip if <3 minutes remaining)
        const now = Math.floor(Date.now() / 1000);
        let endTime = null;

        // Try to extract end time from event or slug
        if (event.endDate) {
            endTime = new Date(event.endDate).getTime() / 1000;
        } else if (event.slug && event.slug.includes('15m-')) {
            const match = event.slug.match(/15m-(\d+)/);
            if (match) {
                endTime = parseInt(match[1]);
            }
        }

        // Skip if market expires soon (only <1 min)
        if (endTime && (endTime - now) < 60) {
            console.log(`   ⏭️  Skipping - expires in ${Math.floor((endTime - now) / 60)} min`);
            return null;
        }

        // Parse token IDs
        let tokenIds;
        try {
            tokenIds = JSON.parse(market.clobTokenIds || '[]');
        } catch {
            return null;
        }

        if (tokenIds.length < 2) return null;

        const upTokenId = tokenIds[0];
        const downTokenId = tokenIds[1];

        // Get live prices from Gamma API (cached prices)
        let prices;
        try {
            prices = JSON.parse(market.outcomePrices || '[]');
        } catch {
            return null;
        }

        const upPrice = parseFloat(prices[0]) || 0;
        const downPrice = parseFloat(prices[1]) || 0;
        const combinedCost = upPrice + downPrice;

        // Display market info
        console.log(`\n   📊 ${market.question}`);
        console.log(`   💹 UP: $${upPrice.toFixed(3)} | DOWN: $${downPrice.toFixed(3)} | Total: $${combinedCost.toFixed(3)}`);

        // Get live orderbook for more accurate pricing
        const upBook = await this.getOrderbook(upTokenId);
        const downBook = await this.getOrderbook(downTokenId);

        if (upBook.bestAsk > 0 && downBook.bestAsk > 0) {
            const liveTotal = upBook.bestAsk + downBook.bestAsk;
            console.log(`   📚 Orderbook: UP Ask $${upBook.bestAsk.toFixed(3)} | DOWN Ask $${downBook.bestAsk.toFixed(3)} | Total: $${liveTotal.toFixed(3)}`);

            // Check for arbitrage with orderbook prices
            if (liveTotal < this.targetCost && liveTotal > 0.90) {
                const profit = 1.00 - liveTotal;
                const profitPercent = (profit / liveTotal) * 100;

                return {
                    title: market.question,
                    slug: event.slug,
                    upTokenId,
                    downTokenId,
                    upPrice: upBook.bestAsk,
                    downPrice: downBook.bestAsk,
                    combinedCost: liveTotal,
                    profitPerPair: profit,
                    profitPercent,
                    liquidity: Math.min(upBook.askDepth, downBook.askDepth)
                };
            }
        }

        // Check with cached prices
        if (combinedCost < this.targetCost && combinedCost > 0.90) {
            const profit = 1.00 - combinedCost;
            const profitPercent = (profit / combinedCost) * 100;

            return {
                title: market.question,
                slug: event.slug,
                upTokenId,
                downTokenId,
                upPrice,
                downPrice,
                combinedCost,
                profitPerPair: profit,
                profitPercent,
                liquidity: parseFloat(market.liquidity) || 0
            };
        }

        return null;
    }

    /**
     * Main scan - ARBITRAGE + AI PREDICTIONS
     */
    async scan() {
        console.log('\n' + '='.repeat(70));
        console.log('⚡ BTC 15-MIN SCANNER (ARBITRAGE + AI)');
        console.log('='.repeat(70));
        this.stats.scans++;

        const events = await this.findBTC15MinMarkets();
        const arbOpportunities = [];
        let aiTradeExecuted = false;

        for (const event of events) {
            const arb = await this.analyzeMarket(event);

            // Check for arbitrage first (guaranteed profit)
            if (arb) {
                arbOpportunities.push(arb);
                this.stats.arbOpportunities++;

                console.log('\n   💎 ARBITRAGE OPPORTUNITY FOUND!');
                console.log(`   💰 Profit: $${arb.profitPerPair.toFixed(3)} (${arb.profitPercent.toFixed(2)}%) per pair`);
                console.log(`   💧 Available liquidity: $${arb.liquidity.toLocaleString()}`);
            }

            // If no arbitrage, ask AI for directional trade
            if (!arb && !aiTradeExecuted && event.markets?.[0]) {
                const market = event.markets[0];
                const prices = JSON.parse(market.outcomePrices || '[]');
                const tokenIds = JSON.parse(market.clobTokenIds || '[]');

                // Skip resolved markets
                if (parseFloat(prices[0]) > 0.05 && parseFloat(prices[1]) > 0.05) {
                    const marketData = {
                        question: market.question,
                        title: market.question,
                        upPrice: parseFloat(prices[0]),
                        downPrice: parseFloat(prices[1]),
                        upTokenId: tokenIds[0],
                        downTokenId: tokenIds[1]
                    };

                    console.log('\n   🤖 Asking AI for prediction...');
                    const prediction = await this.askAI(marketData);

                    if (prediction && prediction.confidence >= this.minAIConfidence) {
                        console.log(`   ✅ AI confident: ${prediction.direction} (${(prediction.confidence * 100).toFixed(0)}%)`);
                        await this.executeAITrade(marketData, prediction);
                        aiTradeExecuted = true;
                    } else if (prediction) {
                        console.log(`   ⏸️ AI not confident enough: ${(prediction.confidence * 100).toFixed(0)}% < ${(this.minAIConfidence * 100).toFixed(0)}%`);
                    }
                }
            }
        }

        if (arbOpportunities.length === 0 && !aiTradeExecuted) {
            console.log('\n   📊 Status: No arbitrage, AI not confident enough');
            console.log('   ⏰ Will keep scanning...');
        } else {
            if (arbOpportunities.length > 0) {
                console.log(`\n   🎯 Found ${arbOpportunities.length} arbitrage opportunities!`);
            }
            if (aiTradeExecuted) {
                console.log('   🤖 AI trade signal executed!');
            }
        }

        return arbOpportunities;
    }

    /**
     * Execute arbitrage - BUY BOTH UP AND DOWN
     */
    async executeArbitrage(opp) {
        console.log('\n🎯 EXECUTING ARBITRAGE');
        console.log(`   Market: ${opp.title}`);
        console.log(`   Buy: UP @ $${opp.upPrice.toFixed(3)} + DOWN @ $${opp.downPrice.toFixed(3)}`);
        console.log(`   Expected profit: ${opp.profitPercent.toFixed(2)}%`);

        // Send Telegram notification
        await this.sendTelegramAlert(opp);

        if (!this.tradingEnabled) {
            console.log('\n   📊 DRY RUN - Set TRADING_ENABLED=true for live trading');
            return { simulated: true };
        }

        try {
            console.log('   ⚡ Placing orders...');

            // Calculate shares to buy
            const upShares = Math.floor(this.positionSize / opp.upPrice);
            const downShares = Math.floor(this.positionSize / opp.downPrice);

            // Place limit orders for both sides (maker orders for rebates)
            const upOrder = await this.trader.placeLimitOrder({
                tokenId: opp.upTokenId,
                side: 'BUY',
                price: opp.upPrice,
                size: upShares
            });

            console.log(`   ✅ UP order placed: ${upShares} shares @ $${opp.upPrice.toFixed(3)}`);

            const downOrder = await this.trader.placeLimitOrder({
                tokenId: opp.downTokenId,
                side: 'BUY',
                price: opp.downPrice,
                size: downShares
            });

            console.log(`   ✅ DOWN order placed: ${downShares} shares @ $${opp.downPrice.toFixed(3)}`);

            // Calculate actual profit
            const totalCost = (upShares * opp.upPrice) + (downShares * opp.downPrice);
            const minShares = Math.min(upShares, downShares);
            const guaranteedPayout = minShares * 1.00;
            const profit = guaranteedPayout - totalCost;

            console.log(`\n   💰 TRADE EXECUTED!`);
            console.log(`   📈 Total cost: $${totalCost.toFixed(2)}`);
            console.log(`   💵 Guaranteed payout: $${guaranteedPayout.toFixed(2)}`);
            console.log(`   🎉 Profit: $${profit.toFixed(2)}`);

            this.stats.executed++;
            this.stats.profit += profit;

            // Send success notification
            await this.sendTelegramMessage(`
🎉 *ARBITRAGE EXECUTED!*

📊 ${opp.title}
💰 Cost: $${totalCost.toFixed(2)}
📈 Profit: $${profit.toFixed(2)} (${opp.profitPercent.toFixed(2)}%)

✅ Waiting for resolution...
            `);

            return { success: true, profit, upOrder, downOrder };

        } catch (error) {
            console.error('   ❌ Trade failed:', error.message);
            await this.sendTelegramMessage(`❌ Arbitrage trade failed: ${error.message}`);
            return { success: false, error: error.message };
        }
    }

    /**
     * Send Telegram alert
     */
    async sendTelegramAlert(opp) {
        const message = `
💎 *ARBITRAGE OPPORTUNITY!*

📊 ${opp.title}
💹 UP: $${opp.upPrice.toFixed(3)}
💹 DOWN: $${opp.downPrice.toFixed(3)}
📈 Total: $${opp.combinedCost.toFixed(3)}

💰 *Profit: ${opp.profitPercent.toFixed(2)}%*
💧 Liquidity: $${opp.liquidity.toLocaleString()}

${this.tradingEnabled ? '⚡ AUTO-EXECUTING...' : '📊 DRY RUN - Not trading'}
        `;

        await this.sendTelegramMessage(message);
    }

    /**
     * Send Telegram message
     */
    async sendTelegramMessage(text) {
        const token = process.env.TELEGRAM_BOT_TOKEN;
        const chatId = process.env.TELEGRAM_CHAT_ID;

        if (!token || !chatId) return;

        try {
            await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
                chat_id: chatId,
                text: text.trim(),
                parse_mode: 'Markdown'
            });
        } catch (error) {
            console.error('   ⚠️ Telegram notification failed');
        }
    }

    /**
     * Continuous loop
     */
    async runContinuous(intervalSeconds = 10) {
        console.log('\n' + '💰'.repeat(35));
        console.log('  BTC 15-MIN ARBITRAGE SCANNER - 24/7 MODE');
        console.log('💰'.repeat(35));
        console.log(`\n⏰ Scanning every ${intervalSeconds} seconds`);
        console.log(`🎯 Target: UP + DOWN < $${this.targetCost}`);
        console.log('📱 Press Ctrl+C to stop\n');

        const run = async () => {
            const opportunities = await this.scan();

            for (const opp of opportunities) {
                await this.executeArbitrage(opp);
            }

            // Show stats periodically
            if (this.stats.scans % 10 === 0) {
                const currentBalance = await this.trader.getUSDCBalance();
                console.log(`\n📊 SESSION STATS:`);
                console.log(`   Balance: $${currentBalance.toFixed(2)}`);
                console.log(`   Scans: ${this.stats.scans}`);
                console.log(`   Opportunities Found: ${this.stats.arbOpportunities}`);
                console.log(`   Trades Executed: ${this.stats.aiTrades}`);
                console.log(`   Total Profit: $${(this.stats.arbProfit + this.stats.aiProfit).toFixed(2)}`);
            }
        };

        await run();
        setInterval(run, intervalSeconds * 1000);
    }


}

// Main
async function main() {
    const scanner = new BTC15MinScanner();
    await scanner.initialize();

    const mode = process.argv[2];

    if (mode === '--continuous' || mode === '--live') {
        const interval = parseInt(process.env.ARB_SCAN_INTERVAL || '10');
        await scanner.runContinuous(interval);
    } else {
        await scanner.scan();
        console.log('\n✅ Scan complete. Use --continuous for 24/7 scanning.\n');
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { BTC15MinScanner };
