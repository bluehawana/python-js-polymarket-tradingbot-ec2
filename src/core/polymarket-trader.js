require('dotenv').config();
const { Wallet, Contract, utils } = require('ethers');
const { ClobClient } = require('@polymarket/clob-client');

/**
 * Polymarket Auto Trader
 * Automated trading bot for Polymarket using Clawdbot for decision-making
 */

class PolymarketTrader {
  constructor() {
    this.wallet = null;
    this.client = null;
    this.client = null;
    this.apiKey = process.env.POLYMARKET_API_KEY ? process.env.POLYMARKET_API_KEY.trim() : undefined;
    this.apiSecret = process.env.POLYMARKET_API_SECRET ? process.env.POLYMARKET_API_SECRET.trim() : undefined;
    this.apiPassphrase = process.env.POLYMARKET_API_PASSPHRASE ? process.env.POLYMARKET_API_PASSPHRASE.trim() : undefined;
    this.privateKey = process.env.PRIVATE_KEY ? process.env.PRIVATE_KEY.trim() : undefined;
    this.chainId = parseInt(process.env.CHAIN_ID || '137'); // Polygon mainnet

    console.log('Configs:', {
      apiKey: this.apiKey ? 'Set' : 'Missing',
      apiSecret: this.apiSecret ? 'Set' : 'Missing',
      passphrase: this.apiPassphrase ? 'Set' : 'Missing'
    });
  }

  async initialize() {
    console.log('Initializing Polymarket Trader...');

    if (!this.privateKey) {
      throw new Error('PRIVATE_KEY not found in environment variables');
    }

    // Create wallet from private key
    this.wallet = new Wallet(this.privateKey);

    console.log(`Wallet address: ${this.wallet.address}`);

    console.log(`Wallet address: ${this.wallet.address}`);

    // Initialize CLOB client
    this.client = new ClobClient(
      'https://clob.polymarket.com',
      this.chainId,
      this.wallet,
      {
        key: this.apiKey,        // Map apiKey -> key
        secret: this.apiSecret,  // Map apiSecret -> secret
        passphrase: this.apiPassphrase // Map apiPassphrase -> passphrase
      },
      process.env.POLYMARKET_PROXY_ADDRESS ? 1 : 0, // 1 = POLY_PROXY (Magic/standard)
      process.env.POLYMARKET_PROXY_ADDRESS // funderAddress (Optional Proxy)
    );

    if (process.env.POLYMARKET_PROXY_ADDRESS) {
      console.log(`Using Proxy Address: ${process.env.POLYMARKET_PROXY_ADDRESS} (SigType: 1)`);
    }

    console.log('Polymarket Trader initialized successfully');
  }

  async getUSDCBalance() {
    try {
      const usdcAddress = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359'; // Native USDC
      const abi = ['function balanceOf(address) view returns (uint256)'];
      const contract = new Contract(usdcAddress, abi, this.wallet);
      const bal = await contract.balanceOf(this.wallet.address);
      return parseFloat(utils.formatUnits(bal, 6));
    } catch (e) {
      return 0;
    }
  }

  async getMarkets(limit = 10) {
    try {
      const response = await this.client.getMarkets({ limit });

      // Handle different response formats
      let markets;
      if (Array.isArray(response)) {
        markets = response;
      } else if (response && Array.isArray(response.data)) {
        markets = response.data;
      } else if (response && Array.isArray(response.markets)) {
        markets = response.markets;
      } else if (response && typeof response === 'object') {
        // Try to extract array from object
        const keys = Object.keys(response);
        for (const key of keys) {
          if (Array.isArray(response[key])) {
            markets = response[key];
            break;
          }
        }
      }

      if (!markets || !Array.isArray(markets)) {
        console.error('getMarkets could not extract array from response:', typeof response);
        return [];
      }

      console.log(`Found ${markets.length} markets`);
      return markets;
    } catch (error) {
      console.error('Error fetching markets:', error.message);
      // Return empty array instead of throwing to prevent bot crashes
      return [];
    }
  }

  async getMarketDetails(conditionId) {
    try {
      const market = await this.client.getMarket(conditionId);
      return market;
    } catch (error) {
      console.error(`Error fetching market ${conditionId}:`, error);
      throw error;
    }
  }

  async getOrderBook(tokenId) {
    try {
      const orderBook = await this.client.getOrderBook(tokenId);
      return orderBook;
    } catch (error) {
      console.error(`Error fetching order book for ${tokenId}:`, error);
      throw error;
    }
  }

  async placeBuyOrder(tokenId, price, size) {
    try {
      console.log(`Placing BUY order: ${size} @ $${price} for token ${tokenId}`);

      const order = await this.client.createOrder({
        tokenID: tokenId,
        price: price.toString(),
        size: size.toString(),
        side: 'BUY',
        feeRateBps: '0'
      });

      console.log('Order placed successfully:', order);
      return order;
    } catch (error) {
      console.error('Error placing buy order:', error);
      throw error;
    }
  }

