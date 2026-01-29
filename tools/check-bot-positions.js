const { ClobClient } = require('@polymarket/clob-client');
const { Wallet, ethers } = require('ethers');
require('dotenv').config();

async function checkBotPositions() {
    const wallet = new Wallet(process.env.PRIVATE_KEY);

    // Use the bot's own API keys (auto-generated)
    const client = new ClobClient(
        'https://clob.polymarket.com',
        137,
        wallet,
        process.env.POLYMARKET_API_KEY,
        process.env.POLYMARKET_API_SECRET,
        { funderAddress: wallet.address }
    );

    console.log('🔍 CHECKING BOT ACCOUNT POSITIONS');
    console.log('═'.repeat(70));
    console.log('Bot Wallet:', wallet.address);
    console.log('');

    // Check balances
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const abi = ['function balanceOf(address) view returns (uint256)'];
    const usdc = new ethers.Contract(bridgedUSDC, abi, provider);
    const balance = await usdc.balanceOf(wallet.address);

    console.log('💰 FREE BALANCE:', ethers.utils.formatUnits(balance, 6), 'USDC');
    console.log('');

    try {
        // Get all trades
        const trades = await client.getTrades({ maker: wallet.address });

        console.log('📊 TOTAL TRADES:', trades.length);
        console.log('');

        if (trades.length === 0) {
            console.log('❌ No trades found. The positions might be on a different account.');
            console.log('');
            console.log('Try accessing: https://polymarket.com');
            console.log('Connect with wallet: ' + wallet.address);
            return;
        }

        console.log('RECENT TRADES:');
        console.log('─'.repeat(70));

        let totalSpent = 0;
        let totalWon = 0;

        trades.slice(0, 15).forEach((trade, i) => {
            const cost = parseFloat(trade.size) * parseFloat(trade.price);
            totalSpent += cost;

            const date = new Date(trade.timestamp * 1000).toLocaleString();
            console.log(`${i + 1}. ${trade.side} ${trade.size} @ $${trade.price}`);
            console.log(`   Cost: $${cost.toFixed(2)}`);
            console.log(`   Market: ${trade.market || 'Unknown'}`);
            console.log(`   Time: ${date}`);
            console.log('');
        });

        console.log('═'.repeat(70));
        console.log('💸 TOTAL SPENT ON TRADES: $' + totalSpent.toFixed(2));
        console.log('💰 CURRENT FREE BALANCE: $' + ethers.utils.formatUnits(balance, 6));
        console.log('');
        console.log('🔍 To see if trades won/lost:');
        console.log('   1. Go to https://polymarket.com');
        console.log('   2. Connect wallet: ' + wallet.address);
        console.log('   3. Check "Positions" and "Activity" tabs');

    } catch (error) {
        console.error('❌ Error fetching positions:', error.message);
        console.log('');
        console.log('The bot wallet probably needs to connect directly to Polymarket.com');
        console.log('Wallet address:', wallet.address);
    }
}

checkBotPositions().catch(console.error);
