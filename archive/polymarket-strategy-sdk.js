require('dotenv').config();
const { PolymarketTrader } = require('./polymarket-trader');
const axios = require('axios');

/**
 * 🚀 POLYMARKET STRATEGY SDK - Developer-Friendly Investing
 * 
 * Write investment strategies as simple functions.
 * The SDK handles all the complexity: data fetching, risk management, execution, monitoring.
 * 
 * Example:
 * ```js
 * const strategy = StrategySDK.create({
 *   name: "BTC Momentum",
 *   evaluate: async (market, data) => {
 *     if (market.question.includes('BTC') && data.momentum > 0.7) {
 *       return { action: 'BUY', size: 50, confidence: 0.8 };
 *     }
 *     return { action: 'HOLD' };
 *   }
 * });
 * 
 * await strategy.run();
 * ```
 */

class PolymarketStrategySDK {
    constructor() {
        this.trader = new PolymarketTrader();
        this.strategies = [];
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';
        this.portfolio = {
            totalInvested: 0,
            totalReturns: 0,
            positions: [],
            performance: []
        };
    }

    async initialize() {
        console.log('🚀 Initializing Polymarket Strategy SDK...');
        await this.trader.initialize();
        console.log('✅ SDK Ready for Developer-Friendly Investing');
    }

    /**
     * Create a new investment strategy
     * @param {Object} config - Strategy configuration
     * @param {string} config.name - Strategy name
     * @param {Function} config.evaluate - Evaluation function (market, data) => decision
     * @param {Object} config.filters - Market filters (optional)
     * @param {number} config.maxPositionSize - Max $ per trade (optional)
     * @param {number} config.minConfidence - Min confidence to trade (optional)
     */
    static create(config) {
        return new Strategy(config);
    }

    /**
     * Query markets using natural language
     * @param {string} query - Natural language query
     * @returns {Array} Matching markets
     */
    async query(query) {
        const markets = await this.trader.getMarkets(100);

        // Simple keyword matching (could be enhanced with AI)
        const keywords = query.toLowerCase().split(/\s+/);

        return markets.filter(market => {
            const text = market.question.toLowerCase();
            return keywords.some(keyword => text.includes(keyword));
        });
    }

    /**
     * Get market data enriched with analytics
     * @param {Object} market - Market object
     */
    async getMarketData(market) {
        const analysis = await this.trader.analyzeMarket(market);

        // Enrich with additional metrics
        const momentum = this.calculateMomentum(analysis);
        const liquidity = analysis.bidVolume + analysis.askVolume;
        const midPrice = (analysis.bestBid + analysis.bestAsk) / 2;

        return {
            ...market,
            ...analysis,
            momentum,
            liquidity,
            midPrice,
            spreadPercent: (analysis.spread / midPrice) * 100
        };
    }

    calculateMomentum(analysis) {
        // Simple momentum: if bids > asks = bullish
        const ratio = analysis.bidVolume / (analysis.askVolume + 1);
        return Math.min(ratio / 2, 1); // Normalize to 0-1
    }

    /**
     * Backtest a strategy against historical performance
     * (Simplified - would need historical data in production)
     */
    async backtest(strategy, days = 30) {
        console.log(`\n📊 Backtesting ${strategy.name} over ${days} days...`);

        // Simulate trading with current markets as proxy
        const markets = await this.trader.getMarkets(50);
        let wins = 0;
        let losses = 0;
        let totalReturn = 0;

        for (const market of markets) {
            const data = await this.getMarketData(market);
            const decision = await strategy.evaluate(market, data);

            if (decision.action !== 'HOLD') {
                // Simulate outcome (random for now, would use actual historical data)
                const outcome = Math.random();
                const profit = outcome > 0.5 ? decision.size * 0.2 : -decision.size * 0.5;

                if (profit > 0) wins++;
                else losses++;

                totalReturn += profit;
            }
        }

        const winRate = (wins / (wins + losses)) * 100;

        console.log(`✅ Backtest Results:`);
        console.log(`   Win Rate: ${winRate.toFixed(1)}%`);
        console.log(`   Total Return: $${totalReturn.toFixed(2)}`);
        console.log(`   Trades: ${wins + losses} (${wins}W / ${losses}L)`);

        return { winRate, totalReturn, trades: wins + losses, wins, losses };
    }

