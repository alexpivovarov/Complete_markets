# SimpleSwap Contract (Experimental - v2)

## Overview

`SimpleSwap.sol` enables cross-market token swaps for the AMM prediction market system. This is an **experimental feature** for future development.

## Status

- ✅ Implemented and tested on localhost
- 🔄 Not deployed to Coston2 (requires AMM system)
- 📋 Planned for v2

## What is SimpleSwap?

SimpleSwap allows users to swap outcome tokens between different prediction markets, enabling correlation trading strategies.

### Example Use Case

```
Scenario: User thinks BTC and ETH prices are correlated

1. User bets NO on "BTC hits $100k" → receives NO_BTC tokens
2. BTC price starts rising, user changes mind
3. User swaps NO_BTC → NO_ETH using SimpleSwap
4. Now betting on ETH instead, without exiting position
```

## How It Works

```solidity
// Swap NO tokens from BTC market to ETH market
SimpleSwap.swapNoFromBTCtoETH(amount);

// Swap YES tokens from BTC market to ETH market
SimpleSwap.swapYesFromBTCtoETH(amount);

// And vice versa...
```

**Mechanism**:

1. Burns tokens in source market (e.g., NO_BTC)
2. Mints equivalent tokens in target market (e.g., NO_ETH)
3. Emits `MultiverseSwap` event

## Requirements

SimpleSwap requires:

- Both markets use same collateral (FXRP)
- Both markets implement `IPredictionMarket` interface
- Markets support `burnSharesFor()` and `mintSharesFor()`

## Integration with AMM

SimpleSwap works with `PredictionMarket.sol` (AMM system):

- `contracts/prediction/PredictionMarket.sol` - AMM betting
- `contracts/fassets/SimpleSwap.sol` - Cross-market swaps

**Not compatible** with `CompleteMarkets.sol` (simple 1:1 betting).

## Deployment

### Localhost Testing

```bash
# Deploy via deploy_fassets.ts
npx hardhat run scripts/deploy_fassets.ts --network localhost
```

### Future Coston2 Deployment

1. Deploy PredictionMarket contracts for multiple assets
2. Deploy SimpleSwap with market addresses
3. Grant swap permissions to SimpleSwap contract

## Future Enhancements (v2)

- [ ] Support for more than 2 markets
- [ ] Swap fees to incentivize liquidity
- [ ] Partial swaps with slippage protection
- [ ] Frontend UI for swap interface
- [ ] Analytics dashboard for correlation trading

## Current Production System

For **current production**, use:

- `contracts/CompleteMarkets.sol` - Simple betting without swaps
- See `TESTING_GUIDE.md` for production testing

## Questions?

See `contracts/prediction/README.md` for AMM system overview.
