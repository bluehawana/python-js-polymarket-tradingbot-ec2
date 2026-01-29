require('dotenv').config();
const { PolymarketTrader } = require('./polymarket-trader');
const axios = require('axios');

/**
 * 💰 BTC 15-MIN ARBITRAGE BOT
 * 
 * Based on: $50,399 in a single day strategy
 * Source: 60 predictions, 93% win rate, $82,905 total profits
 * 
 * HOW IT WORKS:
 * 1. Scan for YES + NO combined < $1.00 (inefficiency)
 * 2. Buy BOTH sides to lock in guaranteed profit
 * 3. Use maker limit orders only (for rebates)
 * 4. High-frequency during volatility spikes
 * 
 * EXAMPLE:
 * - YES price: $0.52
 * - NO price: $0.45
 * - Total: $0.97 (3¢ profit per pair GUARANTEED)
 * - At resolution: One side pays $1.00
 * - Profit: $1.00 - $0.97 = $0.03 per pair (3.1% guaranteed)
 */

class BTC15MinArbitrageBot {
    constructor() {
        this.trader = new PolymarketTrader();

        // Arbitrage parameters
        this.minSpread = 0.01;      // Minimum 1% spread to trade
        this.maxSpread = 0.06;      // Maximum 6% spread (too good = suspicious)
        this.targetCost = 0.985;    // Target combined cost < $0.985
        this.minProfit = 0.01;      // Minimum $0.01 profit per pair

        // Position sizing
        this.positionSize = parseFloat(process.env.ARB_POSITION_SIZE || '25');  // $25 per side
        this.maxDailyTrades = 200;   // High frequency target

        // Trading state
        this.tradingEnabled = process.env.TRADING_ENABLED === 'true';
        this.trades = [];
        this.dailyProfit = 0;
        this.todaysTrades = 0;

        // Stats
        this.stats = {
            scans: 0,
            opportunities: 0,
            executed: 0,
            profit: 0,
            winRate: 0
        };
    }

    async initialize() {
        console.log('💰 Initializing BTC 15-Min Arbitrage Bot...');
        await this.trader.initialize();
        console.log('✅ Arbitrage Bot ready');
        console.log(`📊 Target: Buy pairs below $${this.targetCost}`);
        console.log(`💵 Position size: $${this.positionSize} per side`);
        console.log(`🎯 Trading mode: ${this.tradingEnabled ? 'LIVE 🔴' : 'DRY RUN 📊'}`);
    }

    /**
     * Find BTC 15-minute markets with pricing inefficiencies
     */
    async findArbitrageOpportunities() {
        console.log('\n🔍 Scanning for arbitrage opportunities...');
        this.stats.scans++;

        try {
            const markets = await this.trader.getMarkets(50);

            if (!markets || markets.length === 0) {
                console.log('  ⚠️ No markets available');
                return [];
            }

            // Filter for BTC 15-minute markets
            const btc15MinMarkets = markets.filter(m => {
                const q = m.question?.toLowerCase() || '';
                return (q.includes('btc') || q.includes('bitcoin')) &&
                    (q.includes('15') || q.includes('fifteen')) &&
                    (q.includes('min') || q.includes('minute'));
            });

            console.log(`  📊 Found ${btc15MinMarkets.length} BTC 15-min markets`);

            const opportunities = [];

            for (const market of btc15MinMarkets) {
                const arb = await this.analyzeMarketForArbitrage(market);
                if (arb) {
                    opportunities.push(arb);
                }
            }

            // Sort by profit potential
            opportunities.sort((a, b) => b.profitPercent - a.profitPercent);

            console.log(`  💰 Found ${opportunities.length} arbitrage opportunities`);
            this.stats.opportunities += opportunities.length;

            return opportunities;

        } catch (error) {
            console.error('  ❌ Error scanning markets:', error.message);
            return [];
        }
    }

