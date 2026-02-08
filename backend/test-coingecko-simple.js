// Simple test script to verify CoinGecko API is working
// This doesn't require database dependencies

async function getRealWorldBTCPrice() {
    try {
        const response = await fetch(
            "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=false",
            {
                method: "GET",
                headers: {
                    Accept: "application/json",
                },
            }
        );

        if (!response.ok) {
            throw new Error(`CoinGecko API returned ${response.status}`);
        }

        const data = await response.json();
        const price = data.bitcoin?.usd;

        if (!price || price === 0) {
            throw new Error("Invalid price data from CoinGecko");
        }

        return price;
    } catch (error) {
        console.error("Error fetching real-world price:", error.message);
        throw error;
    }
}

async function test() {
    try {
        console.log("Testing CoinGecko API...");
        const price = await getRealWorldBTCPrice();
        console.log(`✓ Success! Current BTC price: $${price.toFixed(2)}`);
        console.log(`  Expected: ~$69,559.46`);
        console.log(`  Difference: $${Math.abs(price - 69559.46).toFixed(2)}`);
        process.exit(0);
    } catch (error) {
        console.error("✗ Failed:", error.message);
        process.exit(1);
    }
}

test();
