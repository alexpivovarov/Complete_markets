// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SimpleSwap
 * @notice The "Multiverse" - swap outcome tokens across different prediction markets
 * 
 * EXAMPLE: You bet NO on "BTC hits $100k" but now think ETH and BTC move together.
 * You can swap your NO_BTC tokens → NO_ETH tokens to reposition!
 */

interface IPredictionMarket {
    function burnSharesFor(address user, uint256 amount, bool isYes) external;
    function mintSharesFor(address user, uint256 amount, bool isYes) external;
    function getMyPosition(address user) external view returns (uint256 yes, uint256 no);
    function collateralToken() external view returns (address);
}

contract SimpleSwap {
    IPredictionMarket public immutable marketBTC;
    IPredictionMarket public immutable marketETH;
    
    // Both markets must use same collateral (FXRP)
    constructor(address _marketBTC, address _marketETH) {
        marketBTC = IPredictionMarket(_marketBTC);
        marketETH = IPredictionMarket(_marketETH);
        
        require(
            marketBTC.collateralToken() == marketETH.collateralToken(),
            "Markets must use same collateral"
        );
    }
    
    event MultiverseSwap(
        address indexed user,
        string fromMarket,
        string toMarket,
        bool isYesToken,
        uint256 amount
    );
    
    /**
     * @notice Swap NO tokens: BTC market → ETH market
     * @dev This is the core "multiverse" innovation!
     */
    function swapNoFromBTCtoETH(uint256 amount) external {
        // Check user has enough NO shares in BTC market
        (, uint256 userNoBTC) = marketBTC.getMyPosition(msg.sender);
        require(userNoBTC >= amount, "Insufficient NO_BTC shares");
        
        // Burn NO shares from BTC market
        marketBTC.burnSharesFor(msg.sender, amount, false);
        
        // Mint equivalent NO shares in ETH market
        marketETH.mintSharesFor(msg.sender, amount, false);
        
        emit MultiverseSwap(msg.sender, "BTC", "ETH", false, amount);
    }
    
    /**
     * @notice Swap NO tokens: ETH market → BTC market
     */
    function swapNoFromETHtoBTC(uint256 amount) external {
        (, uint256 userNoETH) = marketETH.getMyPosition(msg.sender);
        require(userNoETH >= amount, "Insufficient NO_ETH shares");
        
        marketETH.burnSharesFor(msg.sender, amount, false);
        marketBTC.mintSharesFor(msg.sender, amount, false);
        
        emit MultiverseSwap(msg.sender, "ETH", "BTC", false, amount);
    }
    
    /**
     * @notice Swap YES tokens: BTC → ETH
     */
    function swapYesFromBTCtoETH(uint256 amount) external {
        (uint256 userYesBTC, ) = marketBTC.getMyPosition(msg.sender);
        require(userYesBTC >= amount, "Insufficient YES_BTC shares");
        
        marketBTC.burnSharesFor(msg.sender, amount, true);
        marketETH.mintSharesFor(msg.sender, amount, true);
        
        emit MultiverseSwap(msg.sender, "BTC", "ETH", true, amount);
    }
    
    /**
     * @notice Swap YES tokens: ETH → BTC
     */
    function swapYesFromETHtoBTC(uint256 amount) external {
        (uint256 userYesETH, ) = marketETH.getMyPosition(msg.sender);
        require(userYesETH >= amount, "Insufficient YES_ETH shares");
        
        marketETH.burnSharesFor(msg.sender, amount, true);
        marketBTC.mintSharesFor(msg.sender, amount, true);
        
        emit MultiverseSwap(msg.sender, "ETH", "BTC", true, amount);
    }
    
    /**
     * @notice View function: what swaps can user make?
     */
    function getUserSwapOptions(address user) external view returns (
        uint256 noBTC,
        uint256 yesBTC,
        uint256 noETH,
        uint256 yesETH
    ) {
        (yesBTC, noBTC) = marketBTC.getMyPosition(user);
        (yesETH, noETH) = marketETH.getMyPosition(user);
    }
}
