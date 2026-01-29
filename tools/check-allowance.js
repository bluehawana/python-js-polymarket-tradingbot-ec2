require('dotenv').config();
const { Wallet } = require('ethers');
const { ClobClient } = require('@polymarket/clob-client');

async function checkAllowance() {
    console.log('💰 Checking USDC Allowance & Balance...');

    const wallet = new Wallet(process.env.PRIVATE_KEY);
    const client = new ClobClient(
        'https://clob.polymarket.com',
        137,
        wallet,
        {
            key: process.env.POLYMARKET_API_KEY.trim(),
            secret: process.env.POLYMARKET_API_SECRET.trim(),
            passphrase: process.env.POLYMARKET_API_PASSPHRASE.trim()
        }
    );

    try {
        // Check Balance Allowance with correct params
        console.log('Querying Balance/Allowance...');
        const allowance = await client.getBalanceAllowance({
            asset_type: 'collateral' // Try lowercase
        });

        console.log('\n📊 Account Status:');
        console.log(JSON.stringify(allowance, null, 2));

        // If allowance is 0 or low, approve it
        const usdcAllowance = Number(allowance['collateral']); // Usually the USDC allowance

        if (usdcAllowance < 1000000) { // < $1 USDC (6 decimals)
            console.log('\n⚠️ Allowance logic might be needed manually if this returns 0');
            console.log('Attempting to approve MAX allowance...');

            const result = await client.updateBalanceAllowance({
                asset_type: 'collateral', // USDC
                signature_type: 0,
            });
            console.log('✅ Allowance Update Result:', result);
        } else {
            console.log('\n✅ Allowance seems sufficient.');
        }

    } catch (error) {
        console.error('❌ Error:', error.message);
        if (error.response) console.error(error.response.data);
    }
}

checkAllowance();
