# FAssets Integration Scripts

## Overview

This directory contains scripts for integrating with Flare's FAssets system, specifically for XRP → FXRP conversion.

## Production Scripts (Coston2)

### Minting FXRP

**Step 1: Reserve Collateral**

```bash
npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2
```

**Step 2: Send XRP Payment**
Update `scripts/fassets/xrpPayment.ts` with your payment reference, then run on XRPL testnet.

**Step 3: Execute Minting**

```bash
npx hardhat run scripts/fassets/executeMinting.ts --network coston2
```

### Helper Scripts

- `checkFXRPBalance.ts` - Check your FXRP balance
- `getFXRP.ts` - Get FXRP token info
- `checkConversionDetails.ts` - View conversion status
- `checkReservation.ts` - Check reservation status

## Experimental Scripts (Localhost)

### `deploy_fassets.ts`

**⚠️ Localhost Testing Only**

Deploys the experimental AMM prediction market system with mock contracts:

- MockERC20 (mock FXRP)
- MockFTSO (mock price oracle)
- PredictionMarket contracts (BTC, ETH)
- SimpleSwap (cross-market swaps)
- FAssetManager (3-step confirmation demo)

**Usage**:

```bash
# Terminal 1: Start local node
npx hardhat node

# Terminal 2: Deploy
npx hardhat run scripts/deploy_fassets.ts --network localhost
```

**Note**: This is NOT for production deployment. For Coston2, use `scripts/deploy_complete_markets.ts`.

## Contract Addresses

### Coston2 Testnet

- FXRP Token: `0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106`
- CompleteMarkets: See `scripts/completeMarkets/deploys.ts`

### Localhost (Mock)

Addresses change with each deployment. Check console output.

## Resources

- [FAssets Documentation](https://docs.flare.network/tech/fassets/)
- [Coston2 Explorer](https://coston2-explorer.flare.network)
- [Testing Guide](../TESTING_GUIDE.md)
