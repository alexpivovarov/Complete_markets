# Complete Markets - Deployment Checklist

## Pre-Deployment

- [x] Fix Solidity version inconsistencies
- [ ] Verify `.env` has Coston2 PRIVATE_KEY
- [ ] Confirm you have C2FLR for gas (https://coston2-faucet.towolabs.com/)
- [ ] Confirm you have FXRP for testing

## Deploy CompleteMarkets.sol

```bash
npx hardhat run scripts/deploy_complete_markets.ts --network coston2
```

**Expected Output:**

```
✅ CompleteMarkets deployed to: 0x...
📝 Deployed addresses saved to scripts/completeMarkets/deploys.ts
```

## Test on Coston2

### 1. Create Market

```bash
npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2
```

Save the Market ID from output!

### 2. Place Bet

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2
```

### 3. Resolve Market (after resolution time)

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_resolve_market.ts --network coston2
```

## Verify Deployment

- [ ] Contract verified on Coston2 explorer
- [ ] Market creation works
- [ ] Bet placement works
- [ ] FTSO price resolution works
- [ ] Share redemption works

## Frontend Integration

- [ ] Update contract addresses in frontend
- [ ] Test wallet connection
- [ ] Test create market from UI
- [ ] Test place bet from UI

## Demo Preparation

- [ ] Record demo video
- [ ] Prepare screenshots
- [ ] Update documentation
- [ ] Test end-to-end flow

## Resources

- Coston2 Explorer: https://coston2-explorer.flare.network
- Coston2 Faucet: https://coston2-faucet.towolabs.com/
- Testing Guide: `TESTING_GUIDE.md`
