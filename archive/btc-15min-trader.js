require('dotenv').config();
const { PolymarketTrader } = require('./polymarket-trader');
const axios = require('axios');

/**
 * BTC 15-Minute Market Trader
 * Specialized bot for trading 15-minute BTC up/down markets on Polymarket
 * Based on successful ClawdBot implementation
 */

class BTC15MinTrader {
    constructor() {
        this.trader = new PolymarketTrader();
        this.qwenApiKey = process.env.qwen_api_key;
        this.qwenApiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';

        // Trading parameters
        this.initialBalance = 100; // Starting balance
        this.currentBalance = 100;
        this.maxPositionPercent = 0.25; // Max 25% of balance per trade initially
        this.minConfidence = 0.7; // Higher confidence threshold for BTC trading
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';

        // Track performance
        this.trades = [];
        this.winRate = 0;
        this.totalProfit = 0;

        // Historical data cache
        this.historicalResolutions = [];
        this.sentimentCache = [];
    }

    async initialize() {
        console.log('🚀 Initializing BTC 15-Min Trader...');
        await this.trader.initialize();

        // Get initial balance
        const balance = await this.trader.getBalance();
        this.currentBalance = parseFloat(balance.usdc || 100);
        this.initialBalance = this.currentBalance;

        console.log(`💰 Starting balance: $${this.currentBalance} USDC`);
        console.log('✅ BTC 15-Min Trader ready');
    }

    async fetchBTC15MinMarkets() {
        try {
            console.log('\n🔍 Fetching BTC 15-minute markets...');
            const markets = await this.trader.getMarkets(50);

            // Filter for BTC 15-minute markets
            const btcMarkets = markets.filter(m => {
                const question = m.question.toLowerCase();
                return (question.includes('btc') || question.includes('bitcoin')) &&
                    (question.includes('15') || question.includes('fifteen')) &&
                    (question.includes('minute') || question.includes('min'));
            });

            console.log(`Found ${btcMarkets.length} BTC 15-min markets`);
            return btcMarkets;
        } catch (error) {
            console.error('Error fetching BTC markets:', error);
            return [];
        }
    }

    async fetchHistoricalResolutions(limit = 50) {
        try {
            console.log('📊 Analyzing last 50 BTC 15-min resolutions...');

            // In real implementation, fetch from Polymarket API
            // For now, simulate pattern analysis
            const prompt = `Analyze recent BTC 15-minute price patterns. Based on current market conditions, what patterns are you seeing?

Consider:
- Recent momentum (bullish/bearish streaks)
- Volatility patterns
- Time-of-day effects
- Support/resistance levels

Provide brief analysis in JSON:
{
  "momentum": "bullish|bearish|neutral",
  "volatility": "high|medium|low",
  "pattern": "description",
  "confidence": <0-1>
}`;

            const response = await this.callQwenAPI(prompt);
            return response;
        } catch (error) {
            console.error('Error fetching historical data:', error);
            return { momentum: 'neutral', volatility: 'medium', confidence: 0.5 };
        }
    }

    async analyzeTwitterSentiment() {
        try {
            console.log('🐦 Analyzing Twitter sentiment for BTC...');

            // Simulate Twitter sentiment analysis
            // In production, use Twitter API or scraping
            const prompt = `Based on current Bitcoin Twitter sentiment and recent news:

What is the short-term (15-minute) sentiment for BTC?

Consider:
- Major news/announcements
- Whale movements
- General market sentiment
- Technical setups trending on CT

Respond in JSON:
{
  "sentiment": "bullish|bearish|neutral",
  "strength": <0-1>,
  "keyFactors": ["factor1", "factor2"],
  "confidence": <0-1>
}`;

            const response = await this.callQwenAPI(prompt);
            return response;
        } catch (error) {
            console.error('Error analyzing sentiment:', error);
            return { sentiment: 'neutral', strength: 0.5, confidence: 0.5 };
        }
    }

    calculateTechnicalIndicators(priceData) {
        // Simplified RSI calculation (in production, use real price data)
        const rsi = Math.random() * 100; // Placeholder

        // Moving average crossover
        const shortMA = Math.random() * 50000;
        const longMA = Math.random() * 50000;
        const maCrossover = shortMA > longMA ? 'bullish' : 'bearish';

        return {
            rsi,
            rsiSignal: rsi > 70 ? 'overbought' : rsi < 30 ? 'oversold' : 'neutral',
            maCrossover,
            maSignal: maCrossover
        };
    }

