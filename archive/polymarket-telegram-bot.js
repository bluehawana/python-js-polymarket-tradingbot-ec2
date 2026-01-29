require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const { PolymarketStrategySDK, BuiltInStrategies } = require('./polymarket-strategy-sdk');
const { BTCStrategies, ChampionsLeagueStrategies } = require('./polymarket-focused-strategies');
const { QwenAIStrategies } = require('./polymarket-ai-strategies');
const { BTC15MinStrategy } = require('./btc-15min-strategy');
const { PolymarketArbitrageBot } = require('./polymarket-arbitrage-bot');
const { PolymarketTrader } = require('./polymarket-trader');

/**
 * 🤖 POLYMARKET TELEGRAM BOT - 24/7 Trading Control Center
 * 
 * Three modes:
 * - AUTO: Strategies run and execute automatically
 * - SEMI-AUTO: Bot asks for approval before each trade
 * - MANUAL: You initiate trades via commands
 * 
 * Setup:
 * 1. Create bot with @BotFather on Telegram
 * 2. Add TELEGRAM_BOT_TOKEN to .env
 * 3. Add your TELEGRAM_CHAT_ID to .env
 * 4. Run: node polymarket-telegram-bot.js
 */

class PolymarketTelegramBot {
    constructor() {
        this.token = process.env.TELEGRAM_BOT_TOKEN;
        this.chatId = process.env.TELEGRAM_CHAT_ID;

        if (!this.token) {
            throw new Error('TELEGRAM_BOT_TOKEN not found in .env');
        }

        this.bot = new TelegramBot(this.token, { polling: true });
        this.sdk = new PolymarketStrategySDK();
        this.trader = new PolymarketTrader();
        this.arbBot = new PolymarketArbitrageBot();

        this.mode = 'STOPPED'; // STOPPED, AUTO, SEMI_AUTO, MANUAL
        this.activeStrategies = [];
        this.pendingApprovals = new Map();
        this.stats = {
            tradesExecuted: 0,
            tradesApproved: 0,
            tradesRejected: 0,
            totalProfit: 0,
            startTime: null
        };

        this.scanInterval = null;
        this.setupCommands();
    }

    async initialize() {
        console.log('🤖 Initializing Polymarket Telegram Bot...');
        await this.sdk.initialize();
        await this.trader.initialize();
        await this.arbBot.initialize();
        console.log('✅ Telegram Bot ready');

        if (this.chatId) {
            await this.sendMessage('🤖 Polymarket Trading Bot Online!\n\nUse /help to see available commands.');
        }
    }

    setupCommands() {
        // Main menu command
        this.bot.onText(/\/start/, (msg) => this.handleStart(msg));
        this.bot.onText(/\/help/, (msg) => this.handleHelp(msg));

        // Mode controls
        this.bot.onText(/\/auto/, (msg) => this.setMode(msg, 'AUTO'));
        this.bot.onText(/\/semiauto/, (msg) => this.setMode(msg, 'SEMI_AUTO'));
        this.bot.onText(/\/manual/, (msg) => this.setMode(msg, 'MANUAL'));
        this.bot.onText(/\/stop/, (msg) => this.setMode(msg, 'STOPPED'));

        // Strategy controls
        this.bot.onText(/\/strategies/, (msg) => this.listStrategies(msg));
        this.bot.onText(/\/enable (.+)/, (msg, match) => this.enableStrategy(msg, match[1]));
        this.bot.onText(/\/disable (.+)/, (msg, match) => this.disableStrategy(msg, match[1]));

        // Portfolio & stats
        this.bot.onText(/\/portfolio/, (msg) => this.showPortfolio(msg));
        this.bot.onText(/\/balance/, (msg) => this.showBalance(msg));
        this.bot.onText(/\/stats/, (msg) => this.showStats(msg));
        this.bot.onText(/\/positions/, (msg) => this.showPositions(msg));

        // Manual trading
        this.bot.onText(/\/scan/, (msg) => this.manualScan(msg));
        this.bot.onText(/\/markets/, (msg) => this.showMarkets(msg));
        this.bot.onText(/\/buy (.+)/, (msg, match) => this.manualBuy(msg, match[1]));
        this.bot.onText(/\/sell (.+)/, (msg, match) => this.manualSell(msg, match[1]));

        // Emergency
        this.bot.onText(/\/emergency/, (msg) => this.emergencyStop(msg));
        this.bot.onText(/\/cancelall/, (msg) => this.cancelAllOrders(msg));

        // Callback queries for approvals
        this.bot.on('callback_query', (query) => this.handleCallback(query));
    }

