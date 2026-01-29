require('dotenv').config();
const { PolymarketStrategySDK } = require('./polymarket-strategy-sdk');
const axios = require('axios');

/**
 * ⚡ BTC 15-MINUTE UP/DOWN STRATEGY
 * 
 * FOCUS: Only trade "Will BTC go UP or DOWN in the next 15 minutes?" markets
 * GOAL: High-frequency, data-driven decisions every 15 minutes
 */

// Qwen AI analyzer for BTC
class BTC15MinAIAnalyzer {
    constructor() {
        this.qwenApiKey = process.env.qwen_api_key;
        this.qwenApiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';
        this.lastBTCPrice = null;
        this.priceHistory = [];
    }

    async getCurrentBTCPrice() {
        try {
            const response = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true');
            const price = response.data.bitcoin.usd;
            const change24h = response.data.bitcoin.usd_24h_change;

            // Track price history for momentum
            this.priceHistory.push({ price, timestamp: Date.now() });
            if (this.priceHistory.length > 10) {
                this.priceHistory.shift(); // Keep last 10 data points
            }

            return { price, change24h };
        } catch (error) {
            console.error('  ❌ Error fetching BTC price:', error.message);
            return null;
        }
    }

    calculateMomentum() {
        if (this.priceHistory.length < 2) return 'neutral';

        const recent = this.priceHistory.slice(-5);
        const older = this.priceHistory.slice(0, 5);

        const recentAvg = recent.reduce((sum, p) => sum + p.price, 0) / recent.length;
        const olderAvg = older.length > 0
            ? older.reduce((sum, p) => sum + p.price, 0) / older.length
            : recentAvg;

        const change = ((recentAvg - olderAvg) / olderAvg) * 100;

        if (change > 0.1) return 'bullish';
        if (change < -0.1) return 'bearish';
        return 'neutral';
    }

    async analyze15MinMarket(market, data) {
        console.log(`\n  ⚡ Analyzing 15-min BTC market: ${market.question}`);

        // Get real-time BTC price
        const btcData = await this.getCurrentBTCPrice();
        if (!btcData) {
            return { action: 'HOLD', reasoning: 'Could not fetch BTC price' };
        }

        const momentum = this.calculateMomentum();

        console.log(`  💹 BTC Price: $${btcData.price.toLocaleString()}`);
        console.log(`  📊 24h Change: ${btcData.change24h.toFixed(2)}%`);
        console.log(`  📈 Momentum: ${momentum}`);

        // Ask Qwen AI for decision
        const prompt = `You are a professional BTC scalper trading 15-minute markets.

MARKET: ${market.question}

CURRENT DATA:
- BTC Price: $${btcData.price.toLocaleString()}
- 24h Change: ${btcData.change24h.toFixed(2)}%
- Recent Momentum: ${momentum}
- Market Price (UP): $${data.midPrice}
- Liquidity: $${data.liquidity}

TASK: Predict if BTC will go UP or DOWN in the next 15 minutes.

Consider:
1. Current price momentum
2. Support/resistance levels near current price
3. Market microstructure (is the market overpriced/underpriced?)
4. 15-minute timeframe is VERY SHORT - focus on immediate momentum

Respond in JSON:
{
  "prediction": "UP|DOWN",
  "confidence": <0-1>,
  "reasoning": "<brief explanation>",
  "shouldTrade": true|false
}

Only set shouldTrade=true if confidence > 0.7`;

        try {
            const response = await axios.post(
                this.qwenApiUrl,
                {
                    model: 'qwen-plus',
                    input: {
                        messages: [
                            {
                                role: 'system',
                                content: 'You are a BTC scalping expert. Be conservative - only trade when you have strong conviction.'
                            },
                            {
                                role: 'user',
                                content: prompt
                            }
                        ]
                    },
                    parameters: {
                        result_format: 'message',
                        temperature: 0.4  // Lower for more consistent predictions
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
                const decision = JSON.parse(jsonMatch[0]);
                console.log(`  🤖 AI Prediction: ${decision.prediction} (${(decision.confidence * 100).toFixed(1)}%)`);
                console.log(`  💡 Reasoning: ${decision.reasoning}`);

                if (!decision.shouldTrade || decision.confidence < 0.7) {
                    return { action: 'HOLD', reasoning: decision.reasoning };
                }

                // Determine BUY or SELL based on prediction
                const action = decision.prediction === 'UP' ? 'BUY' : 'SELL';

                return {
                    action,
                    size: 50,  // $50 per trade
                    confidence: decision.confidence,
                    price: action === 'BUY' ? data.bestAsk : data.bestBid,
                    reasoning: decision.reasoning
                };
            }
        } catch (error) {
            console.error('  ❌ AI error:', error.message);
        }

        return { action: 'HOLD', reasoning: 'AI analysis failed' };
    }
}

const btc15MinAnalyzer = new BTC15MinAIAnalyzer();

// Create the focused strategy
const BTC15MinStrategy = PolymarketStrategySDK.create({
    name: 'BTC 15-Min Up/Down',
    filters: {
        keywords: ['BTC', 'Bitcoin', 'bitcoin', '15', 'fifteen'],
        mustContain: ['minute', 'min', '15'],
        excludeKeywords: ['Trump', 'reserve', 'ETF']
    },
    maxPositionSize: 50,
    minConfidence: 0.7,
    marketLimit: 5,
    evaluate: async (market, data) => {
        // Only analyze 15-minute markets
        const question = market.question.toLowerCase();
        const is15Min = (question.includes('15') || question.includes('fifteen')) &&
            (question.includes('minute') || question.includes('min'));

        if (!is15Min) {
            return { action: 'HOLD' };
        }

        return await btc15MinAnalyzer.analyze15MinMarket(market, data);
    }
});

// Export for Telegram bot
module.exports = { BTC15MinStrategy, btc15MinAnalyzer };

// Standalone runner
async function main() {
    const sdk = new PolymarketStrategySDK();
    await sdk.initialize();

    console.log('\n' + '='.repeat(80));
    console.log('⚡ BTC 15-MINUTE UP/DOWN TRADER');
    console.log('='.repeat(80));
    console.log('\nFocus: Only trading 15-minute BTC prediction markets');
    console.log('Strategy: AI-powered momentum analysis with real-time BTC price\n');

    await sdk.runStrategy(BTC15MinStrategy);
    sdk.generateReport();
}

if (require.main === module) {
    main().catch(console.error);
}
