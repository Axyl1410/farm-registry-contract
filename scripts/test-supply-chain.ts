import { ethers } from "hardhat";

/*
 Test script for ProductSupplyChain contract on Pione Zero Chain.

 Usage example:
   npx hardhat run scripts/test-supply-chain.ts --network pioneZero
*/

async function main() {
  const [owner] = await ethers.getSigners();
  const writer = owner; // Use same account for testing

  console.log("🧪 Testing ProductSupplyChain contract...");
  console.log("Owner:", owner.address);
  console.log("Writer:", writer.address);

  // Deploy contract
  console.log("\n1. Deploying ProductSupplyChain contract...");
  const SupplyChain = await ethers.getContractFactory("ProductSupplyChain");
  const supplyChain = await SupplyChain.deploy();
  await supplyChain.waitForDeployment();
  const supplyChainAddress = await supplyChain.getAddress();
  console.log("✅ ProductSupplyChain deployed at:", supplyChainAddress);

  // Set writer address
  console.log("\n2. Setting writer address...");
  await supplyChain.setWriter(writer.address, true);
  console.log("✅ Writer address set");

  // Register product batch
  console.log("\n3. Registering product batch...");
  await supplyChain
    .connect(writer)
    .registerBatch("BATCH001", 1700000000n, "Mekong Delta");
  console.log("✅ Product batch registered with ID: 1");

  // Record step transactions
  console.log("\n4. Recording supply chain steps...");

  // Farm step
  await supplyChain
    .connect(writer)
    .recordStepTransaction(
      1n,
      0,
      "Harvested",
      "Field A1",
      "Quality check completed"
    );
  console.log("✅ Farm step recorded");

  // Factory step
  await supplyChain
    .connect(writer)
    .recordStepTransaction(
      1n,
      1,
      "Processed",
      "Factory B",
      "Washed and packaged"
    );
  console.log("✅ Factory step recorded");

  // Warehouse step
  await supplyChain
    .connect(writer)
    .recordStepTransaction(
      1n,
      2,
      "Stored",
      "Warehouse C",
      "Cold storage at 4°C"
    );
  console.log("✅ Warehouse step recorded");

  // Store step
  await supplyChain
    .connect(writer)
    .recordStepTransaction(1n, 3, "Delivered", "Store D", "Ready for sale");
  console.log("✅ Store step recorded");

  // Add certifications
  console.log("\n5. Adding certifications...");

  await supplyChain
    .connect(writer)
    .addCertification(
      1n,
      "VietGAP",
      "VietGAP Certification Body",
      "VG2024001",
      1700000000n,
      "QmHashVietGAP123"
    );
  console.log("✅ VietGAP certification added");

  await supplyChain
    .connect(writer)
    .addCertification(
      1n,
      "Organic",
      "Organic Certification Org",
      "ORG2024001",
      1700000000n,
      "QmHashOrganic456"
    );
  console.log("✅ Organic certification added");

  await supplyChain
    .connect(writer)
    .addCertification(
      1n,
      "GlobalGAP",
      "GlobalGAP International",
      "GG2024001",
      1700000000n,
      "QmHashGlobalGAP789"
    );
  console.log("✅ GlobalGAP certification added");

  // Link sensor timestamps
  console.log("\n6. Linking sensor timestamps...");

  await supplyChain.connect(writer).linkSensorTimestamp(1n, 1700000000n);
  console.log("✅ Sensor timestamp linked");

  await supplyChain.connect(writer).linkSensorTimestamp(1n, 1700001000n);
  console.log("✅ Additional sensor timestamp linked");

  // Retrieve and display data
  console.log("\n7. Retrieving batch information...");

  const batch = await supplyChain.getBatch(1n);
  console.log("📦 Batch Information:");
  console.log(`   Product Code: ${batch.productCode}`);
  console.log(
    `   Harvest Date: ${new Date(
      Number(batch.harvestDate) * 1000
    ).toLocaleString()}`
  );
  console.log(`   Region: ${batch.region}`);
  console.log(`   Creator: ${batch.creator}`);
  console.log(
    `   Created At: ${new Date(
      Number(batch.createdAt) * 1000
    ).toLocaleString()}`
  );

  const txCount = await supplyChain.getBatchTransactionCount(1n);
  console.log(`\n📋 Transaction Count: ${txCount}`);

  const transactions = await supplyChain.getBatchTransactions(1n);
  console.log("🔄 Supply Chain Steps:");
  transactions.forEach((tx, index) => {
    const stepNames = ["Farm", "Factory", "Warehouse", "Store"];
    console.log(
      `   ${index + 1}. ${stepNames[Number(tx.step)]}: ${tx.action} at ${
        tx.location
      }`
    );
    console.log(`      Actor: ${tx.actor}`);
    console.log(`      Note: ${tx.note}`);
  });

  const certifications = await supplyChain.getBatchCertifications(1n);
  console.log("\n🏆 Certifications:");
  certifications.forEach((cert, index) => {
    console.log(`   ${index + 1}. ${cert.certType} by ${cert.issuer}`);
    console.log(`      Certificate ID: ${cert.certId}`);
    console.log(`      Evidence Hash: ${cert.evidenceHash}`);
  });

  const sensorTimestamps = await supplyChain.getBatchSensorTimestamps(1n);
  console.log("\n📡 Linked Sensor Timestamps:");
  sensorTimestamps.forEach((timestamp, index) => {
    console.log(
      `   ${index + 1}. ${new Date(Number(timestamp) * 1000).toLocaleString()}`
    );
  });

  const totalBatches = await supplyChain.getBatchCount();
  console.log(`\n📊 Total Batches: ${totalBatches}`);

  console.log("\n🎉 All tests completed successfully!");
  console.log(`\n📋 Contract Information:`);
  console.log(`   ProductSupplyChain: ${supplyChainAddress}`);
  console.log(
    `   Explorer: https://zeroscan.org/address/${supplyChainAddress}`
  );
  console.log(`   Network: Pione Zero Chain (Chain ID: 5080)`);
}

main().catch((e) => {
  console.error("❌ Test failed:", e);
  process.exit(1);
});
