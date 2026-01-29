require('dotenv').config();
const { ethers } = require('ethers');

async function findProxy() {
    console.log('🕵️‍♂️ Querying CTF Exchange for Proxy Address...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-rpc.com');
    const signerAddress = new ethers.Wallet(process.env.PRIVATE_KEY).address;

    console.log(`Signer: ${signerAddress}`);

    // CTF Exchange Address (Polygon)
    const exchangeAddress = '0x4bFb41d5B3570DeKd026618950838055006b4d4';

    const abi = [
        'function getProxy(address) view returns (address)',
        'function proxies(address) view returns (address)'
    ];

    const exchange = new ethers.Contract(exchangeAddress, abi, provider);

    // Try getProxy
    try {
        const proxy = await exchange.getProxy(signerAddress);
        if (proxy && proxy !== ethers.constants.AddressZero) {
            console.log(`\n✅ FOUND PROXY (via getProxy): ${proxy}`);
            console.log('--------------------------------------------------');
            console.log(`POLYMARKET_PROXY_ADDRESS=${proxy}`);
            console.log('--------------------------------------------------');
            return;
        }
    } catch (e) { /* ignore */ }

    // Try proxies mapping
    try {
        const proxy = await exchange.proxies(signerAddress);
        if (proxy && proxy !== ethers.constants.AddressZero) {
            console.log(`\n✅ FOUND PROXY (via proxies): ${proxy}`);
            console.log('--------------------------------------------------');
            console.log(`POLYMARKET_PROXY_ADDRESS=${proxy}`);
            console.log('--------------------------------------------------');
            return;
        }
    } catch (e) { /* ignore */ }

    console.log('\n❌ Could not find proxy on CTF Exchange contract.');
}

findProxy();
