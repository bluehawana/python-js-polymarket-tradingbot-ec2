require('dotenv').config();
const { ethers } = require('ethers');

async function checkNativeBalance() {
    console.log('💰 Checking NATIVE USDC Balance on Polygon...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-rpc.com');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const nativeUsdc = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
    const abi = ['function balanceOf(address) view returns (uint256)'];
    const contract = new ethers.Contract(nativeUsdc, abi, provider);

    const balance = await contract.balanceOf(wallet.address);
    const balanceFmt = ethers.utils.formatUnits(balance, 6);

    console.log(`\nAddress: ${wallet.address}`);
    console.log(`Native USDC Balance: $${balanceFmt}`);

    if (parseFloat(balanceFmt) > 1) {
        console.log('✅ FOUND FUNDS IN NATIVE USDC!');
        console.log('We might need to configure the bot to use Native USDC as collateral?');
    } else {
        console.log('❌ No Native USDC found either.');
    }
}

checkNativeBalance();
