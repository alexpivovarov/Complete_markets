'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import Link from 'next/link';

export default function Navbar() {
    return (
        <nav className="navbar bg-base-100/80 backdrop-blur-md fixed top-0 z-50 border-b border-base-300">
            <div className="navbar-start">
                <Link href="/" className="flex items-center gap-2 px-2">
                    <span className="text-2xl font-bold text-gray-900 tracking-tight">
                        FUniverse
                    </span>
                </Link>
            </div>

            <div className="navbar-center hidden md:flex">
                <ul className="menu menu-horizontal px-1 gap-2">
                    <li>
                        <Link href="/markets" className="font-medium">
                            Markets
                        </Link>
                    </li>
                    <li>
                        <Link href="/mint" className="font-medium">
                            Mint FXRP
                        </Link>
                    </li>
                    <li>
                        <Link href="/portfolio" className="font-medium">
                            Portfolio
                        </Link>
                    </li>
                </ul>
            </div>

            <div className="navbar-end">
                <ConnectButton.Custom>
                    {({
                        account,
                        chain,
                        openAccountModal,
                        openChainModal,
                        openConnectModal,
                        mounted,
                    }) => {
                        const ready = mounted;
                        const connected = ready && account && chain;

                        return (
                            <div
                                {...(!ready && {
                                    'aria-hidden': true,
                                    style: {
                                        opacity: 0,
                                        pointerEvents: 'none',
                                        userSelect: 'none',
                                    },
                                })}
                            >
                                {(() => {
                                    if (!connected) {
                                        return (
                                            <button
                                                onClick={openConnectModal}
                                                className="btn btn-primary btn-sm rounded-full px-6"
                                            >
                                                Connect
                                            </button>
                                        );
                                    }

                                    if (chain.unsupported) {
                                        return (
                                            <button
                                                onClick={openChainModal}
                                                className="btn btn-error btn-sm rounded-full"
                                            >
                                                Wrong Network
                                            </button>
                                        );
                                    }

                                    return (
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={openChainModal}
                                                className="btn btn-ghost btn-sm"
                                            >
                                                {chain.name}
                                            </button>
                                            <button
                                                onClick={openAccountModal}
                                                className="btn btn-outline btn-sm rounded-full border-secondary/50"
                                            >
                                                {account.displayName}
                                            </button>
                                        </div>
                                    );
                                })()}
                            </div>
                        );
                    }}
                </ConnectButton.Custom>
            </div>
        </nav>
    );
}
