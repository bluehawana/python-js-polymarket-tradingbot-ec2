require('dotenv').config();
const { PolymarketStrategySDK } = require('./polymarket-strategy-sdk');
const axios = require('axios');

/**
 * 🏆 SPECIALIZED STRATEGIES: BTC & Champions League
 * 
 * These strategies focus on the two highest-volume, most predictable markets:
 * 1. BTC markets - leverages real-time price data
 * 2. Champions League - uses team stats and form
 */

// ============================================================================
// 📈 BTC PRICE DATA INTEGRATION
// ============================================================================

class BTCDataProvider {
    constructor() {
        this.coinGeckoUrl = 'https://api.coingecko.com/api/v3';
        this.cache = { price: null, timestamp: null };
        this.cacheTimeout = 60000; // 1 minute
    }

    async getCurrentPrice() {
        // Check cache
        if (this.cache.price && (Date.now() - this.cache.timestamp < this.cacheTimeout)) {
            return this.cache.price;
        }

        try {
            const response = await axios.get(`${this.coinGeckoUrl}/simple/price`, {
                params: {
                    ids: 'bitcoin',
                    vs_currencies: 'usd',
                    include_24hr_change: true,
                    include_24hr_vol: true
                }
            });

            const data = response.data.bitcoin;
            this.cache = {
                price: data.usd,
                change24h: data.usd_24h_change,
                volume24h: data.usd_24h_vol,
                timestamp: Date.now()
            };

            return this.cache;
        } catch (error) {
            console.error('Error fetching BTC price:', error.message);
            return this.cache.price || { price: 0, change24h: 0, volume24h: 0 };
        }
    }

    async getPriceHistory(days = 7) {
        try {
            const response = await axios.get(`${this.coinGeckoUrl}/coins/bitcoin/market_chart`, {
                params: {
                    vs_currency: 'usd',
                    days: days
                }
            });

            return response.data.prices; // Array of [timestamp, price]
        } catch (error) {
            console.error('Error fetching BTC history:', error.message);
            return [];
        }
    }

    calculateMomentum(priceHistory) {
        if (!priceHistory || priceHistory.length < 2) return 0;

        const recent = priceHistory.slice(-24); // Last 24 hours
        const gains = recent.filter((p, i) => i > 0 && p[1] > recent[i - 1][1]).length;
        const momentum = gains / (recent.length - 1);

        return momentum; // 0-1 where 1 = always going up
    }

    analyzeVolatility(priceHistory) {
        if (!priceHistory || priceHistory.length < 2) return 0;

        const prices = priceHistory.map(p => p[1]);
        const mean = prices.reduce((a, b) => a + b, 0) / prices.length;
        const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / prices.length;
        const stdDev = Math.sqrt(variance);

        return (stdDev / mean) * 100; // Return as percentage
    }
}

// ============================================================================
// ⚽ CHAMPIONS LEAGUE DATA INTEGRATION
// ============================================================================

class ChampionsLeagueDataProvider {
    constructor() {
        // Using free football API - for production, use api-football.com with API key
        this.apiUrl = 'https://api-football-v1.p.rapidapi.com/v3';
        this.apiKey = process.env.FOOTBALL_API_KEY || 'demo'; // Get free key from rapidapi.com

        // Team ratings (simplified - would pull from API in production)
        this.teamRatings = {
            'Man City': 95, 'Manchester City': 95,
            'Bayern Munich': 94, 'Bayern': 94,
            'Real Madrid': 93,
            'PSG': 91, 'Paris Saint-Germain': 91,
            'Liverpool': 90,
            'Barcelona': 89,
            'Inter Milan': 87, 'Inter': 87,
            'Arsenal': 86,
            'Atletico Madrid': 85, 'Atletico': 85,
            'Dortmund': 84, 'Borussia Dortmund': 84
        };
    }

    getTeamRating(teamName) {
        // Try exact match first
        if (this.teamRatings[teamName]) return this.teamRatings[teamName];

        // Try partial match
        for (const [key, rating] of Object.entries(this.teamRatings)) {
            if (teamName.includes(key) || key.includes(teamName)) {
                return rating;
            }
        }

        return 75; // Default average rating
    }

    async getTeamForm(teamName) {
        // Simplified - would query real API in production
        // Returns recent performance: W/D/L record
        return {
            wins: Math.floor(Math.random() * 5),
            draws: Math.floor(Math.random() * 2),
            losses: Math.floor(Math.random() * 2),
            goalsFor: Math.floor(Math.random() * 10) + 5,
            goalsAgainst: Math.floor(Math.random() * 5)
        };
    }

    extractTeamsFromQuestion(question) {
        // Extract team names from market question
        // Example: "Will Barcelona beat Arsenal?"
        const commonPhrases = [' vs ', ' beat ', ' win against ', ' defeat ', ' draw with ', ' to win '];

        for (const phrase of commonPhrases) {
            if (question.includes(phrase)) {
                const parts = question.split(phrase);
                return {
                    team1: parts[0].replace(/^(Will|Can|Does)\s+/i, '').trim(),
                    team2: parts[1].replace(/\?$/, '').trim()
                };
            }
        }

        return null;
    }