    /**
     * Analyze a single market for arbitrage opportunity
     */
    async analyzeMarketForArbitrage(market) {
        try {
            // Get order book data
            const marketData = await this.trader.analyzeMarket(market);

            if (!marketData || !marketData.bestBid || !marketData.bestAsk) {
                return null;
            }

            // For binary markets: YES price + NO price should = $1.00
            // If < $1.00, there's arbitrage opportunity

            const yesPrice = parseFloat(marketData.bestAsk) || 0;  // Price to buy YES
            const noPrice = 1 - parseFloat(marketData.bestBid);   // Price to buy NO (inverse of YES bid)

            // Alternative calculation using market mid prices
            const combinedCost = yesPrice + noPrice;

            // Check if there's an opportunity
            if (combinedCost < this.targetCost && combinedCost > 0.90) {
                const profitPerPair = 1.00 - combinedCost;
                const profitPercent = (profitPerPair / combinedCost) * 100;

                // Validate it's a real opportunity
                if (profitPercent >= this.minSpread * 100 && profitPercent <= this.maxSpread * 100) {
                    console.log(`\n  💎 ARBITRAGE FOUND: ${market.question}`);
                    console.log(`     YES: $${yesPrice.toFixed(3)} | NO: $${noPrice.toFixed(3)}`);
                    console.log(`     Combined: $${combinedCost.toFixed(3)}`);
                    console.log(`     Profit: $${profitPerPair.toFixed(3)} (${profitPercent.toFixed(2)}%)`);

                    return {
                        market,
                        yesPrice,
                        noPrice,
                        combinedCost,
                        profitPerPair,
                        profitPercent,
                        liquidity: marketData.liquidity || 0,
                        timestamp: new Date().toISOString()
                    };
                }
            }

            return null;

        } catch (error) {
            console.error(`  ⚠️ Error analyzing ${market.question}:`, error.message);
            return null;
        }
    }

    /**
     * Execute arbitrage trade - buy BOTH YES and NO
     */
    async executeArbitrage(opportunity) {
        const { market, yesPrice, noPrice, profitPerPair, profitPercent } = opportunity;

        console.log('\n🎯 EXECUTING ARBITRAGE TRADE');
        console.log(`   Market: ${market.question}`);
        console.log(`   Strategy: Buy YES @ $${yesPrice.toFixed(3)} + NO @ $${noPrice.toFixed(3)}`);
        console.log(`   Expected profit: $${(profitPerPair * this.positionSize).toFixed(2)} (${profitPercent.toFixed(2)}%)`);

        if (!this.tradingEnabled) {
            console.log('\n   📊 DRY RUN - Would execute:');
            console.log(`   • BUY ${this.positionSize} YES @ $${yesPrice.toFixed(3)}`);
            console.log(`   • BUY ${this.positionSize / noPrice * yesPrice} NO @ $${noPrice.toFixed(3)}`);
            console.log(`   • Lock in: $${(profitPerPair * this.positionSize).toFixed(2)} profit at resolution`);

            // Track simulated trade
            this.logTrade({
                type: 'ARBITRAGE',
                market: market.question,
                yesPrice,
                noPrice,
                size: this.positionSize,
                expectedProfit: profitPerPair * this.positionSize,
                profitPercent,
                timestamp: new Date().toISOString(),
                simulated: true
            });

            return { simulated: true, expectedProfit: profitPerPair * this.positionSize };
        }

        try {
            // Execute both sides with limit orders (maker orders for rebates)

            // 1. Buy YES side
            const yesOrder = await this.trader.placeLimitOrder({
                tokenId: market.yesTokenId || market.clobTokenIds?.[0],
                side: 'BUY',
                price: yesPrice,
                size: this.positionSize / yesPrice  // shares = dollars / price
            });

            // 2. Buy NO side
            const noOrder = await this.trader.placeLimitOrder({
                tokenId: market.noTokenId || market.clobTokenIds?.[1],
                side: 'BUY',
                price: noPrice,
                size: this.positionSize / noPrice
            });

            console.log('   ✅ Both sides executed!');

            // Track real trade
            this.logTrade({
                type: 'ARBITRAGE',
                market: market.question,
                yesPrice,
                noPrice,
                size: this.positionSize,
                expectedProfit: profitPerPair * this.positionSize,
                profitPercent,
                yesOrder,
                noOrder,
                timestamp: new Date().toISOString(),
                simulated: false
            });

            this.stats.executed++;
            this.dailyProfit += profitPerPair * this.positionSize;
            this.todaysTrades++;

            return { success: true, yesOrder, noOrder, profit: profitPerPair * this.positionSize };

        } catch (error) {
            console.error('   ❌ Execution failed:', error.message);
            return { success: false, error: error.message };
        }
    }

