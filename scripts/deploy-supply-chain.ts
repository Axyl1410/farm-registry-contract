import { mkdirSync, writeFileSync } from "fs";
import { network } from "hardhat";
import { join } from "path";

/*
 Deploy script for ProductSupplyChain contract.

 Usage example:
   npx hardhat run scripts/deploy-supply-chain.ts --network local
*/

async function main() {
  const { viem } = await network.connect();
  const wallets = await viem.getWalletClients();
  if (wallets.length === 0) throw new Error("No wallet clients available");

  const deployer = wallets[0];
  const deployerAddr = deployer.account.address;

  console.log("Deploying ProductSupplyChain contract...");
  console.log("Deployer:", deployerAddr);

  const supplyChain = await viem.deployContract("ProductSupplyChain", []);
  console.log("ProductSupplyChain deployed at:", supplyChain.address);

  const deploymentsDir = join(process.cwd(), "deployments");
  try {
    mkdirSync(deploymentsDir, { recursive: true });
  } catch {}

  const deploymentData = {
    network: "localSource",
    timestamp: new Date().toISOString(),
    deployer: deployerAddr,
    contracts: {
      productSupplyChain: supplyChain.address,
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


