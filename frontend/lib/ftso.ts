import { ethers } from "ethers";

// FtsoV2 address for Coston2 testnet
const FTSOV2_ADDRESS = "0x3d893C53D9e8056135C26C8c638B76C8b60Df726";
const RPC_URL = "https://coston2-api.flare.network/ext/C/rpc";

// Feed IDs for different assets
export const FEED_IDS: Record<string, string> = {
    FLR: "0x01464c522f55534400000000000000000000000000", // FLR/USD
    BTC: "0x014254432f55534400000000000000000000000000", // BTC/USD
    ETH: "0x014554482f55534400000000000000000000000000", // ETH/USD
    XRP: "0x015852502f55534400000000000000000000000000", // XRP/USD
};

// Minimal ABI for FtsoV2Interface
const FTSOV2_ABI = [
    {
        inputs: [
            {
                internalType: "bytes21[]",
                name: "feedIds",
                type: "bytes21[]",
            },
        ],
        name: "getFeedsById",
        outputs: [
            {
                internalType: "uint256[]",
                name: "",
                type: "uint256[]",
            },
            {
                internalType: "int8[]",
                name: "",
                type: "int8[]",
            },
            {
                internalType: "uint64",
                name: "",
                type: "uint64",
            },
        ],
        stateMutability: "view",
        type: "function",
    },
];

export interface FTSOPrice {
    value: number;
    decimals: number;
    timestamp: number;
}

/**
 * Fetch current FTSO price for a given asset
 */
export async function fetchFTSOPrice(assetSymbol: string): Promise<FTSOPrice | null> {
    try {
        const feedId = FEED_IDS[assetSymbol];
        if (!feedId) {
            console.error(`No feed ID found for ${assetSymbol}`);
            return null;
        }

        const provider = new ethers.JsonRpcProvider(RPC_URL);
        const ftsov2 = new ethers.Contract(FTSOV2_ADDRESS, FTSOV2_ABI, provider);

        const res = await ftsov2.getFeedsById([feedId]);

        const values = res[0]; // uint256[] - price values
        const decimals = res[1]; // int8[] - decimal places
        const timestamp = res[2]; // uint64 - timestamp

        if (values.length === 0) {
            return null;
        }

        const value = Number(values[0]) / Math.pow(10, Number(decimals[0]));

        return {
            value,
            decimals: Number(decimals[0]),
            timestamp: Number(timestamp) * 1000, // Convert to milliseconds
        };
    } catch (error) {
        console.error("Error fetching FTSO price:", error);
        return null;
    }
}

/**
 * Fetch historical FTSO prices by polling at intervals
 * Note: FTSOv2 updates every ~1.8 seconds, but we'll sample at longer intervals for the chart
 */
export async function fetchFTSOPriceHistory(
    assetSymbol: string,
    hoursBack: number = 24
): Promise<{ timestamp: number; price: number }[]> {
    try {
        // For now, we'll fetch the current price and generate historical data
        // In production, you would store historical prices in a database
        const currentPrice = await fetchFTSOPrice(assetSymbol);

        if (!currentPrice) {
            return [];
        }

        // Generate mock historical data based on current price
        // In production, replace this with actual historical data from your backend
        const now = Date.now();
        const data: { timestamp: number; price: number }[] = [];
        const intervalMs = (hoursBack * 60 * 60 * 1000) / 30; // 30 data points

        for (let i = 30; i >= 0; i--) {
            const timestamp = now - i * intervalMs;
            // Add some realistic variation (±5%)
            const variation = (Math.random() - 0.5) * currentPrice.value * 0.1;
            data.push({
                timestamp,
                price: currentPrice.value + variation,
            });
        }

        // Add current price as the last point
        data[data.length - 1] = {
            timestamp: currentPrice.timestamp,
            price: currentPrice.value,
        };

        return data;
    } catch (error) {
        console.error("Error fetching FTSO price history:", error);
        return [];
    }
}
