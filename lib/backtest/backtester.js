/**
 * ═══════════════════════════════════════════════════════════════════
 * BACKTESTING FRAMEWORK
 * ═══════════════════════════════════════════════════════════════════
 * 
 * Test trading strategies against historical data BEFORE risking real money
 * 
 * Moon Dev's Rule: "Before writing a bot, you must verify that your 
 * strategy worked historically."
 * 
 * DO NOT USE TradingView - it has repainting issues!
 * 
 * This framework allows you to:
 * 1. Test directional strategies (AI predictions)
 * 2. Test market-making strategies (spread capture)
 * 3. Calculate expected win rates and profit
 * 4. Validate risk management rules
 */

const fs = require('fs');
const path = require('path');

class PolymarketBacktester {
    constructor(options = {}) {
        this.config = {
            initialCapital: options.initialCapital || 100,
            commissionRate: options.commissionRate || 0.02, // 2% Polymarket fee
            dataPath: options.dataPath || './backtest-data',
        };

        this.results = {
            trades: [],
            equity: [this.config.initialCapital],
            timestamps: []
        };

        this.currentCapital = this.config.initialCapital;
        this.positions = new Map();
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * DATA LOADING
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Load historical market data from JSON file
     * Format: [{ timestamp, market, yesPrice, noPrice, outcome, ... }]
     */
    loadHistoricalData(filename) {
        const filepath = path.join(this.config.dataPath, filename);

        if (!fs.existsSync(filepath)) {
            throw new Error(`Data file not found: ${filepath}`);
        }

        const data = JSON.parse(fs.readFileSync(filepath, 'utf8'));
        console.log(`✅ Loaded ${data.length} historical market snapshots`);

        return data;
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * STRATEGY TESTING
     * ═══════════════════════════════════════════════════════════════
     */

    /**
     * Test a directional strategy (e.g., AI predictions)
     * 
     * strategyFunc should return: { direction: 'YES'|'NO', confidence: 0-1, size: $ }
     * or null to skip trading
     */
    async testDirectionalStrategy(data, strategyFunc) {
        console.log('\n═══════════════════════════════════════════════════');
        console.log('📊 BACKTESTING: Directional Strategy');
        console.log('═══════════════════════════════════════════════════');
        console.log(`Initial Capital: $${this.config.initialCapital}`);
        console.log(`Total Markets: ${data.length}`);
        console.log('');

        for (let i = 0; i < data.length; i++) {
            const market = data[i];

            // Run strategy
            const signal = await strategyFunc(market);

            if (!signal) continue; // Skip this market

            // Execute simulated trade
            const result = this.executeTrade({
                market: market.market,
                direction: signal.direction,
                price: signal.direction === 'YES' ? market.yesPrice : market.noPrice,
                size: signal.size,
                outcome: market.outcome, // YES or NO (who won)
                timestamp: market.timestamp
            });

            // Track equity
            this.results.equity.push(this.currentCapital);
            this.results.timestamps.push(market.timestamp);

            // Progress update
            if ((i + 1) % 10 === 0) {
                console.log(`   Progress: ${i + 1}/${data.length} | Equity: $${this.currentCapital.toFixed(2)}`);
            }
        }

        return this.generateReport();
    }

    /**
     * Test a market-making strategy
     */
    async testMarketMakingStrategy(data, strategyFunc) {
        console.log('\n═══════════════════════════════════════════════════');
        console.log('🏪 BACKTESTING: Market Making Strategy');
        console.log('═══════════════════════════════════════════════════');
        console.log(`Initial Capital: $${this.config.initialCapital}`);
        console.log(`Total Markets: ${data.length}`);
        console.log('');

        for (let i = 0; i < data.length; i++) {
            const market = data[i];

            // Run market-making strategy
            const orders = await strategyFunc(market);

            if (!orders || orders.length === 0) continue;

            // Simulate orders getting filled
            for (const order of orders) {
                // Simplified: assume orders get filled at their limit price
                const filled = Math.random() > 0.5; // 50% fill rate simulation

                if (filled) {
                    const result = this.executeTrade({
                        market: market.market,
                        direction: order.side, // BUY or SELL
                        price: order.price,
                        size: order.size,
                        outcome: market.outcome,
                        timestamp: market.timestamp
                    });
                }
            }

            this.results.equity.push(this.currentCapital);
            this.results.timestamps.push(market.timestamp);
        }

        return this.generateReport();
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * TRADE EXECUTION (Simulated)
     * ═══════════════════════════════════════════════════════════════
     */

    executeTrade({ market, direction, price, size, outcome, timestamp }) {
        const cost = size * price;
        const commission = cost * this.config.commissionRate;
        const totalCost = cost + commission;

        // Deduct from capital
        if (totalCost > this.currentCapital) {
            console.log(`   ⚠️  Insufficient capital for trade (need $${totalCost.toFixed(2)}, have $${this.currentCapital.toFixed(2)})`);
            return { success: false, reason: 'insufficient_capital' };
        }

        this.currentCapital -= totalCost;

        // Determine if we won
        const won = direction.toUpperCase() === outcome.toUpperCase();
        const payout = won ? size : 0; // Binary market: $1 per share if correct, $0 if wrong
        const profit = payout - totalCost;

        // Update capital
        this.currentCapital += payout;

        // Record trade
        const trade = {
            market,
            direction,
            price,
            size,
            cost: totalCost,
            commission,
            outcome,
            won,
            payout,
            profit,
            timestamp,
            equity: this.currentCapital
        };

        this.results.trades.push(trade);

        return { success: true, trade };
    }

    /**
     * ═══════════════════════════════════════════════════════════════
     * PERFORMANCE ANALYSIS
     * ═══════════════════════════════════════════════════════════════
     */

    generateReport() {
        const trades = this.results.trades;

        if (trades.length === 0) {
            return {
                error: 'No trades executed',
                totalTrades: 0
            };
        }

        const wins = trades.filter(t => t.won);
        const losses = trades.filter(t => !t.won);

        const totalProfit = trades.reduce((sum, t) => sum + t.profit, 0);
        const winRate = wins.length / trades.length;
        const avgWin = wins.length > 0 ? wins.reduce((sum, t) => sum + t.profit, 0) / wins.length : 0;
        const avgLoss = losses.length > 0 ? losses.reduce((sum, t) => sum + t.profit, 0) / losses.length : 0;
        const profitFactor = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : 0;

        const finalEquity = this.currentCapital;
        const returnPct = ((finalEquity - this.config.initialCapital) / this.config.initialCapital) * 100;

        const maxEquity = Math.max(...this.results.equity);
        const maxDrawdown = this.calculateMaxDrawdown();

        const report = {
            // Summary
            initialCapital: this.config.initialCapital,
            finalEquity,
            totalProfit,
            returnPct,

            // Trade stats
            totalTrades: trades.length,
            wins: wins.length,
            losses: losses.length,
            winRate,

            // Performance
            avgWin,
            avgLoss,
            profitFactor,
            maxDrawdown,

            // Risk
            sharpeRatio: this.calculateSharpeRatio(),

            // Detailed trades
            trades: trades.slice(-10) // Last 10 trades
        };

        this.printReport(report);

        return report;
    }

    calculateMaxDrawdown() {
        let maxDrawdown = 0;
        let peak = this.results.equity[0];

        for (const equity of this.results.equity) {
            if (equity > peak) {
                peak = equity;
            }
            const drawdown = (peak - equity) / peak;
            if (drawdown > maxDrawdown) {
                maxDrawdown = drawdown;
            }
        }

        return maxDrawdown;
    }

    calculateSharpeRatio() {
        if (this.results.equity.length < 2) return 0;

        // Calculate returns
        const returns = [];
        for (let i = 1; i < this.results.equity.length; i++) {
            const ret = (this.results.equity[i] - this.results.equity[i - 1]) / this.results.equity[i - 1];
            returns.push(ret);
        }

        const avgReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;
        const variance = returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length;
        const stdDev = Math.sqrt(variance);

        return stdDev !== 0 ? avgReturn / stdDev : 0;
    }

    printReport(report) {
        console.log('\n\n═══════════════════════════════════════════════════');
        console.log('📊 BACKTEST RESULTS');
        console.log('═══════════════════════════════════════════════════\n');

        console.log('💰 CAPITAL:');
        console.log(`   Initial:  $${report.initialCapital.toFixed(2)}`);
        console.log(`   Final:    $${report.finalEquity.toFixed(2)}`);
        console.log(`   Profit:   $${report.totalProfit.toFixed(2)} (${report.returnPct >= 0 ? '+' : ''}${report.returnPct.toFixed(2)}%)`);
        console.log('');

        console.log('📈 PERFORMANCE:');
        console.log(`   Total Trades:    ${report.totalTrades}`);
        console.log(`   Wins:            ${report.wins} (${(report.winRate * 100).toFixed(1)}%)`);
        console.log(`   Losses:          ${report.losses} (${((1 - report.winRate) * 100).toFixed(1)}%)`);
        console.log('');

        console.log('💡 TRADE QUALITY:');
        console.log(`   Avg Win:         $${report.avgWin.toFixed(2)}`);
        console.log(`   Avg Loss:        $${report.avgLoss.toFixed(2)}`);
        console.log(`   Profit Factor:   ${report.profitFactor.toFixed(2)}`);
        console.log('');

        console.log('⚠️  RISK:');
        console.log(`   Max Drawdown:    ${(report.maxDrawdown * 100).toFixed(2)}%`);
        console.log(`   Sharpe Ratio:    ${report.sharpeRatio.toFixed(3)}`);
        console.log('');

        // Verdict
        console.log('═══════════════════════════════════════════════════');
        if (report.winRate >= 0.60 && report.returnPct > 10 && report.profitFactor > 1.5) {
            console.log('✅ VERDICT: Strategy looks PROFITABLE - safe to implement');
        } else if (report.winRate >= 0.50 && report.returnPct > 0) {
            console.log('⚠️  VERDICT: Strategy is marginal - needs improvement');
        } else {
            console.log('❌ VERDICT: Strategy LOSING - do NOT implement!');
        }
        console.log('═══════════════════════════════════════════════════\n');
    }

    /**
     * Save backtest results to file
     */
    saveResults(filename) {
        const filepath = path.join(this.config.dataPath, filename);
        fs.writeFileSync(filepath, JSON.stringify(this.results, null, 2));
        console.log(`✅ Results saved to: ${filepath}`);
    }
}

module.exports = { PolymarketBacktester };
