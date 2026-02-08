// Quick test script to verify CoinGecko API is working
import { getRealWorldBTCPrice } from './services/ftsoPriceCollector.js';

async function test() {
    try {
        console.log('Testing CoinGecko API...');
        const price = await getRealWorldBTCPrice();
        console.log(`✓ Success! Current BTC price: $${price.toFixed(2)}`);
        process.exit(0);
    } catch (error) {
        console.error('✗ Failed:', error.message);
        process.exit(1);
    }
}

test();

