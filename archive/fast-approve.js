const { ethers } = require('ethers');
require('dotenv').config();

async function fastApprove() {
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const ctfExchange = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';  // Main one needed

    const abi = ['function approve(address spender, uint256 amount) returns (bool)'];
    const usdc = new ethers.Contract(bridgedUSDC, abi, wallet);

    console.log('🚀 FAST APPROVAL - CTF Exchange Only');
    console.log('Using ULTRA HIGH gas to guarantee execution...\n');

    const nonce = await wallet.getTransactionCount();
    const gasPrice = await provider.getGasPrice();
    const highGas = gasPrice.mul(5); // 5x current gas price

    console.log(`Nonce: ${nonce}`);
    console.log(`Gas Price: ${ethers.utils.formatUnits(highGas, 'gwei')} Gwei\n`);

    const tx = await usdc.approve(ctfExchange, ethers.constants.MaxUint256, {
        gasLimit: 100000,
        gasPrice: highGas,
        nonce: nonce
    });

    console.log(`TX Hash: ${tx.hash}`);
    console.log('Waiting for confirmation (max 2 min)...');

    const receipt = await tx.wait(1);

    if (receipt.status === 1) {
        console.log('\n✅ ✅ ✅ APPROVAL SUCCESSFUL! ✅ ✅ ✅');
        console.log('🎉 Bot can now trade!');
    } else {
        console.log('\n❌ Transaction failed');
    }
}

fastApprove().catch(e => {
    console.error('❌ Error:', e.message);
    process.exit(1);
});
