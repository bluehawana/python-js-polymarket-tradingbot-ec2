require('dotenv').config();
const { PolymarketTrader } = require('./polymarket-trader');
const axios = require('axios');

/**
 * Polymarket Arbitrage Bot
 * Finds and exploits pricing inefficiencies across markets
 * Based on the Dexter's Lab article: "tens of millions in arbitrage profits"
 */

class PolymarketArbitrageBot {
    constructor() {
        this.trader = new PolymarketTrader();
        this.minArbSpread = 0.02; // Minimum 2% spread to be profitable
        this.maxPositionSize = parseFloat(process.env.MAX_POSITION_SIZE || '100');
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';
        this.opportunities = [];
    }

    async initialize() {
        console.log('🤖 Initializing Polymarket Arbitrage Bot...');
        await this.trader.initialize();
        console.log('✅ Arbitrage Bot ready');
    }

    /**
     * Find arbitrage opportunities between related markets
     * Example: "BTC > 100k by Feb" vs "BTC < 90k by Feb" should sum to ~1.0
     */
    async findArbitrageOpportunities() {
        try {
            // Get all active markets
            const markets = await this.trader.getMarkets(100);

            const opportunities = [];

            // Strategy 1: Find mispriced YES/NO pairs in same market
            for (const market of markets) {
                const analysis = await this.analyzeMarketMispricing(market);
                if (analysis.opportunity) {
                    opportunities.push(analysis);
                }
            }

            // Strategy 2: Find cross-market arbitrage (correlated events)
            const crossMarket = await this.findCrossMarketArbitrage(markets);
            opportunities.push(...crossMarket);

            this.opportunities = opportunities.sort((a, b) => b.expectedProfit - a.expectedProfit);

            return this.opportunities;

        } catch (error) {
            console.error('Error finding arbitrage opportunities:', error);
            return [];
        }
    }

    async analyzeMarketMispricing(market) {
        try {
            // Get order book for YES token
            const orderBook = await this.trader.getOrderBook(market.tokenId);

            const bestBid = parseFloat(orderBook.bids[0]?.price || 0);
            const bestAsk = parseFloat(orderBook.asks[0]?.price || 0);

            // Calculate implied NO probability
            const impliedYes = (bestBid + bestAsk) / 2;
            const impliedNo = 1 - impliedYes;

            // Market should be balanced, if not = arbitrage opportunity
            const imbalance = Math.abs(impliedYes - 0.5);
            const spread = bestAsk - bestBid;

            // Check if profitable after fees (Polymarket ~2% fee)
            const netSpread = spread - 0.02;

            const opportunity = netSpread > this.minArbSpread;

            if (opportunity) {
                const expectedProfit = netSpread * this.maxPositionSize;

                return {
                    opportunity: true,
                    market: market.question,
                    conditionId: market.conditionId,
                    tokenId: market.tokenId,
                    strategy: 'YES/NO_MISPRICING',
                    bestBid,
                    bestAsk,
                    spread,
                    netSpread,
                    expectedProfit,
                    action: impliedYes > 0.5 ? 'SELL_YES' : 'BUY_YES',
                    confidence: imbalance * 100
                };
            }

            return { opportunity: false };

        } catch (error) {
            console.error(`Error analyzing ${market.question}:`, error.message);
            return { opportunity: false };
        }
    }

    async findCrossMarketArbitrage(markets) {
        const opportunities = [];

        // Find related markets (e.g., "BTC > 100k" and "BTC > 95k")
        // If BTC > 100k probability is higher than BTC > 95k, that's wrong

        const btcMarkets = markets.filter(m =>
            m.question.toLowerCase().includes('btc') ||
            m.question.toLowerCase().includes('bitcoin')
        );

        // Group by similar events
        for (let i = 0; i < btcMarkets.length; i++) {
            for (let j = i + 1; j < btcMarkets.length; j++) {
                const similarity = this.calculateSimilarity(
                    btcMarkets[i].question,
                    btcMarkets[j].question
                );

                if (similarity > 0.7) {
                    // These markets are related, check for arbitrage
                    const arb = await this.checkRelatedMarkets(btcMarkets[i], btcMarkets[j]);
                    if (arb.opportunity) {
                        opportunities.push(arb);
                    }
                }
            }
        }

        return opportunities;
    }

    async checkRelatedMarkets(market1, market2) {
        try {
            const [book1, book2] = await Promise.all([
                this.trader.getOrderBook(market1.tokenId),
                this.trader.getOrderBook(market2.tokenId)
            ]);

            const prob1 = (parseFloat(book1.bids[0]?.price || 0) + parseFloat(book1.asks[0]?.price || 0)) / 2;
            const prob2 = (parseFloat(book2.bids[0]?.price || 0) + parseFloat(book2.asks[0]?.price || 0)) / 2;

            // If probabilities don't make logical sense, there's arbitrage
            const discrepancy = Math.abs(prob1 - prob2);

            if (discrepancy > 0.1) { // 10% discrepancy
                return {
                    opportunity: true,
                    strategy: 'CROSS_MARKET_ARB',
                    market1: market1.question,
                    market2: market2.question,
                    prob1,
                    prob2,
                    discrepancy,
                    expectedProfit: discrepancy * this.maxPositionSize * 0.5,
                    action: `BUY cheaper market, SELL expensive market`
                };
            }

            return { opportunity: false };

        } catch (error) {
            return { opportunity: false };
        }
    }

