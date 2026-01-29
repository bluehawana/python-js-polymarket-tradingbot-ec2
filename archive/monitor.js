const { ClobClient } = require('@polymarket/clob-client');
const { Wallet, ethers } = require('ethers');
require('dotenv').config();

async function monitor() {
    const wallet = new Wallet(process.env.PRIVATE_KEY);

    // Initialize CLOB client
    const client = new ClobClient(
        'https://clob.polymarket.com',
        137,
        wallet,
        process.env.POLYMARKET_API_KEY,
        process.env.POLYMARKET_API_SECRET,
        { funderAddress: wallet.address }
    );

    console.clear();
    console.log('═'.repeat(70));
    console.log('    🤖 POLYMARKET BOT MONITORING DASHBOARD');
    console.log('═'.repeat(70));
    console.log(`Wallet: ${wallet.address}\n`);

    // Check balances
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');
    const walletWithProvider = new Wallet(process.env.PRIVATE_KEY, provider);

    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const abi = ['function balanceOf(address) view returns (uint256)'];
    const usdc = new ethers.Contract(bridgedUSDC, abi, provider);
    const balance = await usdc.balanceOf(wallet.address);
    const matic = await provider.getBalance(wallet.address);

    console.log('💰 BALANCES:');
    console.log(`   Bridged USDC: $${ethers.utils.formatUnits(balance, 6)}`);
    console.log(`   MATIC: ${parseFloat(ethers.utils.formatEther(matic)).toFixed(4)}`);
    console.log('');

    // Check open orders
    try {
        const openOrders = await client.getOpenOrders();
        console.log(`🔓 OPEN ORDERS: ${openOrders.length}`);
        if (openOrders.length > 0) {
            openOrders.forEach((order, i) => {
                console.log(`   ${i + 1}. ${order.side} ${order.size} @ $${order.price}`);
            });
        } else {
            console.log('   (No open orders)');
        }
        console.log('');
    } catch (e) {
        console.log('🔓 OPEN ORDERS: Error fetching\n');
    }

    // Check recent trades
    try {
        const trades = await client.getTrades({ maker: wallet.address });
        console.log(`📊 TOTAL TRADES (ALL TIME): ${trades.length}`);
        if (trades.length > 0) {
            console.log('\n   Recent trades:');
            trades.slice(0, 5).forEach((trade, i) => {
                const time = new Date(trade.timestamp * 1000).toLocaleString();
                console.log(`   ${i + 1}. ${trade.side} ${trade.size} @ $${trade.price} - ${time}`);
            });
        } else {
            console.log('   (No trades yet)');
        }
        console.log('');
    } catch (e) {
        console.log('   Error fetching trades\n');
    }

    // Show monitoring URLs
    console.log('═'.repeat(70));
    console.log('📱 MONITORING LINKS:');
    console.log(`   Polymarket Profile: https://polymarket.com/profile/${wallet.address}`);
    console.log(`   Polygonscan: https://polygonscan.com/address/${wallet.address}`);
    console.log('   Telegram: Check your Telegram bot for live notifications!');
    console.log('═'.repeat(70));
    console.log('\n💡 Run this script anytime: node monitor.js\n');
}

monitor().catch(console.error);
