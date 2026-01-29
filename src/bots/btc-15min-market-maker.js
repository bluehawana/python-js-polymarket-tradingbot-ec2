/**
 * ═══════════════════════════════════════════════════════════════════
 * BTC 15-MIN MARKET MAKER
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Focused strategy: Provide liquidity on BTC 15-minute markets
 * 
 * Why BTC 15-min?
 * - High volume & activity
 * - Frequent new markets
 * - Good spreads
 * - Fast turnover
 * 
 * Strategy: Market-making (NOT directional betting!)
 */

require('dotenv').config();
const { PolymarketTrader } = require('../core/polymarket-trader');
const { PolymarketUtils } = require('../../lib/utils/polymarket-utils');

class BTC15MinMarketMaker {
    constructor() {
        this.trader = null;
        this.utils = null;

        // Configuration
        this.config = {
            tradingEnabled: process.env.TRADING_ENABLED === 'true',
            targetSpread: parseFloat(process.env.TARGET_SPREAD || '0.05'),  // 5%
            minSpread: parseFloat(process.env.MIN_ARB_SPREAD || '0.02'),    // 2%
            positionSize: parseFloat(process.env.AI_POSITION_SIZE || '5'),
            maxExposure: parseFloat(process.env.MAX_TOTAL_EXPOSURE || '20'),
            checkInterval: parseInt(process.env.CHECK_INTERVAL_SECONDS || '60'),
        };

        this.stats = {
            marketsScanned: 0,
            tradesExecuted: 0,
            spreadsEarned: 0,
        };
    }

    async initialize() {
        console.log('═══════════════════════════════════════════════════');
        console.log('🤖 BTC 15-MIN MARKET MAKER');
        console.log('═══════════════════════════════════════════════════');
        console.log(`Mode: ${this.config.tradingEnabled ? '⚡ LIVE' : '📊 DRY RUN'}`);
        console.log(`Target Spread: ${(this.config.targetSpread * 100).toFixed(0)}%`);
        console.log(`Position Size: $${this.config.positionSize}`);
        console.log(`Max Exposure: $${this.config.maxExposure}`);
        console.log('═══════════════════════════════════════════════════\n');

        this.trader = new PolymarketTrader();
        await this.trader.initialize();

        this.utils = new PolymarketUtils(this.trader);

        console.log('✅ Ready to make markets on BTC 15-min!\n');
    }

    /**
     * Find active BTC 15-minute markets
     */
    async findBTC15MinMarkets() {
        try {
            console.log('🔍 Scanning for BTC 15-minute markets...');

            const allMarkets = await this.trader.getMarkets(100);
            const btcMarkets = [];

            for (const market of allMarkets) {
                const question = market.question.toLowerCase();

                // Filter for BTC + 15-minute markets
                if ((question.includes('bitcoin') || question.includes('btc')) &&
                    (question.includes('15 min') || question.includes('15min') || question.includes('15-min'))) {

                    // Check if market is still active (not expired soon)
                    const endTime = market.end_date_iso ? new Date(market.end_date_iso).getTime() / 1000 : null;
                    const now = Date.now() / 1000;

                    if (endTime && (endTime - now) > 300) { // More than 5 minutes left
                        btcMarkets.push(market);
                    }
                }
            }

            console.log(`   Found ${btcMarkets.length} active BTC 15-min markets`);
            this.stats.marketsScanned += btcMarkets.length;

            return btcMarkets;

        } catch (error) {
            console.error('❌ Error scanning markets:', error.message);
            return [];
        }
    }

    /**
     * Analyze spread opportunity on a market
     */
    async analyzeMarket(market) {
        try {
            const yesToken = market.tokens.find(t => t.outcome === 'Yes');
            const noToken = market.tokens.find(t => t.outcome === 'No');

            if (!yesToken || !noToken) return null;

            // Get orderbooks
            const yesBook = await this.trader.getOrderBook(yesToken.token_id);
            const noBook = await this.trader.getOrderBook(noToken.token_id);

            if (!yesBook || !noBook || !yesBook.bids[0] || !yesBook.asks[0]) {
                return null;
            }

            const yesBid = parseFloat(yesBook.bids[0].price);
            const yesAsk = parseFloat(yesBook.asks[0].price);
            const noBid = parseFloat(noBook.bids[0].price);
            const noAsk = parseFloat(noBook.asks[0].price);

            const yesSpread = yesAsk - yesBid;
            const noSpread = noAsk - noBid;
            const avgSpread = (yesSpread + noSpread) / 2;

            return {
                market: market.question,
                yesTokenId: yesToken.token_id,
                noTokenId: noToken.token_id,
                yesBid,
                yesAsk,
                noBid,
                noAsk,
                yesSpread,
                noSpread,
                avgSpread,
                endTime: market.end_date_iso
            };

        } catch (error) {
            return null;
        }
    }

