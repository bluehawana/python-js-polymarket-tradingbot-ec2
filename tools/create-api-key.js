require('dotenv').config();
const { Wallet } = require('ethers');
const { ClobClient } = require('@polymarket/clob-client');

async function createKey() {
    console.log('🔑 Generating new Polymarket API Key...');

    const privateKey = process.env.PRIVATE_KEY;
    if (!privateKey) throw new Error('Checking Private Key... Missing!');

    // Initialize wallet/client for L1 Auth (no keys needed yet)
    const wallet = new Wallet(privateKey);
    console.log(`Address: ${wallet.address}`);

    const client = new ClobClient(
        'https://clob.polymarket.com',
        137,
        wallet,
        undefined // No creds yet
    );

    try {
        // Try to derive existing key or create if possible (custom logic logic usually)
        // Check docs: deriveApiKey exists
        console.log('Trying to derive existing API Key...');
        const creds = await client.deriveApiKey();

        console.log('\n✅ NEW API KEY GENERATED!');
        console.log('--------------------------------------------------');
        console.log(`POLYMARKET_API_KEY="${creds.key}"`);
        console.log(`POLYMARKET_API_SECRET="${creds.secret}"`);
        console.log(`POLYMARKET_API_PASSPHRASE="${creds.passphrase}"`);
        console.log('--------------------------------------------------');
        console.log('⚠️  Please update your .env file with these values immediately!');

    } catch (error) {
        console.error('❌ Failed to create key:', error.message);
    }
}

createKey();
