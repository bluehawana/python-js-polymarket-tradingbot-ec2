require('dotenv').config();
const { ethers } = require('ethers');

async function swapNativeToBridged() {
    console.log('🔄 Swapping Native USDC -> Bridged USDC...');

    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor-rpc.publicnode.com', { name: 'matic', chainId: 137 });
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const nativeUSDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router

    // Check Balance
    const abi = ['function balanceOf(address) view returns (uint256)', 'function approve(address, uint256) returns (bool)', 'function allowance(address, address) view returns (uint256)'];
    const tokenIn = new ethers.Contract(nativeUSDC, abi, wallet);

    const balance = await tokenIn.balanceOf(wallet.address);
    console.log(`Native Balance: ${ethers.utils.formatUnits(balance, 6)} USDC`);

    if (balance.lt(ethers.utils.parseUnits("1", 6))) {
        console.log('⚠️ Balance too low to swap.');
        return;
    }

    // Approve Router
    console.log('Checking Allowance for Router...');
    const allowance = await tokenIn.allowance(wallet.address, routerAddress);
    if (allowance.lt(balance)) {
        console.log('Approving Router...');
        const tx = await tokenIn.approve(routerAddress, ethers.constants.MaxUint256, {
            gasLimit: 100000,
            gasPrice: ethers.utils.parseUnits('1000', 'gwei')
        });
        await tx.wait();
        console.log('✅ Approved Router');
    }

    // Swap
    console.log('🚀 Executing Swap on Uniswap V3...');
    const routerAbi = ['function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'];
    const router = new ethers.Contract(routerAddress, routerAbi, wallet);

    const params = {
        tokenIn: nativeUSDC,
        tokenOut: bridgedUSDC,
        fee: 500, // 0.05% fee tier (standard for stables)
        recipient: wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 60 * 10,
        amountIn: balance,
        amountOutMinimum: 0, // Slippage 100% allowed (safe for stable 1:1 small amts)
        sqrtPriceLimitX96: 0
    };

    try {
        const tx = await router.exactInputSingle(params, { gasLimit: 300000, gasPrice: ethers.utils.parseUnits('1000', 'gwei') });
        console.log(`Tx sent: ${tx.hash}`);
        await tx.wait();
        console.log('✅ Swap Complete! You now hold Bridged USDC.');
    } catch (e) {
        console.error('❌ Swap Failed:', e.message);
    }
}

swapNativeToBridged();