    calculateSimilarity(str1, str2) {
        // Simple similarity metric (could use Levenshtein distance)
        const words1 = str1.toLowerCase().split(/\s+/);
        const words2 = str2.toLowerCase().split(/\s+/);

        const common = words1.filter(word => words2.includes(word));
        return common.length / Math.max(words1.length, words2.length);
    }

    async executeArbitrage(opportunity) {
        if (!this.tradingEnabled) {
            console.log('📊 DRY RUN - Arbitrage opportunity found but trading disabled');
            return null;
        }

        console.log(`\n🎯 Executing arbitrage on: ${opportunity.market}`);
        console.log(`Expected profit: $${opportunity.expectedProfit.toFixed(2)}`);

        try {
            // Execute the arbitrage trade
            if (opportunity.strategy === 'YES/NO_MISPRICING') {
                if (opportunity.action === 'BUY_YES') {
                    return await this.trader.placeBuyOrder(
                        opportunity.tokenId,
                        opportunity.bestBid,
                        this.maxPositionSize
                    );
                } else {
                    return await this.trader.placeSellOrder(
                        opportunity.tokenId,
                        opportunity.bestAsk,
                        this.maxPositionSize
                    );
                }
            }

            return null;

        } catch (error) {
            console.error('❌ Failed to execute arbitrage:', error.message);
            return null;
        }
    }

    async runArbitrageLoop(intervalSeconds = 30) {
        console.log(`\n🤖 Starting arbitrage scanner (every ${intervalSeconds}s)...`);
        console.log(`Trading: ${this.tradingEnabled ? '🟢 LIVE' : '🟡 DRY RUN'}`);
        console.log(`Min spread: ${(this.minArbSpread * 100).toFixed(1)}%`);

        const scan = async () => {
            console.log(`\n${'='.repeat(70)}`);
            console.log(`🔍 Scanning for arbitrage at: ${new Date().toISOString()}`);
            console.log('='.repeat(70));

            const opportunities = await this.findArbitrageOpportunities();

            if (opportunities.length > 0) {
                console.log(`\n💰 Found ${opportunities.length} arbitrage opportunities:`);

                opportunities.slice(0, 5).forEach((opp, i) => {
                    console.log(`\n${i + 1}. ${opp.market || opp.market1}`);
                    console.log(`   Strategy: ${opp.strategy}`);
                    console.log(`   Expected Profit: $${opp.expectedProfit.toFixed(2)}`);
                    if (opp.spread) console.log(`   Spread: ${(opp.spread * 100).toFixed(2)}%`);
                    if (opp.action) console.log(`   Action: ${opp.action}`);
                });

                // Execute best opportunity if trading enabled
                if (this.tradingEnabled && opportunities[0].expectedProfit > 5) {
                    await this.executeArbitrage(opportunities[0]);
                }
            } else {
                console.log('📭 No profitable arbitrage opportunities found');
            }

            // Show balance
            const balance = await this.trader.getBalance();
            console.log(`\n💵 Current balance: ${JSON.stringify(balance)}`);
        };

        // Run immediately
        await scan();

        // Then run on interval
        setInterval(scan, intervalSeconds * 1000);
    }

    generateReport() {
        console.log('\n' + '='.repeat(70));
        console.log('📊 ARBITRAGE OPPORTUNITIES REPORT');
        console.log('='.repeat(70));

        if (this.opportunities.length === 0) {
            console.log('No opportunities found in last scan');
            return;
        }

        let totalExpectedProfit = 0;

        this.opportunities.forEach((opp, i) => {
            console.log(`\n${i + 1}. ${opp.market || `${opp.market1} vs ${opp.market2}`}`);
            console.log(`   Strategy: ${opp.strategy}`);
            console.log(`   Expected Profit: $${opp.expectedProfit.toFixed(2)}`);
            console.log(`   Action: ${opp.action}`);

            totalExpectedProfit += opp.expectedProfit;
        });

        console.log(`\n💰 Total expected profit if all executed: $${totalExpectedProfit.toFixed(2)}`);
        console.log('='.repeat(70));
    }
}

// Main execution
async function main() {
    const bot = new PolymarketArbitrageBot();

    try {
        await bot.initialize();

        const continuous = process.argv.includes('--continuous');

        if (continuous) {
            const interval = parseInt(process.env.ARB_SCAN_INTERVAL || '30');
            await bot.runArbitrageLoop(interval);
        } else {
            // One-time scan
            await bot.findArbitrageOpportunities();
            bot.generateReport();
        }

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { PolymarketArbitrageBot };
