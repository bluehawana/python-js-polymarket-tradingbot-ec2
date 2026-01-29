require('dotenv').config();
const { ethers } = require('ethers');

async function verifyOwnership() {
    console.log('🕵️‍♂️ Verifying Proxy Ownership...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-rpc.com');
    const signerAddress = new ethers.Wallet(process.env.PRIVATE_KEY).address;
    const proxyAddress = process.env.POLYMARKET_PROXY_ADDRESS;

    if (!proxyAddress) {
        console.error('No Proxy Address in .env');
        return;
    }

    console.log(`Signer: ${signerAddress}`);
    console.log(`Proxy:  ${proxyAddress}`);

    // Gnosis Safe ABI
    const abi = ['function getOwners() view returns (address[])'];
    const proxy = new ethers.Contract(proxyAddress, abi, provider);

    try {
        const owners = await proxy.getOwners();
        console.log(`\nOwners of Proxy: ${JSON.stringify(owners)}`);

        if (owners.includes(signerAddress)) {
            console.log('✅ SUCCESS: Signer IS an owner of the Proxy!');
        } else {
            console.log('❌ FAILURE: Signer is NOT an owner.');
        }
    } catch (e) {
        console.error('Error fetching owners:', e.message);
        console.log('Proxy might not be a Gnosis Safe (could be older Proxy).');

        // Try simple owner()
        try {
            const abi2 = ['function owner() view returns (address)'];
            const proxy2 = new ethers.Contract(proxyAddress, abi2, provider);
            const owner = await proxy2.owner();
            console.log(`Owner: ${owner}`);
            if (owner === signerAddress) console.log('✅ SUCCESS: Signer IS the owner!');
            else console.log('❌ FAILURE: Signer is NOT the owner.');
        } catch (e2) {
            console.error('Error fetching owner():', e2.message);
        }
    }
}

verifyOwnership();
