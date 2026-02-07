// Contract Addresses (Coston2 Testnet)
// Update these after deployment
export const CONTRACTS = {
    COMPLETE_MARKETS:
        process.env.NEXT_PUBLIC_COMPLETE_MARKETS_ADDRESS || "0x0000000000000000000000000000000000000000",
    FXRP: process.env.NEXT_PUBLIC_FXRP_ADDRESS || "0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106",
} as const;

// API Base URL
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

// CompleteMarkets ABI (key functions)
export const COMPLETE_MARKETS_ABI = [
    // Read Functions
    {
        inputs: [],
        name: "marketCount",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "uint256" }],
        name: "markets",
        outputs: [
            { name: "marketId", type: "uint256" },
            { name: "description", type: "string" },
            { name: "feedId", type: "bytes21" },
            { name: "targetPrice", type: "uint256" },
            { name: "resolutionTime", type: "uint256" },
            { name: "isResolved", type: "bool" },
            { name: "outcome", type: "bool" },
            { name: "totalYesCollateral", type: "uint256" },
            { name: "totalNoCollateral", type: "uint256" },
            { name: "creator", type: "address" },
        ],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "uint256" }],
        name: "marketTokens",
        outputs: [
            { name: "yesToken", type: "address" },
            { name: "noToken", type: "address" },
        ],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [
            { name: "", type: "address" },
            { name: "", type: "uint256" },
        ],
        name: "yesShares",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [
            { name: "", type: "address" },
            { name: "", type: "uint256" },
        ],
        name: "noShares",
        outputs: [{ name: "", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [{ name: "", type: "bytes21" }],
        name: "getCurrentPrice",
        outputs: [{ name: "price", type: "uint256" }],
        stateMutability: "view",
        type: "function",
    },
    {
        inputs: [],
        name: "collateralToken",
        outputs: [{ name: "", type: "address" }],
        stateMutability: "view",
        type: "function",
    },
    // Write Functions
    {
        inputs: [
            { name: "description", type: "string" },
            { name: "feedId", type: "bytes21" },
            { name: "targetPrice", type: "uint256" },
            { name: "resolutionTime", type: "uint256" },
        ],
        name: "createMarket",
        outputs: [{ name: "marketId", type: "uint256" }],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "marketId", type: "uint256" },
            { name: "isYes", type: "bool" },
            { name: "collateralAmount", type: "uint256" },
        ],
        name: "placeBet",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [{ name: "marketId", type: "uint256" }],
        name: "resolveMarket",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    {
        inputs: [
            { name: "marketId", type: "uint256" },
            { name: "shares", type: "uint256" },
        ],
        name: "redeemShares",
        outputs: [],
        stateMutability: "nonpayable",
        type: "function",
    },
    // Events
    {
        anonymous: false,
        inputs: [
            { indexed: true, name: "marketId", type: "uint256" },
            { indexed: true, name: "creator", type: "address" },
            { indexed: false, name: "description", type: "string" },
            { indexed: false, name: "feedId", type: "bytes21" },
            { indexed: false, name: "targetPrice", type: "uint256" },
            { indexed: false, name: "resolutionTime", type: "uint256" },
        ],
        name: "MarketCreated",
        type: "event",
    },
    {
        anonymous: false,
        inputs: [
            { indexed: true, name: "marketId", type: "uint256" },
            { indexed: true, name: "user", type: "address" },
            { indexed: false, name: "isYes", type: "bool" },
            { indexed: false, name: "collateralAmount", type: "uint256" },
            { indexed: false, name: "shares", type: "uint256" },
        ],
        name: "BetPlaced",
        type: "event",
    },
    {
        anonymous: false,
        inputs: [
            { indexed: true, name: "marketId", type: "uint256" },
            { indexed: false, name: "outcome", type: "bool" },
            { indexed: false, name: "finalPrice", type: "uint256" },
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
