/**
 * ═══════════════════════════════════════════════════════════════════
 * POLYMARKET UTILITIES - Production Grade
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Industry-standard utility functions for Polymarket trading:
 * - Position tracking & portfolio management
 * - Cancel-before-place order logic
 * - Spread analysis & market scanning
 * - Risk management & exposure calculation
 * 
 * Following Moon Dev's best practices:
 * https://www.youtube.com/moondev
 */

const { ethers } = require('ethers');

class PolymarketUtils {
    constructor(trader) {
        this.trader = trader;
        this.positions = new Map(); // tokenId -> position data
        this.openOrders = new Map(); // orderId -> order data
        this.lastUpdate = 0;
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * POSITION TRACKING
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Get current positions across all markets
     * Returns: { tokenId: { shares, avgPrice, currentValue, pnl } }
     */
    async getCurrentPositions(forceRefresh = false) {
        const now = Date.now();

        // Cache for 30 seconds
        if (!forceRefresh && now - this.lastUpdate < 30000) {
            return Object.fromEntries(this.positions);
        }

        try {
            console.log('📊 Fetching current positions...');

            // Get all markets we might have positions in
            const markets = await this.trader.getMarkets(50);
            const positions = {};

            for (const market of markets) {
                for (const token of [market.tokens[0], market.tokens[1]]) {
                    const tokenId = token.token_id;

                    // Query on-chain balance
                    const balance = await this.getTokenBalance(tokenId);

                    if (balance > 0) {
                        positions[tokenId] = {
                            tokenId,
                            marketTitle: market.question,
                            outcome: token.outcome,
                            shares: balance,
                            marketPrice: parseFloat(token.price),
                            currentValue: balance * parseFloat(token.price),
                            // PnL calculation would require tracking buy prices
                        };
                    }
                }
            }

            this.positions = new Map(Object.entries(positions));
            this.lastUpdate = now;

            console.log(`✅ Found ${Object.keys(positions).length} active positions`);
            return positions;

        } catch (error) {
            console.error('❌ Error fetching positions:', error.message);
            return {};
        }
    }

    /**
     * Get token balance from blockchain
     */
    async getTokenBalance(tokenId) {
        try {
            // CTF (Conditional Token Framework) contract address
            const ctfAddress = '0x4D97DCd97eC945f40cF65F87097ACe5EA0476045';

            const abi = ['function balanceOf(address,uint256) view returns (uint256)'];
            const provider = new ethers.providers.JsonRpcProvider('https://polygon-rpc.com');
            const ctf = new ethers.Contract(ctfAddress, abi, provider);

            const balance = await ctf.balanceOf(this.trader.wallet.address, tokenId);
            return parseFloat(ethers.utils.formatUnits(balance, 6)); // CTF uses 6 decimals

        } catch (error) {
            return 0;
        }
    }

    /**
     * Calculate total exposure across all positions
     */
    async getTotalExposure() {
        const positions = await this.getCurrentPositions();
        let totalExposure = 0;

        for (const position of Object.values(positions)) {
            totalExposure += position.currentValue;
        }

        return totalExposure;
    }

    /**
     * Check if we can open a new position based on risk limits
     */
    async canOpenPosition(size, maxExposure = 20) {
        const currentExposure = await this.getTotalExposure();

        if (currentExposure + size > maxExposure) {
            console.log(`⚠️ Risk limit: Current $${currentExposure.toFixed(2)} + new $${size} > max $${maxExposure}`);
            return false;
        }

        return true;
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * ORDER MANAGEMENT (Cancel-Before-Place)
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Cancel ALL open orders (Moon Dev's critical step)
     * Call this BEFORE placing new orders
     */
    async cancelAllOpenOrders() {
        try {
            console.log('🗑️  Canceling all open orders...');

            const orders = await this.trader.getOpenOrders();

            if (!orders || orders.length === 0) {
                console.log('   No open orders to cancel');
                return { canceled: 0 };
            }

            let canceled = 0;
            for (const order of orders) {
                try {
                    await this.trader.cancelOrder(order.id);
                    canceled++;
                    console.log(`   ✅ Canceled order ${order.id}`);
                } catch (err) {
                    console.log(`   ❌ Failed to cancel ${order.id}:`, err.message);
                }
            }

            console.log(`✅ Canceled ${canceled}/${orders.length} orders`);
            return { canceled, total: orders.length };

        } catch (error) {
            console.error('❌ Error canceling orders:', error.message);
            return { canceled: 0, error: error.message };
        }
    }

    /**
     * Cancel orders for a specific market/token
     */
    async cancelOrdersForToken(tokenId) {
        try {
            const orders = await this.trader.getOpenOrders();
            const tokenOrders = orders.filter(o => o.asset_id === tokenId);

            for (const order of tokenOrders) {
                await this.trader.cancelOrder(order.id);
            }

            return { canceled: tokenOrders.length };
        } catch (error) {
            console.error(`❌ Error canceling orders for ${tokenId}:`, error.message);
            return { canceled: 0 };
        }
    }

    /**
     * Safe order placement with cancel-before-place logic
     */
    async safelyPlaceOrder({ tokenId, side, price, size, cancelFirst = true }) {
        try {
            // Step 1: Cancel existing orders (Moon Dev's rule)
            if (cancelFirst) {
                await this.cancelOrdersForToken(tokenId);
                await new Promise(resolve => setTimeout(resolve, 500)); // Wait for cancellation
            }

            // Step 2: Check exposure limits
            const canTrade = await this.canOpenPosition(size);
            if (!canTrade) {
                return { success: false, reason: 'exposure_limit' };
            }

            // Step 3: Place the order
            const order = await this.trader.placeLimitOrder({
                tokenId,
                side,
                price,
                size
            });

            console.log(`✅ Order placed safely: ${side} ${size} @ $${price}`);
            return { success: true, order };

        } catch (error) {
            console.error('❌ Safe order placement failed:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * SPREAD ANALYSIS & MARKET SCANNING
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Scan markets for profitable spreads (Moon Dev's market-making strategy)
     * Returns markets sorted by spread profitability
     */
    async scanForSpreads(options = {}) {
        const {
            minSpread = 0.02,      // Minimum 2% spread
            maxSpread = 0.30,      // Maximum 30% spread (avoid illiquid markets)
            minVolume = 1000,      // Minimum $1000 24h volume
            limit = 20
        } = options;

        try {
            console.log('🔍 Scanning markets for spreads...');
            console.log(`   Min spread: ${(minSpread * 100).toFixed(0)}%`);
            console.log(`   Max spread: ${(maxSpread * 100).toFixed(0)}%`);
            console.log(`   Min volume: $${minVolume}`);

            const markets = await this.trader.getMarkets(100);
            const spreadOpportunities = [];

            for (const market of markets) {
                // Get orderbook for both YES and NO
                const yesToken = market.tokens.find(t => t.outcome === 'Yes');
                const noToken = market.tokens.find(t => t.outcome === 'No');

                if (!yesToken || !noToken) continue;

                try {
                    const yesBook = await this.trader.getOrderBook(yesToken.token_id);
                    const noBook = await this.trader.getOrderBook(noToken.token_id);

                    // Calculate best bid/ask
                    const yesBestBid = yesBook.bids[0]?.price || 0;
                    const yesBestAsk = yesBook.asks[0]?.price || 1;
                    const noBestBid = noBook.bids[0]?.price || 0;
                    const noBestAsk = noBook.asks[0]?.price || 1;

                    // Calculate spread
                    const yesSpread = yesBestAsk - yesBestBid;
                    const noSpread = noBestAsk - noBestBid;
                    const avgSpread = (yesSpread + noSpread) / 2;

                    // Calculate liquidity
                    const liquidity = (
                        (yesBook.bids[0]?.size || 0) +
                        (yesBook.asks[0]?.size || 0) +
                        (noBook.bids[0]?.size || 0) +
                        (noBook.asks[0]?.size || 0)
                    );

                    // Filter by criteria
                    if (avgSpread >= minSpread &&
                        avgSpread <= maxSpread &&
                        liquidity >= minVolume / 100) {

                        spreadOpportunities.push({
                            market: market.question,
                            condition_id: market.condition_id,
                            yesSpread: yesSpread,
                            noSpread: noSpread,
                            avgSpread: avgSpread,
                            yesBestBid,
                            yesBestAsk,
                            noBestBid,
                            noBestAsk,
                            liquidity,
                            yesTokenId: yesToken.token_id,
                            noTokenId: noToken.token_id,
                            rewards: market.rewards || 0, // CLOB rewards if available
                            volume24h: market.volume || 0
                        });
                    }

                } catch (err) {
                    // Skip markets with orderbook errors
                    continue;
                }
            }

            // Sort by spread (best opportunities first)
            spreadOpportunities.sort((a, b) => b.avgSpread - a.avgSpread);

            console.log(`✅ Found ${spreadOpportunities.length} spread opportunities`);
            return spreadOpportunities.slice(0, limit);

        } catch (error) {
            console.error('❌ Spread scanning error:', error.message);
            return [];
        }
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * PORTFOLIO & RISK ANALYTICS
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Get comprehensive portfolio summary
     */
    async getPortfolioSummary() {
        const positions = await this.getCurrentPositions();
        const openOrders = await this.trader.getOpenOrders();
        const usdcBalance = await this.trader.getUSDCBalance();

        let totalPositionValue = 0;
        let totalLockedInOrders = 0;

        for (const position of Object.values(positions)) {
            totalPositionValue += position.currentValue;
        }

        for (const order of openOrders || []) {
            totalLockedInOrders += order.size * order.price;
        }

        return {
            freeCapital: usdcBalance,
            positionValue: totalPositionValue,
            lockedInOrders: totalLockedInOrders,
            totalValue: usdcBalance + totalPositionValue + totalLockedInOrders,
            numPositions: Object.keys(positions).length,
            numOpenOrders: openOrders?.length || 0,
            positions: Object.values(positions),
            openOrders: openOrders || []
        };
    }

    /**
     * Print portfolio summary (for monitoring/debugging)
     */
    async printPortfolio() {
        const summary = await this.getPortfolioSummary();

        console.log('\n═══════════════════════════════════════════════════');
        console.log('📊 PORTFOLIO SUMMARY');
        console.log('═══════════════════════════════════════════════════');
        console.log(`💵 Free Capital:      $${summary.freeCapital.toFixed(2)}`);
        console.log(`📈 Position Value:    $${summary.positionValue.toFixed(2)}`);
        console.log(`🔒 Locked in Orders:  $${summary.lockedInOrders.toFixed(2)}`);
        console.log(`💰 TOTAL VALUE:       $${summary.totalValue.toFixed(2)}`);
        console.log('───────────────────────────────────────────────────');
        console.log(`📊 Positions: ${summary.numPositions}`);
        console.log(`📋 Open Orders: ${summary.numOpenOrders}`);
        console.log('═══════════════════════════════════════════════════\n');

        if (summary.numPositions > 0) {
            console.log('📍 Active Positions:');
            for (const pos of summary.positions) {
                console.log(`   ${pos.outcome} on "${pos.marketTitle}"`);
                console.log(`   ${pos.shares.toFixed(2)} shares @ $${pos.marketPrice.toFixed(3)} = $${pos.currentValue.toFixed(2)}`);
            }
            console.log('');
        }

        return summary;
    }
}

module.exports = { PolymarketUtils };
