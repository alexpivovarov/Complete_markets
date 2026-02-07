# Complete Markets Testing Order

## Feature #1: XRP → FXRP Conversion (Test This First!)

This is the **FIRST feature** of your app. You need FXRP before you can test betting.

### Quick Test Commands:

```bash
# Step 1: Reserve Collateral (Confirmation #2)
npx hardhat run scripts/fassets/reserveCollateral.ts --network coston2

# Step 2: Send XRP Payment (Confirmation #1)
# Update scripts/fassets/xrpPayment.ts with your payment reference, then:
npx hardhat run scripts/fassets/xrpPayment.ts

# Step 3: Execute Minting (Confirmation #3)
# Update scripts/fassets/executeMinting.ts with your reservation ID, then:
npx hardhat run scripts/fassets/executeMinting.ts --network coston2

# Step 4: Verify You Have FXRP
npx hardhat run scripts/fassets/getFXRP.ts --network coston2
```

**Expected Result:** You'll have FXRP tokens in your Flare wallet!

---

## Feature #2: Betting on Price Movements (Test After Feature #1)

Once you have FXRP, test the betting system:

```bash
# Step 1: Deploy Complete Markets Contract
npx hardhat run scripts/deploy_complete_markets.ts --network coston2

# Step 2: Create a Market
npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2

# Step 3: Place a Bet (use FXRP from Feature #1)
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2

# Step 4: Resolve Market (after resolution time)
MARKET_ID=0 npx hardhat run scripts/completeMarkets/test_resolve_market.ts --network coston2
```

---

## Testing Checklist

- [ ] **Feature #1**: Convert XRP → FXRP (3 confirmations)
- [ ] **Feature #2**: Deploy Complete Markets contract
- [ ] **Feature #2**: Create a prediction market
- [ ] **Feature #2**: Place a bet with FXRP
- [ ] **Feature #2**: Resolve market using FTSO
- [ ] **Feature #2**: Redeem winning shares

---

## Need Help?

- See `scripts/completeMarkets/test_xrp_to_fxrp_full.ts` for detailed XRP→FXRP guide
- See `scripts/completeMarkets/README.md` for betting system guide
- See `scripts/fassets/README.md` for FAssets documentation
