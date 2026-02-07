// Contract Addresses (Coston2 Testnet)
// Update these after deployment
export const CONTRACTS = {
    PREDICTION_MARKET:
        process.env.NEXT_PUBLIC_PREDICTION_MARKET_ADDRESS || "0x0000000000000000000000000000000000000000",
    MOCK_FXRP: process.env.NEXT_PUBLIC_MOCK_FXRP_ADDRESS || "0x0000000000000000000000000000000000000000",
    MOCK_FTSO: process.env.NEXT_PUBLIC_MOCK_FTSO_ADDRESS || "0x0000000000000000000000000000000000000000",
} as const;

// PredictionMarket ABI (key functions)
export const PREDICTION_MARKET_ABI = [
    // Read Functions
    {
        inputs: [{ name: "user", type: "address" }],
        name: "getMyPosition",
        outputs: [
            { name: "yes", type: "uint256" },
            { name: "no", type: "uint256" },
        ],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "symbol",
        outputs: [{ name: "", type: "string" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "targetPrice",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "expiration",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "resolved",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "outcome",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "address" }],
        name: "yesBalances",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "address" }],
        name: "noBalances",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    // Write Functions
    {
        inputs: [{ name: "amount", type: "uint256" }],
        name: "mintPairs",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "amount", type: "uint256" }],
        name: "redeemPairs",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "isYes", type: "bool" },
            { name: "investmentAmount", type: "uint256" },
            { name: "minOutcomeTokens", type: "uint256" },
        ],
        name: "buy",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "isYes", type: "bool" },
            { name: "amountToSell", type: "uint256" },
            { name: "minCollateralOut", type: "uint256" },
        ],
        name: "sell",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "amount", type: "uint256" }],
        name: "addLiquidity",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [],
        name: "resolveValues",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [],
        name: "claim",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    // Events
    {
        anonymous: false,
        inputs: [
            { indexed: false, name: "symbol", type: "string" },
            { indexed: false, name: "targetPrice", type: "uint256" },
            { indexed: false, name: "expiration", type: "uint256" },
        ],
        name: "MarketCreated",
        type: "event",
    },
    {
        anonymous: false,
        inputs: [
            { indexed: false, name: "outcome", type: "bool" },
            { indexed: false, name: "price", type: "uint256" },
        ],
        name: "MarketResolved",
        type: "event",
    },
] as const;

// ERC20 ABI (for FXRP token)
export const ERC20_ABI = [
    {
        inputs: [{ name: "account", type: "address" }],
        name: "balanceOf",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [
            { name: "spender", type: "address" },
            { name: "amount", type: "uint256" },
        ],
        name: "approve",
        outputs: [{ name: "", type: "bool" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
        ],
        name: "allowance",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "decimals",
        outputs: [{ name: "", type: "uint8" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "symbol",
        outputs: [{ name: "", type: "string" }],
        stateMutability: "view",
        type: "function",
    },
] as const;
