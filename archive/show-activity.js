require('dotenv').config();
const { Wallet } = require('ethers');
const { ClobClient } = require('@polymarket/clob-client');

async function showActivity() {
    console.log('📊 Fetching Bot Activity...');

    const wallet = new Wallet(process.env.PRIVATE_KEY);
    const client = new ClobClient(
        'https://clob.polymarket.com',
        137,
        wallet,
        {
            key: process.env.POLYMARKET_API_KEY,
            secret: process.env.POLYMARKET_API_SECRET,
            passphrase: process.env.POLYMARKET_API_PASSPHRASE
        }
    );

    try {
        console.log('\n🔓 Open Orders:');
        const openOrders = await client.getOpenOrders();
        if (openOrders.length === 0) console.log('   (No open orders)');
        openOrders.forEach(o => {
            console.log(`   - ${o.side} ${o.size} @ $${o.price} (Token: ${o.tokenID.slice(0, 10)}...)`);
        });

        console.log('\n📜 Recent Trades (Fills):');
        // getTrades usually requires params? Or defaults?
        try {
            const trades = await client.getTrades({ limit: 5 });
            // Trades response format check
            const tradeList = Array.isArray(trades) ? trades : (trades.data || []);

            if (tradeList.length === 0) console.log('   (No trades yet)');
            tradeList.forEach(t => {
                console.log(`   ✅ ${t.side} ${t.size} @ $${t.price} (${t.timestamp || 'Just now'})`);
            });
        } catch (e) {
            console.log('   (Could not fetch trades history - generic error)');
        }

    } catch (error) {
        console.error('❌ Error fetching activity:', error.message);
    }
}

showActivity();
