const { ethers } = require('ethers');

async function transferMatic() {
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');

    // Old bot wallet
    const oldPrivateKey = 'REDACTED_ROTATE_ME';
    const oldWallet = new ethers.Wallet(oldPrivateKey, provider);

    // New wallet
    const newAddress = '0x67fc9e4DEE9277C0C18C6873fF6aA32dB2a6e9a6';

    console.log('🔄 Transferring MATIC from old bot wallet to new wallet...\n');
    console.log('From:', oldWallet.address);
    console.log('To:', newAddress);
    console.log('');

    // Check balance
    const balance = await provider.getBalance(oldWallet.address);
    console.log('Old Wallet MATIC Balance:', ethers.utils.formatEther(balance), 'POL');

    if (balance.eq(0)) {
        console.log('❌ No MATIC to transfer!');
        return;
    }

    // Get gas price
    const gasPrice = await provider.getGasPrice();
    const gasLimit = 21000; // Standard transfer
    const gasCost = gasPrice.mul(gasLimit);

    // Amount to send (balance - gas)
    const amountToSend = balance.sub(gasCost);

    if (amountToSend.lte(0)) {
        console.log('❌ Not enough MATIC to cover gas fees!');
        return;
    }

    console.log('Gas Cost:', ethers.utils.formatEther(gasCost), 'POL');
    console.log('Amount to Transfer:', ethers.utils.formatEther(amountToSend), 'POL');
    console.log('');
    console.log('Sending transaction...');

    const tx = await oldWallet.sendTransaction({
        to: newAddress,
        value: amountToSend,
        gasLimit: gasLimit,
        gasPrice: gasPrice
    });

    console.log('TX Hash:', tx.hash);
    console.log('Waiting for confirmation...');

    const receipt = await tx.wait();

    if (receipt.status === 1) {
        console.log('');
        console.log('✅ ✅ ✅ TRANSFER SUCCESSFUL! ✅ ✅ ✅');
        console.log('');

        const newBalance = await provider.getBalance(newAddress);
        console.log('New Wallet MATIC Balance:', ethers.utils.formatEther(newBalance), 'POL');
    } else {
        console.log('❌ Transaction failed!');
    }
}

transferMatic().catch(console.error);
