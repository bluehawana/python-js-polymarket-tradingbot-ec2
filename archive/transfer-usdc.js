const { ethers } = require('ethers');

async function transferUSDC() {
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');

    // Old bot wallet
    const oldPrivateKey = 'REDACTED_ROTATE_ME';
    const oldWallet = new ethers.Wallet(oldPrivateKey, provider);

    // New wallet
    const newAddress = '0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6';

    // Bridged USDC contract
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const abi = [
        'function balanceOf(address) view returns (uint256)',
        'function transfer(address to, uint256 amount) returns (bool)'
    ];

    const usdc = new ethers.Contract(bridgedUSDC, abi, oldWallet);

    console.log('💵 Transferring Bridged USDC from old bot wallet to new wallet...\n');
    console.log('From:', oldWallet.address);
    console.log('To:', newAddress);
    console.log('');

    // Check balance
    const balance = await usdc.balanceOf(oldWallet.address);
    const formatted = ethers.utils.formatUnits(balance, 6);

    console.log('Old Wallet USDC Balance:', formatted, 'USDC');

    if (balance.eq(0)) {
        console.log('❌ No USDC to transfer!');
        return;
    }

    console.log('');
    console.log('Transferring all USDC with high gas...');

    // Get current gas price and multiply by 5 for fast execution
    const gasPrice = await provider.getGasPrice();
    const highGas = gasPrice.mul(5);

    console.log('Gas Price:', ethers.utils.formatUnits(highGas, 'gwei'), 'Gwei');

    const tx = await usdc.transfer(newAddress, balance, {
        gasLimit: 100000,
        gasPrice: highGas
    });

    console.log('TX Hash:', tx.hash);
    console.log('Waiting for confirmation...');

    const receipt = await tx.wait();

    if (receipt.status === 1) {
        console.log('');
        console.log('✅ ✅ ✅ TRANSFER SUCCESSFUL! ✅ ✅ ✅');
        console.log('');

        const newBalance = await usdc.balanceOf(newAddress);
        console.log('New Wallet USDC Balance:', ethers.utils.formatUnits(newBalance, 6), 'USDC');
    } else {
        console.log('❌ Transaction failed!');
    }
}

transferUSDC().catch(console.error);
