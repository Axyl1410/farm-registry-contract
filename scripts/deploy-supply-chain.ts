import { mkdirSync, writeFileSync } from "fs";
import { ethers } from "hardhat";
import { join } from "path";

/*
 Deploy script for ProductSupplyChain contract.

 Usage example:
   npx hardhat run scripts/deploy-supply-chain.ts --network pioneZero
*/

async function main() {
  const [deployer] = await ethers.getSigners();
  const deployerAddr = deployer.address;

  console.log("Deploying ProductSupplyChain contract...");
  console.log("Deployer:", deployerAddr);

  const SupplyChain = await ethers.getContractFactory("ProductSupplyChain");
  const supplyChain = await SupplyChain.deploy();
  await supplyChain.waitForDeployment();

  const supplyChainAddress = await supplyChain.getAddress();
  console.log("ProductSupplyChain deployed at:", supplyChainAddress);

  const deploymentsDir = join(process.cwd(), "deployments");
  try {
    mkdirSync(deploymentsDir, { recursive: true });
  } catch {}

  const deploymentData = {
    network: "pioneZero",
    timestamp: new Date().toISOString(),
    deployer: deployerAddr,
    contracts: {
      productSupplyChain: supplyChainAddress,
    },
    usage: {
      writerFunctions: [
        "registerBatch",
        "recordStepTransaction",
        "addCertification",
        "linkSensorTimestamp",
        "setWriter",
      ],
      viewFunctions: [
        "getBatch",
        "getBatchTransactions",
        "getBatchCertifications",
        "getBatchSensorTimestamps",
        "getAllBatchIds",
        "getBatchCount",
      ],
    },
  };

  const fileName = `supply-chain-deployment-${Date.now()}.json`;
  const filePath = join(deploymentsDir, fileName);
  writeFileSync(filePath, JSON.stringify(deploymentData, null, 2));

  const latestPath = join(deploymentsDir, "latest-supply-chain.json");
  writeFileSync(latestPath, JSON.stringify(deploymentData, null, 2));
  console.log(`Deployment data saved to: ${filePath}`);
  console.log(`Latest deployment saved to: ${latestPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
