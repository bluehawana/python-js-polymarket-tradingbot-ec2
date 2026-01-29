require('dotenv').config();
const { Wallet } = require('ethers');
const { ClobClient } = require('@polymarket/clob-client');

async function enableTrading() {
    console.log('🔓 Enabling Trading / Updating Allowance (Gasless user)...');

    // Use the keys we generated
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
        // Try Native USDC Address
        const nativeUsdc = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
        console.log(`Sending updateBalanceAllowance request for ${nativeUsdc}...`);

        const result = await client.updateBalanceAllowance({
            asset_type: nativeUsdc, // Try passing address directly
            signature_type: 0 // EOA
        });

        console.log('✅ Result:', JSON.stringify(result, null, 2));
        console.log('Allowances updated!');

    } catch (error) {
        console.error('❌ Failed:', error.message);
        if (error.response) console.error(JSON.stringify(error.response.data, null, 2));
    }
}

enableTrading();