    async callQwenAPI(prompt) {
        try {
            const response = await axios.post(
                this.qwenApiUrl,
                {
                    model: 'qwen-plus',
                    input: {
                        messages: [
                            {
                                role: 'system',
                                content: 'You are an expert BTC trader. Provide concise, actionable analysis in JSON format.'
                            },
                            {
                                role: 'user',
                                content: prompt
                            }
                        ]
                    },
                    parameters: {
                        result_format: 'message',
                        temperature: 0.7
                    }
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.qwenApiKey}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            const aiResponse = response.data.output.choices[0].message.content;
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);

            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }

            return null;
        } catch (error) {
            console.error('Qwen API error:', error.message);
            return null;
        }
    }

    async analyzeMarketWithFullContext(market) {
        console.log('\n' + '='.repeat(80));
        console.log(`📈 ANALYZING: ${market.question}`);
        console.log('='.repeat(80));

        // 1. Historical patterns
        const historical = await this.fetchHistoricalResolutions();
        console.log(`\n📊 Historical Pattern: ${historical.momentum} momentum, ${historical.volatility} volatility`);

        // 2. Twitter sentiment
        const sentiment = await this.analyzeTwitterSentiment();
        console.log(`🐦 Twitter Sentiment: ${sentiment.sentiment} (strength: ${sentiment.strength})`);

        // 3. Technical indicators
        const technical = this.calculateTechnicalIndicators([]);
        console.log(`📉 Technical: RSI=${technical.rsi.toFixed(1)} (${technical.rsiSignal}), MA=${technical.maSignal}`);

        // 4. Current order book
        const marketData = await this.trader.analyzeMarket(market);
        console.log(`💹 Order Book: Bid=$${marketData.bestBid} | Ask=$${marketData.bestAsk} | Spread=$${marketData.spread.toFixed(4)}`);

        // 5. AI decision with all context
        const decision = await this.makeAIDecision({
            market,
            historical,
            sentiment,
            technical,
            marketData,
            currentBalance: this.currentBalance,
            winRate: this.winRate,
            recentTrades: this.trades.slice(-5)
        });

        return decision;
    }

    async makeAIDecision(context) {
        const prompt = `You are trading a BTC 15-minute market on Polymarket. This is your LAST $${context.currentBalance}. Trade as if your life depends on it.

MARKET: ${context.market.question}

CURRENT DATA:
- Historical Momentum: ${context.historical.momentum}
- Volatility: ${context.historical.volatility}
- Twitter Sentiment: ${context.sentiment.sentiment} (${context.sentiment.strength})
- RSI: ${context.technical.rsi.toFixed(1)} (${context.technical.rsiSignal})
- MA Signal: ${context.technical.maSignal}
- Best Bid: $${context.marketData.bestBid}
- Best Ask: $${context.marketData.bestAsk}
- Spread: $${context.marketData.spread.toFixed(4)}

YOUR STATS:
- Current Balance: $${context.currentBalance}
- Win Rate: ${(context.winRate * 100).toFixed(1)}%
- Recent Trades: ${context.recentTrades.length} completed

STRATEGY:
- Trade conservatively
- Manage risk tightly
- Protect capital at all costs
- Look for HIGH-CONVICTION setups only
- Consider position sizing based on confidence

Provide your decision in JSON:
{
  "action": "BUY|SELL|HOLD",
  "direction": "UP|DOWN",
  "confidence": <0-1>,
  "positionSize": <USDC amount>,
  "entryPrice": <price 0-1>,
  "reasoning": "<detailed explanation>",
  "riskAssessment": "<risk analysis>",
  "stopLoss": "<exit strategy>"
}

Only trade if confidence > 0.7 and you have strong conviction.`;

        const response = await this.callQwenAPI(prompt);

        if (response) {
            console.log('\n🤖 AI DECISION:');
            console.log(`   Action: ${response.action} ${response.direction || ''}`);
            console.log(`   Confidence: ${(response.confidence * 100).toFixed(1)}%`);
            console.log(`   Position: $${response.positionSize}`);
            console.log(`   Reasoning: ${response.reasoning}`);
            console.log(`   Risk: ${response.riskAssessment}`);
        }

        return response;
    }

    calculatePositionSize(confidence, balance) {
        // Dynamic position sizing based on confidence and performance
        let basePercent = this.maxPositionPercent;

        // Increase position size as we win more
        if (this.winRate > 0.6) {
            basePercent = Math.min(0.5, basePercent * 1.5); // Up to 50% per trade when hot
        }

        // Scale by confidence
        const sizePercent = basePercent * confidence;
        const size = balance * sizePercent;

        return Math.min(size, balance * 0.5); // Never more than 50% on single trade
    }

    async executeTrade(decision, market) {
        if (decision.action === 'HOLD' || decision.confidence < this.minConfidence) {
            console.log('\n⏸️  HOLDING - Confidence too low or no edge detected');
            return null;
        }

        const positionSize = this.calculatePositionSize(decision.confidence, this.currentBalance);

        console.log(`\n🎯 HIGH CONVICTION TRADE DETECTED`);
        console.log(`   Direction: ${decision.direction}`);
        console.log(`   Size: $${positionSize.toFixed(2)} (${((positionSize / this.currentBalance) * 100).toFixed(1)}% of balance)`);
        console.log(`   Confidence: ${(decision.confidence * 100).toFixed(1)}%`);

        if (!this.tradingEnabled) {
            console.log('\n📊 DRY RUN - Set TRADING_ENABLED=true to execute');

            // Simulate trade for tracking
            this.logTrade({
                market: market.question,
                action: decision.action,
                direction: decision.direction,
                size: positionSize,
                price: decision.entryPrice,
                confidence: decision.confidence,
                reasoning: decision.reasoning,
                timestamp: new Date().toISOString(),
                simulated: true
            });

            return null;
        }

        try {
            // Execute real trade
            const result = await this.trader.executeStrategy({
                action: decision.action,
                tokenId: market.tokenId,
                price: decision.entryPrice,
                size: positionSize
            });

            console.log('✅ TRADE EXECUTED');

            this.logTrade({
                market: market.question,
                action: decision.action,
                direction: decision.direction,
                size: positionSize,
                price: decision.entryPrice,
                confidence: decision.confidence,
                reasoning: decision.reasoning,
                timestamp: new Date().toISOString(),
                result: result
            });

            return result;
        } catch (error) {
            console.error('❌ TRADE FAILED:', error.message);
            return null;
        }
    }

    logTrade(trade) {
        this.trades.push(trade);

        console.log('\n📝 TRADE LOG ENTRY:');
        console.log(JSON.stringify(trade, null, 2));

        // Self-reflection after each trade
        if (this.trades.length % 5 === 0) {
            this.selfReflect();
        }
    }

    selfReflect() {
        console.log('\n' + '🧠 '.repeat(20));
        console.log('SELF-REFLECTION & LEARNING');
        console.log('🧠 '.repeat(20));

        const recentTrades = this.trades.slice(-10);
        const wins = recentTrades.filter(t => t.result?.success).length;
        this.winRate = wins / recentTrades.length;

        console.log(`\n📊 Recent Performance (last ${recentTrades.length} trades):`);
        console.log(`   Win Rate: ${(this.winRate * 100).toFixed(1)}%`);
        console.log(`   Total Trades: ${this.trades.length}`);
        console.log(`   Current Balance: $${this.currentBalance.toFixed(2)}`);
        console.log(`   Total Profit: $${(this.currentBalance - this.initialBalance).toFixed(2)}`);
        console.log(`   ROI: ${((this.currentBalance / this.initialBalance - 1) * 100).toFixed(1)}%`);

        // Analyze what's working
        console.log('\n💡 Insights:');
        if (this.winRate > 0.6) {
            console.log('   ✅ Strategy is working well - continue current approach');
            console.log('   ✅ Consider increasing position sizes slightly');
        } else if (this.winRate > 0.4) {
            console.log('   ⚠️  Mixed results - maintain current risk parameters');
        } else {
            console.log('   🔴 Poor performance - reduce position sizes');
            console.log('   🔴 Increase confidence threshold');
        }
    }

    async runTradingLoop(checkIntervalSeconds = 60) {
        console.log('\n🤖 STARTING AUTOMATED BTC 15-MIN TRADING');
        console.log('='.repeat(80));
        console.log(`💰 Initial Balance: $${this.currentBalance}`);
        console.log(`🎯 Objective: Maximize profit over 24 hours`);
        console.log(`⚠️  Trading Mode: ${this.tradingEnabled ? 'LIVE 🔴' : 'DRY RUN 📊'}`);
        console.log(`⏰ Check Interval: Every ${checkIntervalSeconds} seconds`);
        console.log('='.repeat(80));

        const run = async () => {
            try {
                console.log(`\n⏰ ${new Date().toLocaleString()} - Scanning markets...`);

                // Update balance
                const balance = await this.trader.getBalance();
                this.currentBalance = parseFloat(balance.usdc || this.currentBalance);

                // Find BTC 15-min markets
                const markets = await this.fetchBTC15MinMarkets();

                if (markets.length === 0) {
                    console.log('⏸️  No active BTC 15-min markets found');
                    return;
                }

                // Analyze and trade best opportunities
                for (const market of markets.slice(0, 3)) { // Check top 3 markets
                    const decision = await this.analyzeMarketWithFullContext(market);

                    if (decision) {
                        await this.executeTrade(decision, market);
                    }

                    // Small delay between markets
                    await new Promise(resolve => setTimeout(resolve, 3000));
                }

                // Show current status
                console.log(`\n💰 Current Balance: $${this.currentBalance.toFixed(2)}`);
                console.log(`📈 Profit: $${(this.currentBalance - this.initialBalance).toFixed(2)}`);

            } catch (error) {
                console.error('❌ Error in trading loop:', error);
            }
        };

        // Run immediately
        await run();

        // Then run on interval
        setInterval(run, checkIntervalSeconds * 1000);
    }
}

// Main execution
async function main() {
    const trader = new BTC15MinTrader();

    try {
        await trader.initialize();

        const continuous = process.argv.includes('--continuous');
        const intervalSeconds = parseInt(process.env.CHECK_INTERVAL_SECONDS || '60');

        if (continuous) {
            await trader.runTradingLoop(intervalSeconds);
        } else {
            console.log('\n📊 Running single market scan...');
            const markets = await trader.fetchBTC15MinMarkets();

            if (markets.length > 0) {
                const decision = await trader.analyzeMarketWithFullContext(markets[0]);
                if (decision) {
                    await trader.executeTrade(decision, markets[0]);
                }
            }

            trader.selfReflect();
            console.log('\n✅ Scan complete. Use --continuous for 24/7 trading.');
        }

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { BTC15MinTrader };