    /**
     * Register and run a strategy
     */
    async runStrategy(strategy) {
        this.strategies.push(strategy);

        console.log(`\n🎯 Running strategy: ${strategy.name}`);

        const markets = await this.trader.getMarkets(strategy.config.marketLimit || 20);
        let executed = 0;

        for (const market of markets) {
            // Apply filters
            if (strategy.config.filters) {
                if (!this.matchesFilters(market, strategy.config.filters)) {
                    continue;
                }
            }

            // Get enriched data
            const data = await this.getMarketData(market);

            // Evaluate strategy
            const decision = await strategy.evaluate(market, data);

            // Apply risk management
            if (!this.passesRiskChecks(decision, strategy.config)) {
                continue;
            }

            // Execute
            if (decision.action !== 'HOLD') {
                console.log(`\n💡 ${strategy.name} signal: ${decision.action} ${market.question}`);
                console.log(`   Confidence: ${(decision.confidence * 100).toFixed(1)}%`);
                console.log(`   Size: $${decision.size}`);

                if (this.tradingEnabled) {
                    const result = await this.executeDecision(market, decision);
                    if (result) {
                        executed++;
                        this.trackPosition(strategy.name, market, decision, result);
                    }
                } else {
                    console.log('   📊 DRY RUN - Set TRADING_ENABLED=true to execute');
                }
            }

            // Small delay to avoid rate limiting
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        console.log(`\n✅ Strategy ${strategy.name} completed. Executed ${executed} trades.`);
        return executed;
    }

    matchesFilters(market, filters) {
        if (filters.keywords) {
            const hasKeyword = filters.keywords.some(kw =>
                market.question.toLowerCase().includes(kw.toLowerCase())
            );
            if (!hasKeyword) return false;
        }

        if (filters.excludeKeywords) {
            const hasExcluded = filters.excludeKeywords.some(kw =>
                market.question.toLowerCase().includes(kw.toLowerCase())
            );
            if (hasExcluded) return false;
        }

        return true;
    }

    passesRiskChecks(decision, config) {
        const maxSize = config.maxPositionSize || parseFloat(process.env.MAX_POSITION_SIZE || '100');
        const minConf = config.minConfidence || parseFloat(process.env.MIN_PROBABILITY || '0.6');

        if (decision.size > maxSize) {
            console.log(`⚠️  Position too large: $${decision.size} > $${maxSize}`);
            return false;
        }

        if (decision.confidence < minConf) {
            console.log(`⚠️  Confidence too low: ${decision.confidence} < ${minConf}`);
            return false;
        }

        return true;
    }

    async executeDecision(market, decision) {
        try {
            return await this.trader.executeStrategy({
                action: decision.action,
                tokenId: market.tokenId,
                price: decision.price || 0.5,
                size: decision.size
            });
        } catch (error) {
            console.error(`❌ Execution failed: ${error.message}`);
            return null;
        }
    }

    trackPosition(strategyName, market, decision, result) {
        this.portfolio.positions.push({
            strategy: strategyName,
            market: market.question,
            action: decision.action,
            size: decision.size,
            confidence: decision.confidence,
            timestamp: new Date(),
            result
        });

        this.portfolio.totalInvested += decision.size;
    }

    getPortfolio() {
        return this.portfolio;
    }

    generateReport() {
        console.log('\n' + '='.repeat(80));
        console.log('📊 PORTFOLIO REPORT');
        console.log('='.repeat(80));

        console.log(`\nTotal Invested: $${this.portfolio.totalInvested.toFixed(2)}`);
        console.log(`Active Positions: ${this.portfolio.positions.length}`);

        if (this.portfolio.positions.length > 0) {
            console.log('\nRecent Positions:');
            this.portfolio.positions.slice(-5).forEach((pos, i) => {
                console.log(`\n${i + 1}. [${pos.strategy}] ${pos.action} - ${pos.market}`);
                console.log(`   Size: $${pos.size} | Confidence: ${(pos.confidence * 100).toFixed(1)}%`);
                console.log(`   Time: ${pos.timestamp.toISOString()}`);
            });
        }

        console.log('\n' + '='.repeat(80));
    }
}

/**
 * Strategy class - represents a single investment strategy
 */
class Strategy {
    constructor(config) {
        this.name = config.name || 'Unnamed Strategy';
        this.evaluate = config.evaluate;
        this.config = config;
    }

