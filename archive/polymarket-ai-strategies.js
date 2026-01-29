require('dotenv').config();
const { PolymarketStrategySDK } = require('./polymarket-strategy-sdk');
const axios = require('axios');

/**
 * 🤖 QWEN AI-POWERED STRATEGY
 * 
 * Uses Qwen AI to analyze markets and make intelligent trading decisions
 * This integrates the AI capabilities from clawdbot-polymarket-agent.js
 * into the Telegram bot system
 */

class QwenAIAnalyzer {
    constructor() {
        this.qwenApiKey = process.env.qwen_api_key;
        this.qwenApiUrl = 'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation';
    }

    async analyzeMarket(market, data) {
        const prompt = `You are an expert Polymarket trader. Analyze this market and provide a trading recommendation.

Market: ${market.question}
Current Price: ${data.midPrice}
Best Bid: ${data.bestBid}
Best Ask: ${data.bestAsk}
Spread: ${data.spread}
Liquidity: ${data.liquidity}
Momentum: ${data.momentum}

Provide:
1. Your probability assessment (0-1)
2. Action (BUY, SELL, or HOLD)
3. Confidence level (0-1)
4. Position size ($10-150)
5. Brief reasoning

Respond in JSON:
{
  "probability": <number>,
  "action": "BUY|SELL|HOLD",
  "confidence": <number>,
  "size": <number>,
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
                                content: 'You are a professional prediction market trader with 90%+ accuracy. Be conservative and only recommend trades with high confidence.'
                            },
                            {
                                role: 'user',
                                content: prompt
                            }
                        ]
                    },
                    parameters: {
                        result_format: 'message',
                        temperature: 0.5  // Lower temperature for more conservative decisions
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

            // Extract JSON from response
            const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const decision = JSON.parse(jsonMatch[0]);
                console.log(`  🤖 AI Analysis: ${decision.action} (${(decision.confidence * 100).toFixed(1)}% confidence)`);
                console.log(`  💡 Reasoning: ${decision.reasoning}`);
                return decision;
            }

            throw new Error('Could not parse AI response');

        } catch (error) {
            console.error('  ❌ Qwen AI error:', error.message);
            return {
                action: 'HOLD',
                confidence: 0,
                reasoning: 'AI analysis failed'
            };
        }
    }
}

// Create AI analyzer instance
const aiAnalyzer = new QwenAIAnalyzer();

// ============================================================================
// 🤖 QWEN AI STRATEGIES
// ============================================================================

const QwenAIStrategies = {
    /**
     * General AI Strategy - Works on any market
     * Uses Qwen to analyze and decide
     */
    qwenGeneral: PolymarketStrategySDK.create({
        name: 'Qwen AI General',
        maxPositionSize: 150,
        minConfidence: 0.7,
        marketLimit: 10,
        evaluate: async (market, data) => {
            console.log(`\n  🤖 Asking Qwen AI about: ${market.question}`);

            const aiDecision = await aiAnalyzer.analyzeMarket(market, data);

            if (aiDecision.action === 'HOLD') {
                return { action: 'HOLD' };
            }

            return {
                action: aiDecision.action,
                size: Math.min(aiDecision.size, 150),
                confidence: aiDecision.confidence,
                price: aiDecision.action === 'BUY' ? data.bestAsk : data.bestBid,
                reasoning: aiDecision.reasoning
            };
        }
    }),

    /**
     * AI BTC Strategy - Specialized for Bitcoin markets
     * Combines real BTC data with Qwen analysis
     */
    qwenBTC: PolymarketStrategySDK.create({
        name: 'Qwen AI BTC',
        filters: {
            keywords: ['BTC', 'Bitcoin', 'bitcoin'],
            excludeKeywords: ['Trump', 'Elon', 'reserve']
        },
        maxPositionSize: 150,
        minConfidence: 0.75,
        evaluate: async (market, data) => {
            console.log(`\n  🤖 Qwen analyzing BTC market: ${market.question}`);

            // Get real BTC price
            let btcPrice = 'unknown';
            try {
                const btcResponse = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
                btcPrice = `$${btcResponse.data.bitcoin.usd.toLocaleString()}`;
            } catch (e) {
                console.log('  ⚠️ Could not fetch BTC price');
            }

            // Enhanced prompt with BTC context
            const btcPrompt = `Current BTC Price: ${btcPrice}

Market: ${market.question}
Polymarket Price: ${data.midPrice}
Liquidity: ${data.liquidity}

As a BTC expert, analyze if this market is correctly priced given the current BTC context.

Respond in JSON:
{
  "probability": <number>,
  "action": "BUY|SELL|HOLD",
  "confidence": <number>,
  "size": <number>,
  "reasoning": "<string>"
}`;

            try {
                const response = await axios.post(
                    aiAnalyzer.qwenApiUrl,
                    {
                        model: 'qwen-plus',
                        input: {
                            messages: [
                                {
                                    role: 'system',
                                    content: 'You are a Bitcoin trading expert. Be very conservative with BTC predictions.'
                                },
                                {
                                    role: 'user',
                                    content: btcPrompt
                                }
                            ]
                        },
                        parameters: {
                            result_format: 'message',
                            temperature: 0.3
                        }
                    },
                    {
                        headers: {
                            'Authorization': `Bearer ${aiAnalyzer.qwenApiKey}`,
                            'Content-Type': 'application/json'
                        }
                    }
                );

                const aiResponse = response.data.output.choices[0].message.content;
                const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);

                if (jsonMatch) {
                    const decision = JSON.parse(jsonMatch[0]);
                    console.log(`  🤖 AI BTC Decision: ${decision.action} (${(decision.confidence * 100).toFixed(1)}%)`);
                    console.log(`  💡 ${decision.reasoning}`);

                    if (decision.action === 'HOLD') {
                        return { action: 'HOLD' };
                    }

                    return {
                        action: decision.action,
                        size: Math.min(decision.size, 150),
                        confidence: decision.confidence,
                        price: decision.action === 'BUY' ? data.bestAsk : data.bestBid
                    };
                }
            } catch (error) {
                console.error('  ❌ AI error:', error.message);
            }

            return { action: 'HOLD' };
        }
    }),

    /**
     * AI Sports Strategy - For Champions League and sports betting
     */
    qwenSports: PolymarketStrategySDK.create({
        name: 'Qwen AI Sports',
        filters: {
            keywords: ['Champions League', 'UCL', 'football', 'soccer', 'match', 'game']
        },
        maxPositionSize: 120,
        minConfidence: 0.7,
        evaluate: async (market, data) => {
            console.log(`\n  ⚽ Qwen analyzing sports: ${market.question}`);

            const aiDecision = await aiAnalyzer.analyzeMarket(market, data);

            if (aiDecision.action === 'HOLD') {
                return { action: 'HOLD' };
            }

            return {
                action: aiDecision.action,
                size: Math.min(aiDecision.size, 120),
                confidence: aiDecision.confidence,
                price: aiDecision.action === 'BUY' ? data.bestAsk : data.bestBid
            };
        }
    })
};

// ============================================================================
// 🎯 COMBINED RUNNER - AI + Data-Driven Strategies
// ============================================================================

async function runAIStrategies() {
    const sdk = new PolymarketStrategySDK();
    await sdk.initialize();

    console.log('\n' + '='.repeat(80));
    console.log('🤖 QWEN AI-POWERED STRATEGIES');
    console.log('='.repeat(80));

    // Run AI strategies
    for (const [name, strategy] of Object.entries(QwenAIStrategies)) {
        console.log(`\n🤖 Running ${strategy.name}...\n`);
        await sdk.runStrategy(strategy);
        await new Promise(resolve => setTimeout(resolve, 3000));
    }

    sdk.generateReport();
    console.log('\n✅ AI strategies completed!');
}

// Main execution
async function main() {
    const mode = process.argv[2];

    if (mode === '--general') {
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();
        await sdk.runStrategy(QwenAIStrategies.qwenGeneral);
        sdk.generateReport();

    } else if (mode === '--btc') {
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();
        await sdk.runStrategy(QwenAIStrategies.qwenBTC);
        sdk.generateReport();

    } else if (mode === '--sports') {
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();
        await sdk.runStrategy(QwenAIStrategies.qwenSports);
        sdk.generateReport();

    } else {
        await runAIStrategies();
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { QwenAIStrategies, QwenAIAnalyzer };
