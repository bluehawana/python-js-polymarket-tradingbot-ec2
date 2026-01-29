require('dotenv').config();
const { ethers } = require('ethers');

async function approveRaw() {
    console.log('🔓 Approving USDC (Raw Tx)...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com', { name: 'matic', chainId: 137 });
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const nativeUSDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    // Use getAddress to ensure checksum is correct
    const exchangeAddress = ethers.utils.getAddress('0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E');

    async function sendApprove(token, name) {
        console.log(`\nApproving ${name}...`);

        // approve(address,uint256) -> 0x095ea7b3
        const iface = new ethers.utils.Interface(['function approve(address spender, uint256 amount)']);
        const data = iface.encodeFunctionData('approve', [exchangeAddress, ethers.constants.MaxUint256]);

        try {
            const tx = await wallet.sendTransaction({
                to: token,
                data: data,
                gasLimit: 100000, // Verified limit
                gasPrice: ethers.utils.parseUnits('60', 'gwei') // Fix 'gas price below minimum'
            });
            console.log(`Tx sent: ${tx.hash}`);
            await tx.wait();
            console.log('✅ Success!');
        } catch (e) {
            console.error('❌ Failed:', e.message);
        }
    }

    await sendApprove(nativeUSDC, "Native USDC");
    await sendApprove(bridgedUSDC, "Bridged USDC");
}

approveRaw();
