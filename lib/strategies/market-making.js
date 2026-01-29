/**
 * ═══════════════════════════════════════════════════════════════════
 * MARKET MAKING STRATEGY - Moon Dev Method
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Provide two-sided liquidity to earn:
 * 1. Spread profits (buy low, sell high)
 * 2. Polymarket CLOB rewards (passive USDC income)
 * 
 * This is LOWER RISK than directional betting because:
 * - You're not predicting outcomes
 * - You profit from market activity, not accuracy
 * - You earn rewards just for having orders on the book
 * 
 * Reference: Moon Dev's Polymarket strategy
 */

const { PolymarketUtils } = require('../utils/polymarket-utils');

class MarketMakingStrategy {
    constructor(trader, options = {}) {
        this.trader = trader;
        this.utils = new PolymarketUtils(trader);

        // Configuration
        this.config = {
            targetSpread: options.targetSpread || 0.05,      // 5% target profit
            minSpread: options.minSpread || 0.02,            // 2% minimum to trade
            maxSpread: options.maxSpread || 0.30,            // 30% max (avoid illiquid)
            positionSize: options.positionSize || 5,         // $5 default position
            maxExposure: options.maxExposure || 20,          // $20 max total
            refreshInterval: options.refreshInterval || 60,  // 60s between updates
            twoSided: options.twoSided !== false,           // Provide both YES/NO
        };

        this.activeMarkets = new Map(); // Markets we're making
        this.lastRefresh = 0;
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * MAIN STRATEGY LOOP
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Run market-making strategy continuously
     */
    async run() {
        console.log('═══════════════════════════════════════════════════');
        console.log('🏪 MARKET MAKING STRATEGY - Starting');
        console.log('═══════════════════════════════════════════════════');
        console.log('Strategy: Provide two-sided liquidity');
        console.log(`Target spread: ${(this.config.targetSpread * 100).toFixed(0)}%`);
        console.log(`Position size: $${this.config.positionSize}`);
        console.log(`Max exposure: $${this.config.maxExposure}`);
        console.log('═══════════════════════════════════════════════════\n');

        while (true) {
            try {
                await this.executeCycle();

                // Wait before next cycle
                console.log(`\n⏳ Waiting ${this.config.refreshInterval}s until next cycle...\n`);
                await new Promise(resolve => setTimeout(resolve, this.config.refreshInterval * 1000));

            } catch (error) {
                console.error('❌ Strategy error:', error.message);
                await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10s on error
            }
        }
    }

    /**
     * Single execution cycle
     */
    async executeCycle() {
        console.log('🔄 ═══════════════ NEW CYCLE ═══════════════');
        console.log(`   Time: ${new Date().toLocaleTimeString()}`);

        // Step 1: Get portfolio status
        const portfolio = await this.utils.getPortfolioSummary();
        console.log(`\n💰 Portfolio: $${portfolio.totalValue.toFixed(2)} total`);
        console.log(`   Free: $${portfolio.freeCapital.toFixed(2)} | Positions: $${portfolio.positionValue.toFixed(2)} | Orders: $${portfolio.lockedInOrders.toFixed(2)}`);

        // Step 2: Check if we have capacity for new positions
        if (portfolio.totalValue - portfolio.freeCapital >= this.config.maxExposure) {
            console.log(`\n⚠️  At max exposure ($${this.config.maxExposure}) - monitoring only`);
            return;
        }

        // Step 3: Scan for spread opportunities
        console.log('\n🔍 Scanning for spread opportunities...');
        const opportunities = await this.utils.scanForSpreads({
            minSpread: this.config.minSpread,
            maxSpread: this.config.maxSpread,
            limit: 5 // Top 5 markets
        });

        if (opportunities.length === 0) {
            console.log('   No good opportunities found');
            return;
        }

        // Step 4: Display opportunities
        console.log(`\n✅ Found ${opportunities.length} opportunities:`);
        for (let i = 0; i < opportunities.length; i++) {
            const opp = opportunities[i];
            console.log(`\n${i + 1}. ${opp.market}`);
            console.log(`   YES: Bid $${opp.yesBestBid.toFixed(3)} / Ask $${opp.yesBestAsk.toFixed(3)} (${(opp.yesSpread * 100).toFixed(1)}% spread)`);
            console.log(`   NO:  Bid $${opp.noBestBid.toFixed(3)} / Ask $${opp.noBestAsk.toFixed(3)} (${(opp.noSpread * 100).toFixed(1)}% spread)`);
            console.log(`   Avg spread: ${(opp.avgSpread * 100).toFixed(1)}%`);
        }

        // Step 5: Execute on best opportunity
        const best = opportunities[0];
        console.log(`\n🎯 Trading on: ${best.market}`);

        await this.placeMarketMakingOrders(best);
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * ORDER PLACEMENT LOGIC
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Place market-making orders (two-sided liquidity)
     */
    async placeMarketMakingOrders(opportunity) {
        try {
            // Cancel existing orders first (Moon Dev's rule!)
            console.log('\n🗑️  Canceling existing orders...');
            await this.utils.cancelAllOpenOrders();

            // Calculate our bid/ask prices for market making
            const yesTargetBid = this.calculateBidPrice(opportunity.yesBestBid, opportunity.yesBestAsk);
            const yesTargetAsk = this.calculateAskPrice(opportunity.yesBestBid, opportunity.yesBestAsk);

            const noTargetBid = this.calculateBidPrice(opportunity.noBestBid, opportunity.noBestAsk);
            const noTargetAsk = this.calculateAskPrice(opportunity.noBestBid, opportunity.noBestAsk);

            console.log('\n📊 Calculated market-making prices:');
            console.log(`   YES: We bid $${yesTargetBid.toFixed(3)} | We ask $${yesTargetAsk.toFixed(3)}`);
            console.log(`   NO:  We bid $${noTargetBid.toFixed(3)} | We ask $${noTargetAsk.toFixed(3)}`);

            // Place orders
            const ordersPlaced = [];

            // YES market - we want to BUY low and SELL high
            console.log('\n📈 Placing YES orders...');

            // Buy order (we're bidding)
            const yesBuySize = Math.floor(this.config.positionSize / yesTargetBid);
            const yesBuyResult = await this.utils.safelyPlaceOrder({
                tokenId: opportunity.yesTokenId,
                side: 'BUY',
                price: yesTargetBid,
                size: yesBuySize,
                cancelFirst: false // Already canceled above
            });

            if (yesBuyResult.success) {
                console.log(`   ✅ YES BUY:  ${yesBuySize} shares @ $${yesTargetBid.toFixed(3)}`);
                ordersPlaced.push('YES_BUY');
            }

            if (this.config.twoSided) {
                // Sell order (we're asking)
                const yesSellSize = Math.floor(this.config.positionSize / yesTargetAsk);
                const yesSellResult = await this.utils.safelyPlaceOrder({
                    tokenId: opportunity.yesTokenId,
                    side: 'SELL',
                    price: yesTargetAsk,
                    size: yesSellSize,
                    cancelFirst: false
                });

                if (yesSellResult.success) {
                    console.log(`   ✅ YES SELL: ${yesSellSize} shares @ $${yesTargetAsk.toFixed(3)}`);
                    ordersPlaced.push('YES_SELL');
                }

                // NO market orders
                console.log('\n📉 Placing NO orders...');

                const noBuySize = Math.floor(this.config.positionSize / noTargetBid);
                const noBuyResult = await this.utils.safelyPlaceOrder({
                    tokenId: opportunity.noTokenId,
                    side: 'BUY',
                    price: noTargetBid,
                    size: noBuySize,
                    cancelFirst: false
                });

                if (noBuyResult.success) {
                    console.log(`   ✅ NO BUY:   ${noBuySize} shares @ $${noTargetBid.toFixed(3)}`);
                    ordersPlaced.push('NO_BUY');
                }

                const noSellSize = Math.floor(this.config.positionSize / noTargetAsk);
                const noSellResult = await this.utils.safelyPlaceOrder({
                    tokenId: opportunity.noTokenId,
                    side: 'SELL',
                    price: noTargetAsk,
                    size: noSellSize,
                    cancelFirst: false
                });

                if (noSellResult.success) {
                    console.log(`   ✅ NO SELL:  ${noSellSize} shares @ $${noTargetAsk.toFixed(3)}`);
                    ordersPlaced.push('NO_SELL');
                }
            }

            console.log(`\n✅ Market making complete: ${ordersPlaced.length} orders placed`);

            // Track this market
            this.activeMarkets.set(opportunity.condition_id, {
                market: opportunity.market,
                timestamp: Date.now(),
                ordersPlaced
            });

            return { success: true, ordersPlaced };

        } catch (error) {
            console.error('❌ Error placing market-making orders:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Calculate our bid price (we want to buy slightly above current bid)
     */
    calculateBidPrice(currentBid, currentAsk) {
        // Position ourselves slightly ahead of current best bid
        // Goal: Get filled while still earning spread
        const midpoint = (currentBid + currentAsk) / 2;
        const ourBid = midpoint - (this.config.targetSpread / 2);

        // Ensure valid price
        return Math.max(0.01, Math.min(0.99, ourBid));
    }

    /**
     * Calculate our ask price (we want to sell slightly below current ask)
     */
    calculateAskPrice(currentBid, currentAsk) {
        const midpoint = (currentBid + currentAsk) / 2;
        const ourAsk = midpoint + (this.config.targetSpread / 2);

        return Math.max(0.01, Math.min(0.99, ourAsk));
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * MONITORING & MANAGEMENT
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Get strategy performance stats
     */
    async getPerformanceStats() {
        const portfolio = await this.utils.getPortfolioSummary();

        return {
            totalValue: portfolio.totalValue,
            numActiveMarkets: this.activeMarkets.size,
            freeCapital: portfolio.freeCapital,
            utilizationRate: (portfolio.totalValue - portfolio.freeCapital) / this.config.maxExposure,
        };
    }
}

module.exports = { MarketMakingStrategy };