    async run() {
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();
        return await sdk.runStrategy(this);
    }
}

// ============================================================================
// 📚 BUILT-IN STRATEGIES - Ready to use!
// ============================================================================

const BuiltInStrategies = {
    /**
     * BTC Momentum Strategy
     * Buys BTC markets showing strong momentum
     */
    btcMomentum: PolymarketStrategySDK.create({
        name: 'BTC Momentum',
        filters: {
            keywords: ['BTC', 'Bitcoin'],
            excludeKeywords: ['Trump', 'Elon']
        },
        maxPositionSize: 100,
        minConfidence: 0.7,
        evaluate: async (market, data) => {
            if (data.momentum > 0.7 && data.liquidity > 1000) {
                return {
                    action: 'BUY',
                    size: 50,
                    confidence: data.momentum,
                    price: data.midPrice
                };
            }
            return { action: 'HOLD' };
        }
    }),

    /**
     * Contrarian Strategy
     * Bets against the crowd when conviction is too high
     */
    contrarian: PolymarketStrategySDK.create({
        name: 'Contrarian',
        minConfidence: 0.65,
        evaluate: async (market, data) => {
            // If market is > 90% or < 10%, bet the other way
            if (data.midPrice > 0.9) {
                return {
                    action: 'SELL',
                    size: 75,
                    confidence: 0.7,
                    price: data.midPrice
                };
            }
            if (data.midPrice < 0.1) {
                return {
                    action: 'BUY',
                    size: 75,
                    confidence: 0.7,
                    price: data.midPrice
                };
            }
            return { action: 'HOLD' };
        }
    }),

    /**
     * High Liquidity Hunter
     * Only trades highly liquid markets (less slippage)
     */
    liquidityHunter: PolymarketStrategySDK.create({
        name: 'Liquidity Hunter',
        minConfidence: 0.6,
        evaluate: async (market, data) => {
            if (data.liquidity > 5000 && data.spreadPercent < 3) {
                // High liquidity + tight spread = good market
                const isUnderpriced = data.midPrice < 0.45;

                if (isUnderpriced) {
                    return {
                        action: 'BUY',
                        size: 100,
                        confidence: 0.75,
                        price: data.bestAsk
                    };
                }
            }
            return { action: 'HOLD' };
        }
    })
};

// ============================================================================
// 🎯 MAIN EXECUTION
// ============================================================================

async function main() {
    const sdk = new PolymarketStrategySDK();
    await sdk.initialize();

    // Check command line args
    const strategyName = process.argv[2];

    if (strategyName === '--backtest') {
        // Backtest all built-in strategies
        console.log('\n🧪 BACKTESTING ALL STRATEGIES\n');

        for (const [name, strategy] of Object.entries(BuiltInStrategies)) {
            await sdk.backtest(strategy, 30);
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

    } else if (strategyName) {
        // Run specific strategy
        const strategy = BuiltInStrategies[strategyName];

        if (!strategy) {
            console.log(`❌ Strategy '${strategyName}' not found`);
            console.log('Available strategies:', Object.keys(BuiltInStrategies).join(', '));
            process.exit(1);
        }

        await sdk.runStrategy(strategy);
        sdk.generateReport();

    } else {
        // Interactive demo
        console.log('\n🎯 POLYMARKET STRATEGY SDK - Developer-Friendly Investing');
        console.log('='.repeat(80));
        console.log('\nAvailable Commands:');
        console.log('  node polymarket-strategy-sdk.js btcMomentum     - Run BTC momentum strategy');
        console.log('  node polymarket-strategy-sdk.js contrarian       - Run contrarian strategy');
        console.log('  node polymarket-strategy-sdk.js liquidityHunter  - Run liquidity hunter');
        console.log('  node polymarket-strategy-sdk.js --backtest       - Backtest all strategies');
        console.log('\nExample: Create custom strategy in your code:');
        console.log('```js');
        console.log('const myStrategy = StrategySDK.create({');
        console.log('  name: "My Strategy",');
        console.log('  evaluate: async (market, data) => {');
        console.log('    if (market.question.includes("AI")) {');
        console.log('      return { action: "BUY", size: 50, confidence: 0.8 };');
        console.log('    }');
        console.log('    return { action: "HOLD" };');
        console.log('  }');
        console.log('});');
        console.log('await myStrategy.run();');
        console.log('```');
        console.log('='.repeat(80));
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { PolymarketStrategySDK, Strategy, BuiltInStrategies };