    async sendMessage(text, options = {}) {
        if (this.chatId) {
            try {
                await this.bot.sendMessage(this.chatId, text, {
                    parse_mode: 'Markdown',
                    ...options
                });
            } catch (error) {
                console.error('Failed to send Telegram message:', error.message);
            }
        }
    }

    // ========================================================================
    // COMMAND HANDLERS
    // ========================================================================

    async handleStart(msg) {
        const text = `
🚀 *Polymarket Trading Bot*

*Current Mode:* ${this.mode}
*Active Strategies:* ${this.activeStrategies.length}

*Quick Start:*
1️⃣ /strategies - View available strategies
2️⃣ /enable btc - Enable BTC strategy
3️⃣ /auto - Start auto trading
4️⃣ /portfolio - Check performance

*Need help?* Use /help
        `;

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async handleHelp(msg) {
        const text = `
📚 *Command Reference*

*🎮 Trading Modes*
/auto - Auto mode (execute without asking)
/semiauto - Semi-auto (ask before each trade)
/manual - Manual mode (you control everything)
/stop - Stop all trading

*📊 Strategy Management*
/strategies - List all strategies
/enable [name] - Enable a strategy
/disable [name] - Disable a strategy

*💰 Portfolio & Stats*
/portfolio - View portfolio summary
/balance - Check USDC balance
/positions - Active positions
/stats - Trading statistics

*🎯 Manual Trading*
/scan - Scan markets now
/markets - Show top markets
/buy [market] - Manual buy
/sell [market] - Manual sell

*🚨 Emergency*
/emergency - STOP EVERYTHING
/cancelall - Cancel all open orders

*Example:*
\`/enable btcPriceTarget\`
\`/auto\`
        `;

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async setMode(msg, mode) {
        const oldMode = this.mode;
        this.mode = mode;

        let message = '';

        if (mode === 'AUTO') {
            message = '🟢 *AUTO MODE ENABLED*\n\nStrategies will execute trades automatically without approval.';
            this.stats.startTime = new Date();
            this.startAutoTrading();

        } else if (mode === 'SEMI_AUTO') {
            message = '🟡 *SEMI-AUTO MODE ENABLED*\n\nYou will be asked to approve each trade.';
            this.stats.startTime = new Date();
            this.startAutoTrading();

        } else if (mode === 'MANUAL') {
            message = '🔵 *MANUAL MODE ENABLED*\n\nUse /scan to find opportunities and /buy or /sell to trade.';
            this.stopAutoTrading();

        } else if (mode === 'STOPPED') {
            message = '🔴 *TRADING STOPPED*\n\nAll automated trading halted.';
            this.stopAutoTrading();
        }

        await this.bot.sendMessage(msg.chat.id, message, { parse_mode: 'Markdown' });
    }

    async listStrategies(msg) {
        const allStrategies = {
            ...QwenAIStrategies,
            ...BTCStrategies,
            ...ChampionsLeagueStrategies,
            ...BuiltInStrategies
        };

        let text = '*📋 Available Strategies*\n\n';
        text += '*🤖 AI-Powered (Qwen):*\n';

        for (const [key, strategy] of Object.entries(QwenAIStrategies)) {
            const enabled = this.activeStrategies.includes(key) ? '✅' : '❌';
            text += `${enabled} \`${key}\` - ${strategy.name}\n`;
        }

        text += '\n*📊 Data-Driven:*\n';
        for (const [key, strategy] of Object.entries({ ...BTCStrategies, ...ChampionsLeagueStrategies })) {
            const enabled = this.activeStrategies.includes(key) ? '✅' : '❌';
            text += `${enabled} \`${key}\` - ${strategy.name}\n`;
        }

        text += '\n*Enable:* /enable [name]\n*Disable:* /disable [name]';

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async enableStrategy(msg, strategyName) {
        if (this.activeStrategies.includes(strategyName)) {
            await this.bot.sendMessage(msg.chat.id, `⚠️ Strategy "${strategyName}" is already enabled`);
            return;
        }

        const allStrategies = {
            ...QwenAIStrategies,
            ...BTCStrategies,
            ...ChampionsLeagueStrategies,
            ...BuiltInStrategies
        };

        if (!allStrategies[strategyName]) {
            await this.bot.sendMessage(msg.chat.id, `❌ Strategy "${strategyName}" not found. Use /strategies to see available strategies.`);
            return;
        }

        this.activeStrategies.push(strategyName);
        await this.bot.sendMessage(msg.chat.id, `✅ Enabled strategy: *${strategyName}*`, { parse_mode: 'Markdown' });
    }

    async disableStrategy(msg, strategyName) {
        const index = this.activeStrategies.indexOf(strategyName);
        if (index === -1) {
            await this.bot.sendMessage(msg.chat.id, `⚠️ Strategy "${strategyName}" is not enabled`);
            return;
        }

        this.activeStrategies.splice(index, 1);
        await this.bot.sendMessage(msg.chat.id, `❌ Disabled strategy: *${strategyName}*`, { parse_mode: 'Markdown' });
    }

    async showPortfolio(msg) {
        const portfolio = this.sdk.getPortfolio();

        const text = `
💼 *Portfolio Summary*

*Total Invested:* $${portfolio.totalInvested.toFixed(2)}
*Active Positions:* ${portfolio.positions.length}
*PnL:* $${portfolio.totalReturns.toFixed(2)}

*Recent Trades:* ${portfolio.positions.slice(-3).length}
        `;

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async showBalance(msg) {
        try {
            const balance = await this.trader.getBalance();
            await this.bot.sendMessage(msg.chat.id, `💵 *Balance:* ${JSON.stringify(balance, null, 2)}`, { parse_mode: 'Markdown' });
        } catch (error) {
            await this.bot.sendMessage(msg.chat.id, `❌ Failed to fetch balance: ${error.message}`);
        }
    }

    async showStats(msg) {
        const runtime = this.stats.startTime
            ? Math.floor((Date.now() - this.stats.startTime.getTime()) / 1000 / 60)
            : 0;

        const winRate = this.stats.tradesExecuted > 0
            ? ((this.stats.tradesApproved / this.stats.tradesExecuted) * 100).toFixed(1)
            : 0;

        const text = `
📊 *Trading Statistics*

*Mode:* ${this.mode}
*Runtime:* ${runtime} minutes
*Active Strategies:* ${this.activeStrategies.length}

*Trades Executed:* ${this.stats.tradesExecuted}
*Trades Approved:* ${this.stats.tradesApproved}
*Trades Rejected:* ${this.stats.tradesRejected}
*Win Rate:* ${winRate}%

*Total Profit:* $${this.stats.totalProfit.toFixed(2)}
        `;

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async showPositions(msg) {
        try {
            const orders = await this.trader.getOpenOrders();

            if (orders.length === 0) {
                await this.bot.sendMessage(msg.chat.id, '📭 No open positions');
                return;
            }

            let text = `📈 *Open Positions* (${orders.length})\n\n`;

            orders.slice(0, 5).forEach((order, i) => {
                text += `${i + 1}. ${order.side} ${order.size} @ $${order.price}\n`;
            });

            await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
        } catch (error) {
            await this.bot.sendMessage(msg.chat.id, `❌ Error: ${error.message}`);
        }
    }

    async manualScan(msg) {
        await this.bot.sendMessage(msg.chat.id, '🔍 Scanning markets...');

        try {
            const opportunities = await this.arbBot.findArbitrageOpportunities();

            if (opportunities.length === 0) {
                await this.bot.sendMessage(msg.chat.id, '📭 No opportunities found');
                return;
            }

            let text = `💰 *Found ${opportunities.length} Opportunities*\n\n`;

            opportunities.slice(0, 3).forEach((opp, i) => {
                text += `${i + 1}. ${opp.market || opp.market1}\n`;
                text += `   Profit: $${opp.expectedProfit.toFixed(2)}\n`;
                text += `   Action: ${opp.action}\n\n`;
            });

            await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
        } catch (error) {
            await this.bot.sendMessage(msg.chat.id, `❌ Scan failed: ${error.message}`);
        }
    }

    async showMarkets(msg) {
        try {
            const markets = await this.trader.getMarkets(5);

            let text = '*🎯 Top Markets*\n\n';

            markets.forEach((market, i) => {
                text += `${i + 1}. ${market.question}\n`;
                text += `   ID: \`${market.conditionId}\`\n\n`;
            });

            await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
        } catch (error) {
            await this.bot.sendMessage(msg.chat.id, `❌ Error: ${error.message}`);
        }
    }

    async emergencyStop(msg) {
        this.mode = 'STOPPED';
        this.stopAutoTrading();

        const text = `
🚨 *EMERGENCY STOP ACTIVATED*

All trading halted immediately.
Use /cancelall to cancel open orders.
Use /auto to resume.
        `;

        await this.bot.sendMessage(msg.chat.id, text, { parse_mode: 'Markdown' });
    }

    async cancelAllOrders(msg) {
        try {
            await this.trader.cancelAllOrders();
            await this.bot.sendMessage(msg.chat.id, '✅ All orders cancelled');
        } catch (error) {
            await this.bot.sendMessage(msg.chat.id, `❌ Failed to cancel orders: ${error.message}`);
        }
    }

    // ========================================================================
    // AUTO TRADING ENGINE
    // ========================================================================

    startAutoTrading() {
        if (this.scanInterval) {
            clearInterval(this.scanInterval);
        }

        const intervalMinutes = parseInt(process.env.SCAN_INTERVAL_MINUTES || '15');

        // Run immediately
        this.runTradingCycle();

        // Then run on interval
        this.scanInterval = setInterval(() => {
            this.runTradingCycle();
        }, intervalMinutes * 60 * 1000);

        this.sendMessage(`🔄 Auto-trading started (scanning every ${intervalMinutes} min)`);
    }

    stopAutoTrading() {
        if (this.scanInterval) {
            clearInterval(this.scanInterval);
            this.scanInterval = null;
        }
    }

    async runTradingCycle() {
        if (this.mode === 'STOPPED' || this.mode === 'MANUAL') {
            return;
        }

        await this.sendMessage('🔍 Starting trading cycle...');

        const allStrategies = {
            ...QwenAIStrategies,
            ...BTCStrategies,
            ...ChampionsLeagueStrategies,
            ...BuiltInStrategies
        };

        for (const strategyName of this.activeStrategies) {
            const strategy = allStrategies[strategyName];
            if (!strategy) continue;

            try {
                await this.sendMessage(`📊 Running: ${strategy.name}`);

                // Get markets and evaluate
                const markets = await this.trader.getMarkets(20);

                // Validate markets is an array
                if (!markets || !Array.isArray(markets)) {
                    console.error('getMarkets did not return an array:', markets);
                    await this.sendMessage(`⚠️ No markets available for ${strategy.name}`);
                    continue;
                }

                if (markets.length === 0) {
                    console.log('No markets found');
                    await this.sendMessage(`📭 No markets found for ${strategy.name}`);
                    continue;
                }

                for (const market of markets) {
                    try {
                        const data = await this.sdk.getMarketData(market);
                        const decision = await strategy.evaluate(market, data);

                        if (decision.action !== 'HOLD') {
                            await this.handleTradeDecision(strategy.name, market, decision, data);
                        }

                        await new Promise(resolve => setTimeout(resolve, 1000));
                    } catch (marketError) {
                        console.error(`Error evaluating market ${market.question}:`, marketError);
                        // Continue to next market instead of failing entire strategy
                    }
                }
            } catch (error) {
                console.error(`Error in ${strategy.name}:`, error);
                await this.sendMessage(`❌ Error in ${strategy.name}: ${error.message}`);
            }
        }

        await this.sendMessage('✅ Trading cycle complete');
    }

    async handleTradeDecision(strategyName, market, decision, data) {
        const tradeInfo = `
🎯 *Trade Signal*

*Strategy:* ${strategyName}
*Market:* ${market.question}
*Action:* ${decision.action}
*Size:* $${decision.size}
*Price:* $${decision.price || data.midPrice}
*Confidence:* ${(decision.confidence * 100).toFixed(1)}%
        `;

        if (this.mode === 'AUTO') {
            // Execute immediately
            await this.sendMessage(tradeInfo + '\n⚡ *Executing...*', { parse_mode: 'Markdown' });
            await this.executeTrade(market, decision);

        } else if (this.mode === 'SEMI_AUTO') {
            // Ask for approval
            const approvalId = Date.now().toString();
            this.pendingApprovals.set(approvalId, { market, decision, strategyName });

            await this.sendMessage(tradeInfo, {
                parse_mode: 'Markdown',
                reply_markup: {
                    inline_keyboard: [[
                        { text: '✅ Approve', callback_data: `approve_${approvalId}` },
                        { text: '❌ Reject', callback_data: `reject_${approvalId}` }
                    ]]
                }
            });
        }
    }

    async handleCallback(query) {
        const [action, approvalId] = query.data.split('_');
        const approval = this.pendingApprovals.get(approvalId);

        if (!approval) {
            await this.bot.answerCallbackQuery(query.id, { text: 'Approval expired' });
            return;
        }

        if (action === 'approve') {
            await this.bot.answerCallbackQuery(query.id, { text: 'Executing trade...' });
            await this.executeTrade(approval.market, approval.decision);
            this.stats.tradesApproved++;

        } else if (action === 'reject') {
            await this.bot.answerCallbackQuery(query.id, { text: 'Trade rejected' });
            await this.sendMessage('❌ Trade rejected');
            this.stats.tradesRejected++;
        }

        this.pendingApprovals.delete(approvalId);
    }

    async executeTrade(market, decision) {
        try {
            const result = await this.sdk.executeDecision(market, decision);

            if (result) {
                this.stats.tradesExecuted++;
                await this.sendMessage(`✅ Trade executed successfully!`);
            } else {
                await this.sendMessage(`❌ Trade execution failed`);
            }
        } catch (error) {
            await this.sendMessage(`❌ Execution error: ${error.message}`);
        }
    }
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
    console.log('🚀 Starting Polymarket Telegram Bot...');

    const bot = new PolymarketTelegramBot();
    await bot.initialize();

    console.log('✅ Bot is running. Send /start to your bot on Telegram.');
    console.log('📱 Mode: Waiting for commands...');

    // Keep alive
    process.on('SIGINT', async () => {
        console.log('\n🛑 Shutting down...');
        await bot.sendMessage('🛑 Bot shutting down');
        process.exit(0);
    });
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = { PolymarketTelegramBot };
