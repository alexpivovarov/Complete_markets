"use client";

import PlasmaBackground from "@/components/PlasmaBackground";
import Link from "next/link";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount } from "wagmi";

export default function Home() {
    const { openConnectModal } = useConnectModal();
    const { isConnected } = useAccount();

    return (
        <div className="min-h-screen relative overflow-hidden bg-white">
            <div className="absolute inset-0 z-0">
                <PlasmaBackground />
            </div>

            {/* Hero Section */}
            <div className="min-h-screen flex flex-col items-center justify-center relative z-10">
                <h1 className="text-9xl font-black tracking-tighter text-secondary font-[family-name:var(--font-space-grotesk)]">
                    F<span className="text-primary">Universe</span>
                </h1>
                <p className="text-2xl mt-6 font-light text-black">Prediction Markets on Flare Network</p>
                <p className="text-lg mt-4 text-black max-w-2xl text-center leading-relaxed">
                    Bet on price movements using FXRP collateral. <br />
                    Trustless resolution via FTSO price feeds.
                </p>
                <div className="flex gap-4 mt-16">
                    <Link
                        href="/markets"
                        className="btn btn-primary btn-lg rounded-full px-8 min-w-[200px] shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all"
                    >
                        Browse Markets
                    </Link>
                    {!isConnected ? (
                        <button
                            onClick={openConnectModal}
                            className="btn btn-outline btn-lg rounded-full px-8 min-w-[200px] border-secondary/70 text-secondary hover:bg-secondary/10 transition-all"
                        >
                            Connect
                        </button>
                    ) : (
                        <Link
                            href="/portfolio"
                            className="btn btn-outline btn-lg rounded-full px-8 min-w-[200px] border-secondary/70 text-secondary hover:bg-secondary/10 transition-all"
                        >
                            Portfolio
                        </Link>
                    )}
                </div>
            </div>

            {/* Features Section - Clean Cards */}
            <div className="py-24 px-4 bg-base-200">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-16">
                        <h2 className="text-3xl font-bold text-secondary mb-4">How It Works</h2>
                        <div className="h-1 w-20 bg-primary mx-auto rounded-full"></div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8">
                        <div className="card bg-base-100 shadow-sm hover:shadow-md transition-shadow duration-300 border border-base-300/50">
                            <div className="card-body items-center text-center p-10">
                                <h3 className="card-title text-xl mb-3">Get FXRP</h3>
                                <p className="text-gray-500 leading-relaxed">
                                    Convert XRP to FXRP trustlessly using Flare&apos;s FAssets system.
                                </p>
                            </div>
                        </div>

                        <div className="card bg-base-100 shadow-sm hover:shadow-md transition-shadow duration-300 border border-base-300/50">
                            <div className="card-body items-center text-center p-10">
                                <h3 className="card-title text-xl mb-3">Place Bets</h3>
                                <p className="text-gray-500 leading-relaxed">
                                    Use FXRP collateral to take positions on asset price movements.
                                </p>
                            </div>
                        </div>

                        <div className="card bg-base-100 shadow-sm hover:shadow-md transition-shadow duration-300 border border-base-300/50">
                            <div className="card-body items-center text-center p-10">
                                <h3 className="card-title text-xl mb-3">Auto Resolution</h3>
                                <p className="text-gray-500 leading-relaxed">
                                    Markets resolve automatically via decentralized FTSO price feeds.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <footer className="footer footer-center p-10 bg-base-100 text-base-content border-t border-base-300">
                <aside>
                    <div className="font-black text-3xl text-secondary tracking-tighter font-[family-name:var(--font-space-grotesk)]">
                        F<span className="text-primary">Universe</span>
                    </div>
                    <p className="text-gray-500 mt-2">Powered by Flare Network</p>
                    <p className="text-sm text-gray-400 mt-4">Built for Flare Hackathon 2026</p>
                </aside>
            </footer>
        </div>
    );
}