    /**
     * Place market-making orders
     */
    async makeMarket(analysis) {
        try {
            console.log(`\n🏪 Making market on: ${analysis.market}`);
            console.log(`   YES: $${analysis.yesBid.toFixed(3)} / $${analysis.yesAsk.toFixed(3)} (${(analysis.yesSpread * 100).toFixed(1)}% spread)`);
            console.log(`   NO:  $${analysis.noBid.toFixed(3)} / $${analysis.noAsk.toFixed(3)} (${(analysis.noSpread * 100).toFixed(1)}% spread)`);

            // Calculate our prices (tighter than market to get fills)
            const midYes = (analysis.yesBid + analysis.yesAsk) / 2;
            const midNo = (analysis.noBid + analysis.noAsk) / 2;

            const ourYesBid = midYes - (this.config.targetSpread / 2);
            const ourYesAsk = midYes + (this.config.targetSpread / 2);
            const ourNoBid = midNo - (this.config.targetSpread / 2);
            const ourNoAsk = midNo + (this.config.targetSpread / 2);

            console.log(`\n📊 Our market-making prices:`);
            console.log(`   YES: Bid $${ourYesBid.toFixed(3)} / Ask $${ourYesAsk.toFixed(3)}`);
            console.log(`   NO:  Bid $${ourNoBid.toFixed(3)} / Ask $${ourNoAsk.toFixed(3)}`);

            if (!this.config.tradingEnabled) {
                console.log(`\n📊 DRY RUN - Would place 4 orders`);
                console.log(`   Expected spread profit: $${(this.config.positionSize * this.config.targetSpread * 2).toFixed(2)}`);
                return { success: true, dryRun: true };
            }

            // Cancel existing orders first
            console.log('\n🗑️  Canceling existing orders...');
            await this.utils.cancelAllOpenOrders();

            // Place 4 orders (YES bid/ask, NO bid/ask)
            const yesBuySize = Math.floor(this.config.positionSize / ourYesBid);
            const yesSellSize = Math.floor(this.config.positionSize / ourYesAsk);
            const noBuySize = Math.floor(this.config.positionSize / ourNoBid);
            const noSellSize = Math.floor(this.config.positionSize / ourNoAsk);

            console.log('\n📈 Placing orders...');

            // YES market
            await this.utils.safelyPlaceOrder({
                tokenId: analysis.yesTokenId,
                side: 'BUY',
                price: ourYesBid,
                size: yesBuySize,
                cancelFirst: false
            });
            console.log(`   ✅ YES BUY:  ${yesBuySize} @ $${ourYesBid.toFixed(3)}`);

            await this.utils.safelyPlaceOrder({
                tokenId: analysis.yesTokenId,
                side: 'SELL',
                price: ourYesAsk,
                size: yesSellSize,
                cancelFirst: false
            });
            console.log(`   ✅ YES SELL: ${yesSellSize} @ $${ourYesAsk.toFixed(3)}`);

            // NO market
            await this.utils.safelyPlaceOrder({
                tokenId: analysis.noTokenId,
                side: 'BUY',
                price: ourNoBid,
                size: noBuySize,
                cancelFirst: false
            });
            console.log(`   ✅ NO BUY:   ${noBuySize} @ $${ourNoBid.toFixed(3)}`);

            await this.utils.safelyPlaceOrder({
                tokenId: analysis.noTokenId,
                side: 'SELL',
                price: ourNoAsk,
                size: noSellSize,
                cancelFirst: false
            });
            console.log(`   ✅ NO SELL:  ${noSellSize} @ $${ourNoAsk.toFixed(3)}`);

            console.log('\n✅ Market-making complete!');
            this.stats.tradesExecuted += 4;

            return { success: true };

        } catch (error) {
            console.error('❌ Error making market:', error.message);
            return { success: false, error: error.message };
        }
    }

    /**
     * Main loop
     */
    async run() {
        console.log('🚀 Starting BTC 15-min market maker...\n');

        while (true) {
            try {
                console.log('═══════════════ NEW CYCLE ═══════════════');
                console.log(`Time: ${new Date().toLocaleTimeString()}\n`);

                // Show portfolio
                const portfolio = await this.utils.getPortfolioSummary();
                console.log(`💰 Portfolio: $${portfolio.totalValue.toFixed(2)} total`);
                console.log(`   Free: $${portfolio.freeCapital.toFixed(2)} | Positions: $${portfolio.positionValue.toFixed(2)} | Orders: $${portfolio.lockedInOrders.toFixed(2)}\n`);

                // Check exposure
                if (portfolio.totalValue - portfolio.freeCapital >= this.config.maxExposure) {
                    console.log(`⚠️  At max exposure ($${this.config.maxExposure}) - monitoring only\n`);
                } else {
                    // Find BTC markets
                    const btcMarkets = await this.findBTC15MinMarkets();

                    if (btcMarkets.length > 0) {
                        // Analyze best market
                        const market = btcMarkets[0];
                        const analysis = await this.analyzeMarket(market);

                        if (analysis && analysis.avgSpread >= this.config.minSpread) {
                            await this.makeMarket(analysis);
                        } else {
                            console.log('   No good spread opportunity right now');
                        }
                    } else {
                        console.log('   No active BTC 15-min markets found');
                    }
                }

                // Stats
                console.log(`\n📊 Stats: ${this.stats.marketsScanned} scanned | ${this.stats.tradesExecuted} orders placed`);

                // Wait
                console.log(`\n⏳ Waiting ${this.config.checkInterval}s...\n`);
                await new Promise(resolve => setTimeout(resolve, this.config.checkInterval * 1000));

            } catch (error) {
                console.error('❌ Cycle error:', error.message);
                await new Promise(resolve => setTimeout(resolve, 10000));
            }
        }
    }

    async shutdown() {
        console.log('\n🛑 Shutting down...');
        await this.utils.cancelAllOpenOrders();
        await this.utils.printPortfolio();
        console.log('✅ Shutdown complete\n');
        process.exit(0);
    }
}

// Run
if (require.main === module) {
    const bot = new BTC15MinMarketMaker();

    process.on('SIGINT', () => bot.shutdown());
    process.on('SIGTERM', () => bot.shutdown());

    bot.initialize().then(() => bot.run());
}

module.exports = { BTC15MinMarketMaker };