    calculateMatchProbability(team1, team2) {
        const rating1 = this.getTeamRating(team1);
        const rating2 = this.getTeamRating(team2);

        // Simple ELO-based probability
        const diff = rating1 - rating2;
        const probability = 1 / (1 + Math.pow(10, -diff / 40));

        return probability;
    }
}

// ============================================================================
// 🎯 BTC SPECIALIZED STRATEGIES
// ============================================================================

const btcProvider = new BTCDataProvider();

const BTCStrategies = {
    /**
     * BTC Price Target Strategy
     * Combines real-time BTC price with Polymarket odds
     */
    btcPriceTarget: PolymarketStrategySDK.create({
        name: 'BTC Price Target',
        filters: {
            keywords: ['BTC', 'Bitcoin', 'bitcoin'],
            excludeKeywords: ['Trump', 'Elon', 'accept', 'reserve']
        },
        maxPositionSize: 150,
        minConfidence: 0.65,
        evaluate: async (market, data) => {
            // Get real BTC price
            const btcData = await btcProvider.getCurrentPrice();
            const currentPrice = btcData.price;

            console.log(`  📊 BTC Price: $${currentPrice.toLocaleString()} (24h: ${btcData.change24h?.toFixed(2)}%)`);

            // Extract price target from question
            const priceMatch = market.question.match(/\$?([\d,]+)k?/i);
            if (!priceMatch) return { action: 'HOLD' };

            let targetPrice = parseInt(priceMatch[1].replace(/,/g, ''));
            if (market.question.toLowerCase().includes('k')) {
                targetPrice *= 1000;
            }

            console.log(`  🎯 Target: $${targetPrice.toLocaleString()}`);

            // Calculate how far we are from target
            const percentToTarget = ((targetPrice - currentPrice) / currentPrice) * 100;

            // Check if market is asking about timeframe
            const hasTimeframe = market.question.match(/(by|before|end of|Q[1-4])\s+(\w+)/i);

            // Strategy logic
            if (percentToTarget > 20 && data.midPrice > 0.4) {
                // Target is far away but market thinks it's likely = overpriced
                return {
                    action: 'SELL',
                    size: 100,
                    confidence: 0.75,
                    price: data.bestBid
                };
            } else if (percentToTarget < 10 && percentToTarget > -5 && data.midPrice < 0.6) {
                // Close to target and market underpricing = buy
                return {
                    action: 'BUY',
                    size: 100,
                    confidence: 0.8,
                    price: data.bestAsk
                };
            } else if (currentPrice > targetPrice && data.midPrice > 0.3) {
                // Already passed target = definitely sell NO
                return {
                    action: 'SELL',
                    size: 150,
                    confidence: 0.9,
                    price: data.bestBid
                };
            }

            return { action: 'HOLD' };
        }
    }),

    /**
     * BTC Momentum Strategy
     * Uses price momentum to predict short-term moves
     */
    btcMomentum: PolymarketStrategySDK.create({
        name: 'BTC Momentum',
        filters: {
            keywords: ['BTC', 'Bitcoin'],
            excludeKeywords: ['year', '2025', '2026', 'Trump']
        },
        maxPositionSize: 100,
        minConfidence: 0.7,
        evaluate: async (market, data) => {
            const priceHistory = await btcProvider.getPriceHistory(7);
            const momentum = btcProvider.calculateMomentum(priceHistory);
            const volatility = btcProvider.analyzeVolatility(priceHistory);

            console.log(`  📈 Momentum: ${(momentum * 100).toFixed(1)}%`);
            console.log(`  📊 Volatility: ${volatility.toFixed(2)}%`);

            // High momentum + low market price = buy
            if (momentum > 0.6 && data.midPrice < 0.5 && volatility < 5) {
                return {
                    action: 'BUY',
                    size: 80,
                    confidence: momentum,
                    price: data.bestAsk
                };
            }

            // Low momentum + high market price = sell
            if (momentum < 0.4 && data.midPrice > 0.6) {
                return {
                    action: 'SELL',
                    size: 80,
                    confidence: (1 - momentum),
                    price: data.bestBid
                };
            }

            return { action: 'HOLD' };
        }
    })
};

// ============================================================================
// ⚽ CHAMPIONS LEAGUE STRATEGIES
// ============================================================================

const clProvider = new ChampionsLeagueDataProvider();

