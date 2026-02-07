"use client";

import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { http } from "wagmi";

// Coston2 Testnet (Flare's testnet)
export const coston2 = {
    id: 114,
    name: "Coston2",
    nativeCurrency: {
        decimals: 18,
        name: "Coston2 Flare",
        symbol: "C2FLR",
    },
    rpcUrls: {
        default: { http: ["https://coston2-api.flare.network/ext/C/rpc"] },
    },
    blockExplorers: {
        default: { name: "Coston2 Explorer", url: "https://coston2-explorer.flare.network" },
    },
    testnet: true,
} as const;

export const config = getDefaultConfig({
    appName: "FUniverse",
    projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "demo",
    chains: [coston2],
    transports: {
        [coston2.id]: http(),
    },
    ssr: true,
});