  async placeSellOrder(tokenId, price, size) {
    try {
      console.log(`Placing SELL order: ${size} @ $${price} for token ${tokenId}`);

      const order = await this.client.createOrder({
        tokenID: tokenId,
        price: price.toString(),
        size: size.toString(),
        side: 'SELL',
        feeRateBps: '0'
      });

      console.log('Order placed successfully:', order);
      return order;
    } catch (error) {
      console.error('Error placing sell order:', error);
      throw error;
    }
  }

  /**
   * Place a limit order using the official Polymarket API
   * Based on: https://docs.polymarket.com/quickstart/first-order
   */
  async placeLimitOrder({ tokenId, side, price, size }) {
    try {
      console.log(`📝 Placing ${side} limit order: ${size} shares @ $${price}`);

      const orderParams = {
        tokenID: tokenId,
        price: parseFloat(price).toFixed(2), // Ensure format "0.00"
        size: parseFloat(size).toFixed(2),   // Ensure format "0.00"
        side: side.toUpperCase() === 'BUY' ? 'BUY' : 'SELL',
        feeRateBps: 1000, // API required logic
        expiration: 0
      };

      console.log(`   📝 Order params:`, JSON.stringify(orderParams));

      // Use createAndPostOrder directly - simpler and standard
      console.log(`   📝 Order params:`, JSON.stringify(orderParams));

      const response = await this.client.createAndPostOrder(
        {
          tokenID: tokenId,
          price: parseFloat(price),
          size: parseFloat(size),
          side: side.toUpperCase() === 'BUY' ? 'BUY' : 'SELL',
          feeRateBps: 1000 // Required by API
        },
        {
          tickSize: 0.01, // Manually specify
          negRisk: false // Default
        }
      );

      console.log(`✅ Order POSTED: ID ${response.orderID}, Status: ${response.status}`);
      return response;

    } catch (error) {
      console.error('❌ Error placing limit order:', error.message);
      throw error;
    }
  }

  async getBalance() {
    try {
      const balance = await this.client.getBalance();
      console.log('Balance:', balance);
      return balance;
    } catch (error) {
      console.error('Error fetching balance:', error);
      throw error;
    }
  }

  async getOpenOrders() {
    try {
      // For now, return empty array - can implement proper API call later
      // The Polymarket client might not have this method, need to check docs
      return [];
    } catch (error) {
      console.error('Error fetching open orders:', error);
      return [];
    }
  }

  async cancelOrder(orderId) {
    try {
      console.log(`Cancelling order ${orderId}...`);
      const result = await this.client.cancelOrder(orderId);
      console.log('Order cancelled successfully');
      return result;
    } catch (error) {
      console.error(`Error cancelling order ${orderId}:`, error);
      throw error;
    }
  }

  async cancelAllOrders() {
    try {
      console.log('Cancelling all open orders...');
      const result = await this.client.cancelAllOrders();
      console.log('All orders cancelled successfully');
      return result;
    } catch (error) {
      console.error('Error cancelling all orders:', error);
      throw error;
    }
  }

  // Trading strategy methods
  async analyzeMarket(market) {
    // This will be called by Clawdbot to analyze market conditions
    const orderBook = await this.getOrderBook(market.tokenId);

    return {
      market: market,
      bestBid: orderBook.bids[0]?.price || 0,
      bestAsk: orderBook.asks[0]?.price || 0,
      spread: (orderBook.asks[0]?.price || 0) - (orderBook.bids[0]?.price || 0),
      bidVolume: orderBook.bids.reduce((sum, bid) => sum + parseFloat(bid.size), 0),
      askVolume: orderBook.asks.reduce((sum, ask) => sum + parseFloat(ask.size), 0)
    };
  }

  async executeStrategy(decision) {
    // Execute trading decision from Clawdbot
    const { action, tokenId, price, size } = decision;

    switch (action) {
      case 'BUY':
        return await this.placeBuyOrder(tokenId, price, size);
      case 'SELL':
        return await this.placeSellOrder(tokenId, price, size);
      case 'CANCEL':
        return await this.cancelAllOrders();
      default:
        console.log('No action taken');
        return null;
    }
  }
}

// Main execution
async function main() {
  const trader = new PolymarketTrader();

  try {
    await trader.initialize();

    // Check balance
    await trader.getBalance();

    // Get active markets
    const markets = await trader.getMarkets(5);
    console.log('\nActive Markets:');
    markets.forEach((market, i) => {
      console.log(`${i + 1}. ${market.question}`);
      console.log(`   Condition ID: ${market.conditionId}`);
    });

    // Get open orders
    await trader.getOpenOrders();

  } catch (error) {
    console.error('Error in main execution:', error);
    process.exit(1);
  }
}

// Export for use in other modules
module.exports = { PolymarketTrader };

// Run if called directly
if (require.main === module) {
  main();
}