const ChampionsLeagueStrategies = {
    /**
     * Team Rating Strategy
     * Bets based on team strength differential
     */
    teamRating: PolymarketStrategySDK.create({
        name: 'CL Team Rating',
        filters: {
            keywords: ['Champions League', 'UCL', 'Barcelona', 'Real Madrid', 'Man City', 'Bayern', 'PSG', 'Liverpool'],
            excludeKeywords: ['win tournament', 'final', 'trophy']
        },
        maxPositionSize: 120,
        minConfidence: 0.65,
        evaluate: async (market, data) => {
            const teams = clProvider.extractTeamsFromQuestion(market.question);

            if (!teams) return { action: 'HOLD' };

            console.log(`  ⚽ Match: ${teams.team1} vs ${teams.team2}`);

            const rating1 = clProvider.getTeamRating(teams.team1);
            const rating2 = clProvider.getTeamRating(teams.team2);
            const expectedProb = clProvider.calculateMatchProbability(teams.team1, teams.team2);

            console.log(`  📊 ${teams.team1}: ${rating1} | ${teams.team2}: ${rating2}`);
            console.log(`  🎯 Expected Win Prob: ${(expectedProb * 100).toFixed(1)}%`);
            console.log(`  💹 Market Price: ${(data.midPrice * 100).toFixed(1)}%`);

            // If market is underpricing the favorite
            const edge = expectedProb - data.midPrice;

            if (edge > 0.15 && data.liquidity > 1000) {
                return {
                    action: 'BUY',
                    size: 100,
                    confidence: 0.75,
                    price: data.bestAsk
                };
            }

            // If market is overpricing the favorite
            if (edge < -0.15 && data.liquidity > 1000) {
                return {
                    action: 'SELL',
                    size: 100,
                    confidence: 0.75,
                    price: data.bestBid
                };
            }

            return { action: 'HOLD' };
        }
    }),

    /**
     * Home/Away Advantage Strategy
     */
    homeAdvantage: PolymarketStrategySDK.create({
        name: 'CL Home Advantage',
        filters: {
            keywords: ['Champions League', 'UCL']
        },
        minConfidence: 0.6,
        evaluate: async (market, data) => {
            const isHomeGame = market.question.match(/at home|home game|home leg/i);
            const isAwayGame = market.question.match(/away|at .+\'s stadium/i);

            if (!isHomeGame && !isAwayGame) return { action: 'HOLD' };

            // Home advantage is worth ~10% in Champions League
            const homeBoost = 0.1;

            if (isHomeGame && data.midPrice < (0.5 - homeBoost)) {
                return {
                    action: 'BUY',
                    size: 70,
                    confidence: 0.7,
                    price: data.bestAsk
                };
            }

            return { action: 'HOLD' };
        }
    })
};

// ============================================================================
// 🚀 COMBINED RUNNER - Run BTC + Champions League Together
// ============================================================================

async function runFocusedStrategies() {
    const sdk = new PolymarketStrategySDK();
    await sdk.initialize();

    console.log('\n' + '='.repeat(80));
    console.log('🎯 FOCUSED STRATEGIES: BTC + Champions League');
    console.log('='.repeat(80));

    // Run BTC strategies
    console.log('\n📈 RUNNING BTC STRATEGIES...\n');
    for (const [name, strategy] of Object.entries(BTCStrategies)) {
        await sdk.runStrategy(strategy);
        await new Promise(resolve => setTimeout(resolve, 3000));
    }

    // Run Champions League strategies
    console.log('\n⚽ RUNNING CHAMPIONS LEAGUE STRATEGIES...\n');
    for (const [name, strategy] of Object.entries(ChampionsLeagueStrategies)) {
        await sdk.runStrategy(strategy);
        await new Promise(resolve => setTimeout(resolve, 3000));
    }

    // Generate report
    sdk.generateReport();

    console.log('\n✅ All focused strategies completed!');
    console.log('💡 Tip: Set TRADING_ENABLED=true in .env to execute live trades');
}

// ============================================================================
// 🎯 MAIN EXECUTION
// ============================================================================

async function main() {
    const mode = process.argv[2];

    if (mode === '--btc') {
        // Run only BTC strategies
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();

        for (const [name, strategy] of Object.entries(BTCStrategies)) {
            await sdk.runStrategy(strategy);
        }
        sdk.generateReport();

    } else if (mode === '--cl') {
        // Run only Champions League strategies
        const sdk = new PolymarketStrategySDK();
        await sdk.initialize();

        for (const [name, strategy] of Object.entries(ChampionsLeagueStrategies)) {
            await sdk.runStrategy(strategy);
        }
        sdk.generateReport();

    } else if (mode === '--continuous') {
        // Run continuously
        console.log('🔄 Starting continuous monitoring...');
        const interval = parseInt(process.env.SCAN_INTERVAL_MINUTES || '15') * 60 * 1000;

        await runFocusedStrategies();

        setInterval(async () => {
            console.log('\n\n🔄 Starting new scan cycle...');
            await runFocusedStrategies();
        }, interval);

    } else {
        // Run both once
        await runFocusedStrategies();
    }
}

if (require.main === module) {
    main().catch(console.error);
}

module.exports = {
    BTCStrategies,
    ChampionsLeagueStrategies,
    BTCDataProvider,
    ChampionsLeagueDataProvider
};
