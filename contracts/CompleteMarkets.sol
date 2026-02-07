// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { TestFtsoV2Interface } from "@flarenetwork/flare-periphery-contracts/coston2/TestFtsoV2Interface.sol";
import { ContractRegistry } from "@flarenetwork/flare-periphery-contracts/coston2/ContractRegistry.sol";

/**
 * @title CompleteMarkets
 * @notice Prediction market platform using FAssets as collateral and FTSO for price resolution
 * @dev V1: XRP → FXRP → Bet on price movements → Yes/No tokens
 */
contract CompleteMarkets {
    // FXRP token (FAsset) used as collateral
    IERC20 public immutable collateralToken;

    // FTSO feed IDs for different assets
    bytes21 public constant XRP_USD_FEED_ID = 0x015852505f55534400000000000000000000000000; // "XRP/USD"
    bytes21 public constant BTC_USD_FEED_ID = 0x014254432f55534400000000000000000000000000; // "BTC/USD"
    bytes21 public constant ETH_USD_FEED_ID = 0x014554482f55534400000000000000000000000000; // "ETH/USD"

    // Market structure
    struct Market {
        uint256 marketId;
        string description; // e.g., "Will XRP price be > $0.60 in 24 hours?"
        bytes21 feedId; // FTSO feed ID for the asset
        uint256 targetPrice; // Target price in USD (scaled to 18 decimals)
        uint256 resolutionTime; // Timestamp when market resolves
        bool isResolved;
        bool outcome; // true = Yes won, false = No won
        uint256 totalYesCollateral;
        uint256 totalNoCollateral;
        address creator;
    }

    // Yes/No token contracts for each market
    struct MarketTokens {
        address yesToken;
        address noToken;
    }

    mapping(uint256 => Market) public markets;
    mapping(uint256 => MarketTokens) public marketTokens;
    uint256 public marketCount;

    // User positions
    mapping(address => mapping(uint256 => uint256)) public yesShares; // user => marketId => shares
    mapping(address => mapping(uint256 => uint256)) public noShares; // user => marketId => shares

    // Events
    event MarketCreated(
        uint256 indexed marketId,
        address indexed creator,
        string description,
        bytes21 feedId,
        uint256 targetPrice,
        uint256 resolutionTime
    );
    event BetPlaced(
        uint256 indexed marketId,
        address indexed user,
        bool isYes,
        uint256 collateralAmount,
        uint256 shares
    );
    event MarketResolved(uint256 indexed marketId, bool outcome, uint256 finalPrice);
    event SharesRedeemed(
        uint256 indexed marketId,
        address indexed user,
        bool isYes,
        uint256 shares,
        uint256 collateralAmount
    );

    constructor(address _collateralToken) {
        collateralToken = IERC20(_collateralToken);
    }

    /**
     * @notice Create a new prediction market
     * @param description Market description
     * @param feedId FTSO feed ID (e.g., XRP_USD_FEED_ID)
     * @param targetPrice Target price in USD (scaled to 18 decimals, e.g., 0.6e18 for $0.60)
     * @param resolutionTime Unix timestamp when market resolves
     */
    function createMarket(
        string memory description,
        bytes21 feedId,
        uint256 targetPrice,
        uint256 resolutionTime
    ) external returns (uint256 marketId) {
        require(resolutionTime > block.timestamp, "Resolution time must be in future");
        require(targetPrice > 0, "Target price must be > 0");

        marketId = marketCount++;
        markets[marketId] = Market({
            marketId: marketId,
            description: description,
            feedId: feedId,
            targetPrice: targetPrice,
            resolutionTime: resolutionTime,
            isResolved: false,
            outcome: false,
            totalYesCollateral: 0,
            totalNoCollateral: 0,
            creator: msg.sender
        });

        // Deploy Yes and No token contracts for this market
        YesNoToken yesToken = new YesNoToken(
            string(abi.encodePacked("YES-", description)),
            string(abi.encodePacked("YES-", description))
        );
        YesNoToken noToken = new YesNoToken(
            string(abi.encodePacked("NO-", description)),
            string(abi.encodePacked("NO-", description))
        );

        marketTokens[marketId] = MarketTokens({ yesToken: address(yesToken), noToken: address(noToken) });

        emit MarketCreated(marketId, msg.sender, description, feedId, targetPrice, resolutionTime);
        return marketId;
    }

    /**
     * @notice Place a bet on a market
     * @param marketId Market ID to bet on
     * @param isYes true for Yes bet, false for No bet
     * @param collateralAmount Amount of FXRP to use as collateral
     */
    function placeBet(uint256 marketId, bool isYes, uint256 collateralAmount) external {
        Market storage market = markets[marketId];
        require(market.marketId == marketId, "Market does not exist");
        require(!market.isResolved, "Market already resolved");
        require(block.timestamp < market.resolutionTime, "Market resolution time passed");
        require(collateralAmount > 0, "Collateral amount must be > 0");

        // Transfer FXRP collateral from user
        require(
            collateralToken.transferFrom(msg.sender, address(this), collateralAmount),
            "Collateral transfer failed"
        );

        // Calculate shares (1:1 for now, can add AMM later)
        uint256 shares = collateralAmount;

        // Mint Yes or No tokens
        YesNoToken token = isYes
            ? YesNoToken(marketTokens[marketId].yesToken)
            : YesNoToken(marketTokens[marketId].noToken);

        token.mint(msg.sender, shares);

        // Update market state
        if (isYes) {
            market.totalYesCollateral += collateralAmount;
            yesShares[msg.sender][marketId] += shares;
        } else {
            market.totalNoCollateral += collateralAmount;
            noShares[msg.sender][marketId] += shares;
        }

        emit BetPlaced(marketId, msg.sender, isYes, collateralAmount, shares);
    }

    /**
     * @notice Resolve a market using FTSO price feed
     * @param marketId Market ID to resolve
     */
    function resolveMarket(uint256 marketId) external {
        Market storage market = markets[marketId];
        require(market.marketId == marketId, "Market does not exist");
        require(!market.isResolved, "Market already resolved");
        require(block.timestamp >= market.resolutionTime, "Resolution time not reached");

        // Get current price from FTSO
        TestFtsoV2Interface ftsoV2 = ContractRegistry.getTestFtsoV2();
        (uint256 priceValue, int8 priceDecimals, ) = ftsoV2.getFeedById(market.feedId);

        // Convert price to 18 decimals for comparison
        uint256 currentPrice = _normalizePrice(priceValue, priceDecimals);

        // Determine outcome: true if current price >= target price
        market.outcome = currentPrice >= market.targetPrice;
        market.isResolved = true;

        emit MarketResolved(marketId, market.outcome, currentPrice);
    }

    /**
     * @notice Redeem winning shares for collateral
     * @param marketId Market ID
     * @param shares Amount of shares to redeem
     */
    function redeemShares(uint256 marketId, uint256 shares) external {
        Market storage market = markets[marketId];
        require(market.isResolved, "Market not resolved yet");

        bool isYes = market.outcome;
        YesNoToken token = isYes
            ? YesNoToken(marketTokens[marketId].yesToken)
            : YesNoToken(marketTokens[marketId].noToken);

        // Check user has enough shares
        require(token.balanceOf(msg.sender) >= shares, "Insufficient shares");

        // Calculate collateral to return (proportional to winning side's collateral)
        uint256 winningCollateral = isYes ? market.totalYesCollateral : market.totalNoCollateral;
        uint256 collateralAmount = (shares * winningCollateral) /
            (isYes ? market.totalYesCollateral : market.totalNoCollateral);

        // Burn shares
        token.burnFrom(msg.sender, shares);

        // Transfer collateral back
        require(collateralToken.transfer(msg.sender, collateralAmount), "Collateral transfer failed");

        emit SharesRedeemed(marketId, msg.sender, isYes, shares, collateralAmount);
    }

    /**
     * @notice Get current price from FTSO for a feed
     * @param feedId FTSO feed ID
     * @return price Price normalized to 18 decimals
     */
    function getCurrentPrice(bytes21 feedId) external view returns (uint256 price) {
        TestFtsoV2Interface ftsoV2 = ContractRegistry.getTestFtsoV2();
        (uint256 priceValue, int8 priceDecimals, ) = ftsoV2.getFeedById(feedId);
        return _normalizePrice(priceValue, priceDecimals);
    }

    /**
     * @notice Normalize price to 18 decimals
     * @param value Price value from FTSO
     * @param decimals FTSO decimal modifier
     * @return normalizedPrice Price in 18 decimals
     */
    function _normalizePrice(uint256 value, int8 decimals) internal pure returns (uint256 normalizedPrice) {
        if (decimals == 0) {
            return value * 1e18;
        } else if (decimals > 0) {
            return value * (10 ** (18 + uint8(decimals)));
        } else {
            // decimals < 0, need to divide
            return (value * 1e18) / (10 ** uint8(-decimals));
        }
    }
}

/**
 * @title YesNoToken
 * @notice ERC20 token representing Yes or No shares in a market
 */
contract YesNoToken is ERC20 {
    address public minter; // Only CompleteMarkets can mint

    constructor(string memory name, string memory symbol) ERC20(name, symbol) {
        minter = msg.sender;
    }

    modifier onlyMinter() {
        require(msg.sender == minter, "Only minter can call");
        _;
    }

    function mint(address to, uint256 amount) external onlyMinter {
        _mint(to, amount);
    }

    function burnFrom(address from, uint256 amount) external onlyMinter {
        _burn(from, amount);
    }
}
