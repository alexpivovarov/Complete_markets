# Prediction Market Contracts (Experimental - v2)

## Overview

This directory contains an **experimental AMM-based prediction market system** for future development. These contracts are **not deployed to production** but represent advanced features planned for v2.

## Contracts

### `PredictionMarket.sol`

**Status**: ✅ Tested on localhost, 🔄 Experimental for Coston2

**Features**:

- AMM-based single-sided betting (constant product formula: x\*y=k)
- Buy and sell functions with dynamic pricing
- Liquidity pools for each market
- 0.3% swap fee

**Architecture**:

- Internal balance tracking (no separate ERC20 tokens)
- `addLiquidity()` - Seed AMM pools
- `buy()` - Purchase outcome tokens using collateral
- `sell()` - Sell outcome tokens back for collateral
- `mintPairs()` / `redeemPairs()` - Maintain solvency

**Testing**:

```bash
# Start local node
npx hardhat node

# Deploy (localhost only)
npx hardhat run scripts/deploy_fassets.ts --network localhost

# Test in console
npx hardhat console --network localhost
```

**Test Results** (Localhost):

- ✅ Liquidity addition works
- ✅ Buy function: 100 FXRP → 190 YES tokens
- ✅ Sell function: 95 YES → 43 FXRP recovered
- ✅ AMM pricing curve functional

### `MockERC20.sol`

Mock ERC20 token for localhost testing (replaces FXRP on local network).

### `MockFTSO.sol`

Mock FTSO price feed for localhost testing.

## Why AMM?

**Advantages over 1:1 betting**:

1. **Single-sided exposure** - Users don't need to find counterparties
2. **Dynamic pricing** - Prices reflect supply/demand
3. **Liquidity provision** - Market makers can earn fees
4. **Cross-market swaps** - Enables correlation trading (via `SimpleSwap.sol`)

**Challenges**:

1. More complex to implement and audit
2. Requires initial liquidity
3. Slippage on large trades
4. Gas costs higher than simple betting

## Integration with SimpleSwap

The AMM system enables cross-market token swaps:

```solidity
// User holds NO_BTC tokens, wants to swap to NO_ETH
SimpleSwap.swapNoFromBTCtoETH(amount);
```

This creates a "multiverse" of correlated prediction markets.

## Future Work (v2)

- [ ] Deploy to Coston2 testnet
- [ ] Replace MockFTSO with real FTSO integration
- [ ] Add liquidity mining incentives
- [ ] Implement cross-market swaps on testnet
- [ ] Build frontend for AMM trading
- [ ] Audit smart contracts

## Current Production System

For the **current production deployment**, see:

- `contracts/CompleteMarkets.sol` - Simple 1:1 betting system
- `scripts/completeMarkets/` - Production test scripts
- `TESTING_GUIDE.md` - Production testing instructions

## Development Notes

**Solidity Version**: `^0.8.25` (updated to match project standard)

**Key Learnings**:

- AMM sell function requires careful token splitting logic
- Must swap half, keep half to maintain YES+NO pairs for burning
- Slippage protection essential for user experience

## Questions?

See the main README for architecture overview and deployment strategy.
