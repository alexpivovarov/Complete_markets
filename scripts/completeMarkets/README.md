# Complete Markets Testing Guide

This guide walks you through testing the Complete Markets contract on Coston2 testnet.

## Prerequisites

1. **FXRP Tokens**: You need FXRP (FAsset XRP) to use as collateral
    - Get FXRP by minting from XRP using the FAssets system
    - See `scripts/fassets/` for minting scripts

2. **C2FLR for Gas**: Make sure you have C2FLR for transaction fees
    - Get from: https://coston2-faucet.towolabs.com/

3. **Environment Setup**: Your `.env` file should have:
    ```env
    PRIVATE_KEY=0x...
    FXRP_TOKEN_ADDRESS=0x5905Dc2Bb8c8580b89635c2eC2C54A3C5A80B106
    ```

## Step-by-Step Testing

### Step 1: Deploy the Contract

```bash
npx hardhat run scripts/deploy_complete_markets.ts --network coston2
```

This will:

- Deploy CompleteMarkets contract
- Verify on explorer
- Save addresses to `scripts/completeMarkets/deploys.ts`

**Expected Output:**

```
✅ CompleteMarkets deployed to: 0x...
📝 Deployed addresses saved to scripts/completeMarkets/deploys.ts
```

### Step 2: Create a Market

```bash
npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2
```

This creates a prediction market:

- Description: "Will XRP price be > $0.60 in 24 hours?"
- Uses XRP/USD FTSO feed
- Resolves in 24 hours

**Expected Output:**

```
🎉 Market created successfully!
   Market ID: 0
   Yes Token: 0x...
   No Token: 0x...
```

**Save the Market ID** - you'll need it for the next steps!

### Step 3: Place a Bet

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2
```

Replace `0` with your actual market ID.

This will:

- Check your FXRP balance
- Approve FXRP spending
- Place a YES bet with 1 FXRP collateral
- Mint YES tokens to your wallet

**Expected Output:**

```
💰 FXRP Balance: 100.0
🎲 Placing bet: YES, 1.0 FXRP
✅ Bet placed successfully!
   YES Shares: 1.0
```

### Step 4: Resolve the Market

**Wait until resolution time passes**, then:

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_resolve_market.ts --network coston2
```

This will:

- Get current XRP price from FTSO
- Compare to target price ($0.60)
- Resolve market (YES wins if price >= $0.60)

**Expected Output:**

```
🔍 Current Price: $0.65
   Target Price: $0.60
🎉 Market resolved!
   Outcome: YES won ✅
```

### Step 5: Redeem Winning Shares

After resolution, winners can redeem:

```bash
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_redeem.ts --network coston2
```

## Testing Multiple Features

### Test with Different Assets

You can create markets for different assets by changing the feed ID:

- **XRP/USD**: `0x015852505f55534400000000000000000000000000`
- **BTC/USD**: `0x014254432f55534400000000000000000000000000`
- **ETH/USD**: `0x014554482f55534400000000000000000000000000`

### Test Both Sides

Place bets on both YES and NO to test the full system:

1. Place YES bet: `test_place_bet.ts` (set `isYes = true`)
2. Place NO bet: Modify script to set `isYes = false`

### Test Market Resolution

- Create a market with short resolution time (e.g., 1 hour)
- Place bets on both sides
- Wait for resolution time
- Resolve and verify outcome

## Troubleshooting

### "No FXRP balance"

- Mint FXRP using FAssets scripts
- Check you're using the correct FXRP address

### "Market does not exist"

- Make sure you're using the correct Market ID
- Check the contract was deployed correctly

### "Resolution time not reached"

- Wait until the resolution timestamp
- Or create a new market with shorter resolution time

### Transaction Fails

- Check you have enough C2FLR for gas
- Verify FXRP approval was successful
- Check market hasn't already been resolved

## Next Steps

After testing basic functionality:

1. Integrate with Smart Accounts for XRPL-triggered bets
2. Add AMM for Yes/No token trading
3. Implement the "multiverse" swap feature
4. Add frontend integration