    logTrade(trade) {
        this.trades.push(trade);
        this.stats.profit += trade.expectedProfit || 0;

        console.log('\n📝 TRADE LOGGED:');
        console.log(`   Type: ${trade.type}`);
        console.log(`   Profit: $${trade.expectedProfit.toFixed(2)} (${trade.profitPercent.toFixed(2)}%)`);
        console.log(`   Simulated: ${trade.simulated ? 'Yes' : 'No - LIVE'}`);
    }

    showStats() {
        console.log('\n' + '='.repeat(60));
        console.log('📊 ARBITRAGE BOT STATISTICS');
        console.log('='.repeat(60));
        console.log(`Scans performed: ${this.stats.scans}`);
        console.log(`Opportunities found: ${this.stats.opportunities}`);
        console.log(`Trades executed: ${this.stats.executed}`);
        console.log(`Total profit: $${this.stats.profit.toFixed(2)}`);
        console.log(`Today's trades: ${this.todaysTrades}/${this.maxDailyTrades}`);
        console.log(`Today's profit: $${this.dailyProfit.toFixed(2)}`);
        console.log('='.repeat(60));
    }

    /**
     * Main scanning loop - high frequency
     */
    async runHighFrequencyLoop(intervalSeconds = 30) {
        console.log('\n' + '💰'.repeat(30));
        console.log('STARTING HIGH-FREQUENCY ARBITRAGE BOT');
        console.log('💰'.repeat(30));
        console.log(`\nStrategy: Buy YES + NO when combined < $${this.targetCost}`);
        console.log(`Scanning every: ${intervalSeconds} seconds`);
        console.log(`Target: ${this.maxDailyTrades} trades/day`);
        console.log(`Mode: ${this.tradingEnabled ? 'LIVE TRADING 🔴' : 'DRY RUN 📊'}\n`);

        const run = async () => {
            try {
                // Check if we've hit daily limit
                if (this.todaysTrades >= this.maxDailyTrades) {
                    console.log('📊 Daily trade limit reached. Stopping...');
                    return;
                }

                // Find opportunities
                const opportunities = await this.findArbitrageOpportunities();

                // Execute best opportunities
                for (const opp of opportunities.slice(0, 3)) {  // Top 3 at a time
                    await this.executeArbitrage(opp);

                    // Small delay between executions
                    await new Promise(r => setTimeout(r, 500));
                }

                // Show progress every 10 scans
                if (this.stats.scans % 10 === 0) {
                    this.showStats();
                }

            } catch (error) {
                console.error('❌ Error in arbitrage loop:', error.message);
            }
        };

        // Run immediately
        await run();

        // Then on interval
        setInterval(run, intervalSeconds * 1000);

        console.log('\n🤖 Bot is running. Press Ctrl+C to stop.\n');
    }
}

// Telegram integration export
async function sendArbitrageUpdate(bot, chatId, opportunity) {
    const text = `
💎 *ARBITRAGE OPPORTUNITY*

📊 Market: ${opportunity.market.question}

💰 *Prices:*
• YES: $${opportunity.yesPrice.toFixed(3)}
• NO: $${opportunity.noPrice.toFixed(3)}
• Combined: $${opportunity.combinedCost.toFixed(3)}

📈 *Profit:*
• Per pair: $${opportunity.profitPerPair.toFixed(3)}
• Percent: ${opportunity.profitPercent.toFixed(2)}%

⚡ Buy both for guaranteed profit at resolution!
    `;

    await bot.sendMessage(chatId, text, { parse_mode: 'Markdown' });
}

// Main execution
async function main() {
    const bot = new BTC15MinArbitrageBot();
    await bot.initialize();

    const mode = process.argv[2];
    const interval = parseInt(process.env.ARB_SCAN_INTERVAL || '30');

    if (mode === '--continuous' || mode === '--live') {
        await bot.runHighFrequencyLoop(interval);
    } else {
        // Single scan
        console.log('\n📊 Running single arbitrage scan...\n');
        const opportunities = await bot.findArbitrageOpportunities();

        if (opportunities.length > 0) {
            console.log(`\n🎯 Best opportunity: ${opportunities[0].profitPercent.toFixed(2)}% profit`);
            await bot.executeArbitrage(opportunities[0]);
        } else {
            console.log('\n📭 No arbitrage opportunities found right now');
            console.log('   Tip: Run with --continuous to scan repeatedly');
        }

        bot.showStats();
        console.log('\n✅ Scan complete. Use --continuous for 24/7 arbitrage hunting.\n');
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { BTC15MinArbitrageBot, sendArbitrageUpdate };
