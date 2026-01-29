require('dotenv').config();
const { ethers } = require('ethers');

async function checkBalance() {
    console.log('💰 Checking USDC Balance on Polygon...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-rpc.com');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const usdcAddress = 'REDACTED_ROTATE_ME'; // USDC.e (Polymarket)
    const abi = ['function balanceOf(address) view returns (uint256)'];
    const usdc = new ethers.Contract(usdcAddress, abi, provider);

    const balance = await usdc.balanceOf(wallet.address);
    const balanceFmt = ethers.utils.formatUnits(balance, 6);

    console.log(`\nAddress: ${wallet.address}`);
    console.log(`USDC Balance: $${balanceFmt}`);

    if (parseFloat(balanceFmt) < 1) {
        console.log('\n⚠️  LOW BALANCE!');
        console.log('If you see funds on Polymarket.com, they are likely in a PROXY wallet.');
        console.log('We may need to configure the bot to use the Proxy Address.');
    } else {
        console.log('\n✅ Balance confirmed!');
    }
}

checkBalance();
