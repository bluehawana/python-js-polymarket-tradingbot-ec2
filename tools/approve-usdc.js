require('dotenv').config();
const { ethers } = require('ethers');

async function approveUSDC() {
    console.log('🔓 Approving USDC for Polymarket Exchange...');

    // Reliable RPC
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com', 137);
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    // Addresses
    const nativeUSDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const exchangeAddress = '0x4bFb41d5B3570DeKd026618950838055006b4d4'; // CTF Exchange

    // Check balance
    const maticBalance = await wallet.getBalance();
    console.log(`MATIC Balance: ${ethers.utils.formatEther(maticBalance)}`);

    const abi = [
        'function approve(address spender, uint256 amount) public returns (bool)',
        'function allowance(address owner, address spender) public view returns (uint256)'
    ];

    async function checkAndApprove(tokenAddress, name) {
        console.log(`\nChecking ${name}...`);
        try {
            const contract = new ethers.Contract(tokenAddress, abi, wallet);
            const allowance = await contract.allowance(wallet.address, exchangeAddress);
            console.log(`Current Allowance: ${ethers.utils.formatUnits(allowance, 6)} USDC`);

            if (allowance.gt(ethers.utils.parseUnits("1000", 6))) {
                console.log('✅ Allowance already sufficient.');
                return;
            }

            console.log('Sending Approve Tx...');
            const tx = await contract.approve(exchangeAddress, ethers.constants.MaxUint256);
            console.log(`Tx sent: ${tx.hash}`);
            await tx.wait();
            console.log('✅ Approved Successfully!');
        } catch (e) {
            console.error(`❌ Failed to approve ${name}:`, e.message);
        }
    }

    await checkAndApprove(nativeUSDC, "Native USDC");
    await checkAndApprove(bridgedUSDC, "Bridged USDC");
}

approveUSDC();
