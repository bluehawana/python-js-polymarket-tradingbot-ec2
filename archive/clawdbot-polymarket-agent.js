require('dotenv').config();
const { PolymarketTrader } = require('./polymarket-trader');
const axios = require('axios');

/**
 * Clawdbot Polymarket Agent
 * Uses Clawdbot AI to make intelligent trading decisions on Polymarket
 */

class ClawdbotPolymarketAgent {
    constructor() {
        this.trader = new PolymarketTrader();
        this.qwenApiKey = process.env.qwen_api_key;
        this.qwenApiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';
        this.maxPositionSize = parseFloat(process.env.MAX_POSITION_SIZE || '100'); // Max USDC per trade
        this.minProbability = parseFloat(process.env.MIN_PROBABILITY || '0.6'); // Min 60% confidence
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';
    }

    async initialize() {
        console.log('Initializing Clawdbot Polymarket Agent...');
        await this.trader.initialize();
        console.log('Agent initialized successfully');
    }

    async analyzeMarketWithAI(marketData) {
        const prompt = `You are an expert prediction market analyst. Analyze the following Polymarket data and provide a trading recommendation.

Market Question: ${marketData.question}
Current Best Bid: ${marketData.bestBid}
Current Best Ask: ${marketData.bestAsk}
Spread: ${marketData.spread}
Bid Volume: ${marketData.bidVolume}
Ask Volume: ${marketData.askVolume}

Please provide:
1. Your probability assessment (0-1) for the YES outcome
2. Trading recommendation (BUY, SELL, or HOLD)
3. Suggested price point
4. Position size recommendation (in USDC, max ${this.maxPositionSize})
5. Confidence level (0-1)
6. Brief reasoning

Respond in JSON format:
{
  "probability": <number>,
  "action": "BUY|SELL|HOLD",
  "price": <number>,
  "size": <number>,
  "confidence": <number>,
  "reasoning": "<string>"
}`;

        try {
            const response = await axios.post(
                this.qwenApiUrl,
                {
                    model: 'qwen-plus',
                    input: {
                        messages: [
                            {
                                role: 'system',
                                content: 'You are a professional prediction market trader. Provide concise, data-driven trading recommendations.'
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
            console.log('\n=== AI Analysis ===');
            console.log(aiResponse);

            // Extract JSON from response
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('Could not parse AI response as JSON');
            }
        } catch (error) {
            console.error('Error analyzing market with AI:', error.message);
            return {
                action: 'HOLD',
                confidence: 0,
                reasoning: 'Error in AI analysis'
            };
        }
    }

    async evaluateAndTrade(market) {
        console.log(`\n=== Evaluating Market ===`);
        console.log(`Question: ${market.question}`);

        // Get market analysis
        const marketData = await this.trader.analyzeMarket(market);
        console.log(`Best Bid: ${marketData.bestBid}, Best Ask: ${marketData.bestAsk}`);
        console.log(`Spread: ${marketData.spread}`);

        // Get AI recommendation
        const aiDecision = await this.analyzeMarketWithAI({
            question: market.question,
            ...marketData
        });

        console.log(`\n=== AI Decision ===`);
        console.log(`Action: ${aiDecision.action}`);
        console.log(`Confidence: ${aiDecision.confidence}`);
        console.log(`Reasoning: ${aiDecision.reasoning}`);

        // Apply risk management filters
        if (aiDecision.confidence < this.minProbability) {
            console.log(`⚠️  Confidence too low (${aiDecision.confidence} < ${this.minProbability}). Skipping trade.`);
            return null;
        }

        if (aiDecision.size > this.maxPositionSize) {
            console.log(`⚠️  Position size too large. Capping at ${this.maxPositionSize}`);
            aiDecision.size = this.maxPositionSize;
        }

        // Execute trade if enabled
        if (this.tradingEnabled && aiDecision.action !== 'HOLD') {
            console.log(`\n🚀 Executing ${aiDecision.action} order...`);
            try {
                const result = await this.trader.executeStrategy({
                    action: aiDecision.action,
                    tokenId: market.tokenId,
                    price: aiDecision.price,
                    size: aiDecision.size
                });

                console.log('✅ Trade executed successfully');
                return result;
            } catch (error) {
                console.error('❌ Trade execution failed:', error.message);
                return null;
            }
        } else {
            console.log(`\n📊 DRY RUN - Would ${aiDecision.action} ${aiDecision.size} @ $${aiDecision.price}`);
            console.log('Set TRADING_ENABLED=true to enable live trading');
            return null;
        }
    }

    async runTradingLoop(intervalMinutes = 15) {
        console.log(`\n🤖 Starting automated trading loop (checking every ${intervalMinutes} minutes)...`);
        console.log(`Trading mode: ${this.tradingEnabled ? 'LIVE' : 'DRY RUN'}`);

        const run = async () => {
            try {
                console.log(`\n${'='.repeat(60)}`);
                console.log(`Scan at: ${new Date().toISOString()}`);
                console.log('='.repeat(60));

                // Get top markets
                const markets = await this.trader.getMarkets(10);

                // Evaluate each market
                for (const market of markets) {
                    await this.evaluateAndTrade(market);

                    // Small delay between markets to avoid rate limiting
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }

                // Check current positions
                const openOrders = await this.trader.getOpenOrders();
                console.log(`\n📈 Currently ${openOrders.length} open orders`);

            } catch (error) {
                console.error('Error in trading loop:', error);
            }
        };

        // Run immediately
        await run();

        // Then run on interval
        setInterval(run, intervalMinutes * 60 * 1000);
    }
}

// Main execution
async function main() {
    const agent = new ClawdbotPolymarketAgent();

    try {
        await agent.initialize();

        // Check if we should run continuous loop or one-time analysis
        const continuous = process.argv.includes('--continuous');

        if (continuous) {
            // Run continuous trading loop
            const interval = parseInt(process.env.SCAN_INTERVAL_MINUTES || '15');
            await agent.runTradingLoop(interval);
        } else {
            // Run one-time analysis
            console.log('\n📊 Running one-time market analysis...');
            const markets = await agent.trader.getMarkets(5);

            for (const market of markets) {
                await agent.evaluateAndTrade(market);
                await new Promise(resolve => setTimeout(resolve, 2000));
            }

            console.log('\n✅ Analysis complete. Use --continuous flag for automated trading loop.');
        }

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

// Run if called directly
if (require.main === module) {
    main();
}

module.exports = { ClawdbotPolymarketAgent };
