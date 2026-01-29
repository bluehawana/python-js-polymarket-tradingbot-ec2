const { ethers } = require('ethers');
require('dotenv').config();

async function approveAll() {
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const bridgedUSDC = 'REDACTED_ROTATE_ME';  // Bridged USDC
    const ctfExchange = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
    const negRiskExchange = '0xC5d563A36AE78145C45a50134d48A1215220f80a';
    const negRiskAdapter = '0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296';

    const abi = ['function approve(address spender, uint256 amount) returns (bool)'];
    const usdc = new ethers.Contract(bridgedUSDC, abi, wallet);

    console.log('Approving UNLIMITED Bridged USDC for ALL Polymarket contracts...\\n');

    const approvals = [
        { name: 'CTF Exchange', address: ctfExchange },
        { name: 'NegRisk Exchange', address: negRiskExchange },
        { name: 'NegRisk Adapter', address: negRiskAdapter }
    ];

    for (const approval of approvals) {
        try {
            console.log(`Approving ${approval.name}...`);
            const tx = await usdc.approve(approval.address, ethers.constants.MaxUint256, {
                gasLimit: 100000,
                gasPrice: ethers.utils.parseUnits('1000', 'gwei')  // Very high gas
            });
            console.log(`  TX: ${tx.hash}`);
            const receipt = await tx.wait();
            console.log(`  ✅ ${receipt.status === 1 ? 'SUCCESS' : 'FAILED'}\\n`);
        } catch (error) {
            console.log(`  ❌ Error: ${error.message}\\n`);
        }
    }

    console.log('✅ All approvals complete!');
}

approveAll().catch(console.error);
