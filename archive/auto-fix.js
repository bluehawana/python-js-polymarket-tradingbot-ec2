require('dotenv').config();
const { ethers } = require('ethers');
const axios = require('axios');

async function autoFix() {
    console.log('🔧 Auto-Fix Tool Started...');
    console.log('⏳ Waiting for MATIC to arrive...');

    // Use specific RPC and Chain ID to avoid ENS errors
    const provider = new ethers.providers.JsonRpcProvider('https://polygon-bor.publicnode.com', 137);
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const myAddress = wallet.address;

    const nativeUSDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
    const bridgedUSDC = 'REDACTED_ROTATE_ME';
    const exchange = '0x4bFb41d5B3570DeKd026618950838055006b4d4'; // CTF Exchange

    const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    // ABI
    const abi = [
        'function approve(address spender, uint256 amount) public returns (bool)',
        'function allowance(address owner, address spender) public view returns (uint256)'
    ];

    async function sendTg(msg) {
        if (!telegramToken || !chatId) return;
        try {
            await axios.post(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {
                chat_id: chatId,
                text: msg,
                parse_mode: 'HTML'
            });
        } catch (e) { }
    }

    // Loop
    while (true) {
        try {
            const balance = await wallet.getBalance();
            const balanceEth = ethers.utils.formatEther(balance);

            if (balance.gt(ethers.utils.parseEther("0.1"))) { // Wait for at least 0.1 MATIC
                console.log(`✅ MATIC Detected: ${balanceEth} MATIC`);
                await sendTg(`✅ <b>MATIC Received!</b>\nBalance: ${balanceEth}\n\n⚙️ <i>Auto-fixing permissions...</i>`);

                // 1. Approve Native USDC
                const nativeContract = new ethers.Contract(nativeUSDC, abi, wallet);
                const allowanceN = await nativeContract.allowance(myAddress, exchange);

                if (allowanceN.lt(ethers.utils.parseUnits("1000", 6))) {
                    console.log('🔓 Approving Native USDC...');
                    const tx = await nativeContract.approve(exchange, ethers.constants.MaxUint256);
                    console.log(`   Tx: ${tx.hash}`);
                    await tx.wait();
                    console.log('   ✅ Approved!');
                } else {
                    console.log('   ✅ Native USDC already approved.');
                }

                // 2. Approve Bridged USDC (Just in case)
                const bridgedContract = new ethers.Contract(bridgedUSDC, abi, wallet);
                const allowanceB = await bridgedContract.allowance(myAddress, exchange);

                if (allowanceB.lt(ethers.utils.parseUnits("1000", 6))) {
                    console.log('🔓 Approving Bridged USDC...');
                    const tx = await bridgedContract.approve(exchange, ethers.constants.MaxUint256);
                    console.log(`   Tx: ${tx.hash}`);
                    await tx.wait();
                    console.log('   ✅ Approved!');
                }

                await sendTg(`✅ <b>Permissions Fixed!</b>\nBot is now fully operational.`);
                console.log('🎉 Done. Exiting.');
                process.exit(0);
            } else {
                process.stdout.write('.');
            }
        } catch (e) {
            console.error('Error loop:', e.message);
        }

        // Wait 10s
        await new Promise(r => setTimeout(r, 10000));
    }
}

autoFix();
