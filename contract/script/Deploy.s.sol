// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Script.sol";
import "../src/CreatorNFT.sol";
import "../src/CreatorScoreOracle.sol";
import "../src/SocialStakeVault.sol";
import "../src/LendingPool.sol";
import "../src/SSTKToken.sol";

/// @notice Deploy SocialStake to Polkadot Hub TestNet
///
/// Usage:
///   source .env
///   forge script script/Deploy.s.sol \
///     --chain polkadot-testnet \
///     --rpc-url https://eth-rpc-testnet.polkadot.io \
///     --private-key $PRIVATE_KEY \
///     --broadcast
///
/// Verify (Blockscout):
///   forge verify-contract <ADDRESS> src/CreatorNFT.sol:CreatorNFT \
///     --chain polkadot-testnet

contract Deploy is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);

        console.log("Deployer:", deployer);
        console.log("Chain: Polkadot Hub TestNet (420420417)");

        vm.startBroadcast(pk);

        // 1. CreatorNFT
        CreatorNFT nft = new CreatorNFT();
        console.log("CreatorNFT         :", address(nft));

        // 2. Oracle
        CreatorScoreOracle oracle = new CreatorScoreOracle(deployer);
        console.log("CreatorScoreOracle :", address(oracle));

        // 3. Vault (use deployer as treasury for now)
        // NOTE: Replace address(0) with your USDC/stablecoin address on Polkadot Hub TestNet
        SocialStakeVault vault = new SocialStakeVault(
            address(0), // USDC — update after deploying or finding testnet stablecoin
            address(nft),
            address(oracle),
            deployer     // treasury
        );
        console.log("SocialStakeVault   :", address(vault));

        // 4. LendingPool
        LendingPool pool = new LendingPool(address(0)); // same USDC address
        console.log("LendingPool        :", address(pool));

        // 5. Governance token
        SSTKToken sstk = new SSTKToken();
        console.log("SSTKToken          :", address(sstk));

        // 6. Wire contracts
        nft.setVault(address(vault));
        oracle.setVault(address(vault));
        vault.setLendingPool(address(pool));
        pool.setVault(address(vault));

        vm.stopBroadcast();

        console.log("");
        console.log("=== DEPLOYMENT COMPLETE ===");
        console.log("Network: Polkadot Hub TestNet");
        console.log("Explorer: https://blockscout-testnet.polkadot.io");
        console.log("");
        console.log("Next: Copy addresses into backend/.env and frontend/.env.local");
    }
}
