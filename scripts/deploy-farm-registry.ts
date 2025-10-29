import { mkdirSync, writeFileSync } from "fs";
import { ethers } from "hardhat";
import { join } from "path";

/*
 Deploy script for FarmDataRegistry contract.

 This script will:
 1. Deploy FarmDataRegistry contract
 2. Save deployment data to JSON file

 Usage example:
   npx hardhat run scripts/deploy-farm-registry.ts --network pioneZero
*/

async function main() {
  const [deployer] = await ethers.getSigners();
  const deployerAddr = deployer.address;

  console.log("Deploying FarmDataRegistry contract...");
  console.log("Deployer:", deployerAddr);

  console.log("\n1. Deploying FarmDataRegistry contract...");

  const FarmRegistry = await ethers.getContractFactory("FarmDataRegistry");
  const farmRegistry = await FarmRegistry.deploy();
  await farmRegistry.waitForDeployment();

  const farmRegistryAddress = await farmRegistry.getAddress();
  console.log("FarmDataRegistry deployed at:", farmRegistryAddress);

  console.log("\n3. Saving deployment data to JSON file...");

  const deploymentData = {
    network: "pioneZero",
    timestamp: new Date().toISOString(),
    deployer: deployerAddr,
    contracts: {
      farmDataRegistry: farmRegistryAddress,
    },
    usage: {
      oracleFunctions: [
        "recordSensorData",
        "recordAIResult",
        "recordControlEvent",
        "recordOffchainData",
      ],
      ownerFunctions: [
        "setOracleAddress",
        "registerDevice",
        "setDeviceStatus",
        "requestThresholdsChange",
        "executeThresholdsChange",
      ],
      viewFunctions: [
        "getLatestSensorReading",
        "getLatestAIResult",
        "getSensorDataByTimeRange",
        "getAIResultsByTimeRange",
        "getDevice",
        "getAllDeviceIds",
        "getThresholds",
      ],
    },
  };

  // Create deployments directory if it doesn't exist
  const deploymentsDir = join(process.cwd(), "deployments");
  try {
    mkdirSync(deploymentsDir, { recursive: true });
  } catch (e) {
    // Directory already exists
  }

  const fileName = `farm-registry-deployment-${Date.now()}.json`;
  const filePath = join(deploymentsDir, fileName);

  writeFileSync(filePath, JSON.stringify(deploymentData, null, 2));
  console.log(`Deployment data saved to: ${filePath}`);

  // Also save a latest.json for easy access
  const latestPath = join(deploymentsDir, "latest-farm-registry.json");
  writeFileSync(latestPath, JSON.stringify(deploymentData, null, 2));
  console.log(`Latest deployment saved to: ${latestPath}`);

  console.log("\n📄 Deployment Data Summary:");
  console.log("==========================");
  console.log(`FarmDataRegistry: ${farmRegistryAddress}`);
  console.log(`Deployer: ${deployerAddr}`);
  console.log(`\nFiles created:`);
  console.log(`- ${filePath}`);
  console.log(`- ${latestPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
