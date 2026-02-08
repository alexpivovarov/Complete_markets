<p align="center">
  <a href="https://flare.network/" target="blank"><img src="https://content.flare.network/Flare-2.svg" width="400" height="300" alt="Flare Logo" /></a>
</p>

# Flare Hardhat Starter Kit

This is a starter kit for interacting with Flare blockchain.
It provides example code for interacting with enshrined Flare protocol, and useful deployed contracts.
It also demonstrates, how the official Flare smart contract periphery [package](https://www.npmjs.com/package/@flarenetwork/flare-periphery-contracts) can be used in your projects.

## Getting started

If you are new to Hardhat please check the [Hardhat getting started doc](https://hardhat.org/hardhat-runner/docs/getting-started#overview)

1. Clone and install dependencies:

    ```console
    git clone https://github.com/flare-foundation/flare-hardhat-starter.git
    cd flare-hardhat-starter
    ```

    and then run:

    ```console
    yarn
    ```

    or

    ```console
    npm install --force
    ```

2. Set up `.env` file

    ```console
    cp .env.example .env
    ```

3. Change the `PRIVATE_KEY` in the `.env` file to yours

4. Compile the project

    ```console
    yarn hardhat compile
    ```

    or

    ```console
    npx hardhat compile
    ```

    This will compile all `.sol` files in your `/contracts` folder.
    It will also generate artifacts that will be needed for testing.
    Contracts `Imports.sol` import MockContracts and Flare related mocks, thus enabling mocking of the contracts from typescript.

5. Run Tests

    ```console
    yarn hardhat test
    ```

    or

    ```console
    npx hardhat test
    ```

6. Deploy

    Check the `hardhat.config.ts` file, where you define which networks you want to interact with.
    Flare mainnet & test network details are already added in that file.

    Make sure that you have added API Keys in the `.env` file

    ```console
    npx hardhat run scripts/tryDeployment.ts
    ```

## Repository structure

```
├── contracts: Solidity smart contracts
├── scripts: Typescript scripts that interact with the blockchain
├── test
├── hardhat.config.ts
├── package.json
├── README.md
├── tsconfig.json
└── yarn.lock
```

## Contributing

Before opening a pull request, lint and format the code.
You can do that by running the following commands.

```sh
yarn format:fix
```

```sh
yarn lint:fix
```

## Clean repository

If you want to start building your projects from a repository that is already setup to work with Flare correctly, but you do not want to keep any of the examples, these are the files you should delete:

- all files in the `contracts/` folder
- all files in the `scripts/` folder, except for the `scripts/fdcExample/Base.ts` which might come in useful

A shell command that does this is:

```sh
rm -rf contracts/* & mv scripts/fdcExample/Base.ts ./Base.ts & rm -rf scripts/* & mv ./Base.ts scripts/Base.ts
```

## Patches

This project uses `patch-package` to fix an upstream bug in `@openzeppelin/upgrades-core@1.44.2`.

**Issue:** When `ethereum-cryptography` v3.x is installed, `ethereumjs-util`'s `keccak256` returns a `Uint8Array` instead of a `Buffer`. The OpenZeppelin code calls `.toString('hex')` expecting a Buffer, but `Uint8Array.toString()` ignores the encoding argument and returns comma-separated decimals (e.g., `54,8,148,...`) instead of a hex string. This breaks contract verification and proxy detection.

**Fix:** The patch wraps `keccak256()` results with `Buffer.from()` before calling `.toString('hex')`. It's automatically applied on `yarn install` via the postinstall script.

Once OpenZeppelin releases a fix upstream, this patch can be removed.

## Resources

- [Flare Developer Hub](https://dev.flare.network/)
- [Hardhat Guides](https://dev.flare.network/fdc/guides/hardhat)
- [Hardhat Docs](https://hardhat.org/docs)

## Complete Markets - Prediction Market Platform

Complete Markets is a prediction market platform built on Flare Network, leveraging FAssets (FXRP) as collateral and FTSO price feeds for trustless market resolution.

### Architecture

**Primary System: `CompleteMarkets.sol`**

- Simple 1:1 betting with ERC20 YES/NO tokens
- FTSO-based price resolution
- FXRP collateral integration
- **Status**: Production-ready for Coston2

**Experimental: `PredictionMarket.sol`** (Future v2)

- AMM-based single-sided betting
- Cross-market swaps via `SimpleSwap.sol`
- **Status**: Localhost testing only

### How It Works

1. **Minting FXRP**: Users convert XRP → FXRP through Flare's FAssets system
2. **3-Step Confirmation Flow**:
    - ✅ Confirmation #1: Minting transaction submitted
    - ✅ Confirmation #2: Collateral reserved by agent
    - ✅ Confirmation #3: FXRP received in user wallet
3. **Create Markets**: Anyone can create prediction markets with FTSO price feeds
4. **Place Bets**: Use FXRP to bet YES or NO on price movements
5. **Resolution**: Markets resolve automatically using FTSO price data
6. **Redemption**: Winners redeem their shares for FXRP

### Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Add your PRIVATE_KEY to .env

# 3. Deploy to Coston2
npx hardhat run scripts/deploy_complete_markets.ts --network coston2

# 4. Test the system
npx hardhat run scripts/completeMarkets/test_create_market.ts --network coston2
npx hardhat run scripts/completeMarkets/test_place_bet.ts --network coston2
```

### Testing Guide

See [`TESTING_GUIDE.md`](./TESTING_GUIDE.md) for detailed testing instructions.

### Building on Flare: FAssets Experience

**What Worked Well:**

- FAsset documentation clearly explained the minting flow
- FXRP behaves like any ERC-20, making integration straightforward
- Coston2 testnet had sufficient FXRP for testing

**Challenges:**

- Finding active minting agents on testnet required Discord help
- Collateral reservation timing was initially unclear
- Simulating the full agent flow for MVP required workarounds

**Suggestions for Improvement:**

- More examples of FAssets in DeFi contexts (not just basic transfers)
- Clearer documentation on agent availability per network
- Testnet agent with guaranteed uptime for hackathons

### Developer Experience: Building on Flare

**Our Journey**

Building FUniverse on Flare was an intense and absolutely great experience! As developers new to the Flare ecosystem, we discovered both the power and the learning curve of working with on-chain data integration.

**Key Insights:**

1. **Documentation Quality**
    - Flare's documentation is almost all-encompassing, covering most use cases thoroughly
    - The comprehensive guides helped us navigate complex integrations like FAssets and FTSO
    - Clear examples made it easier to understand the protocol's capabilities

2. **Discovery of Possibilities**
    - The more we built, the more we understood how many new Web3 combinations are possible
    - On-chain data integration via FTSO and FDC opens up entirely new DeFi primitives
    - Real-time price feeds enable trustless prediction markets without oracles
    - The combination of FAssets + FTSO creates unique cross-chain opportunities

3. **Working with AI Assistance**
    - AI tools are not yet well-familiar with Flare's ecosystem in general
    - You need to provide broad context for AI to understand Flare-specific concepts
    - Always double-check AI suggestions to ensure they align with Flare's architecture
    - The learning curve is worth it - Flare's unique features enable novel applications

4. **Technical Challenges**
    - **Smart Account Integration**: Took time to understand the flow and payment detection
    - **FTSO Price Precision**: Getting current prices had initial imprecisions
    - **Learning Curve**: As newcomers to Flare, some challenges were due to our own inexperience
    - **Real-Time Updates**: Implementing live FTSO price feeds required understanding the contract interfaces

5. **What We Loved**
    - The ability to build truly decentralized prediction markets with on-chain price resolution
    - FAssets providing real cross-chain value (XRP) on Flare
    - FTSO enabling trustless price data without external oracles
    - The supportive Flare community and responsive developer relations

**Lessons Learned:**

- Start with the official documentation and examples
- Test thoroughly on Coston2 before mainnet deployment
- FTSO price feeds are powerful but require understanding of decimals and timing
- Smart Accounts add complexity but enable powerful UX improvements
- The Flare ecosystem is still evolving - be prepared to adapt

**For Future Builders:**

If you're new to Flare like we were, embrace the learning process. The unique features (FAssets, FTSO, FDC) enable applications that simply aren't possible on other chains. Take time to understand the architecture, test extensively, and don't hesitate to ask the community for help.

The experience was challenging, educational, and ultimately rewarding. We built something that leverages Flare's unique capabilities in ways we couldn't have imagined when we started!

### Deployed Contracts (Coston2)

See `scripts/completeMarkets/deploys.ts` for current deployment addresses.
