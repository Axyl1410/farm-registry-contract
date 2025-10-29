import { ethers } from "hardhat";

/*
 Test script for FarmDataRegistry contract on Pione Zero Chain.

 Usage example:
   npx hardhat run scripts/test-farm-registry.ts --network pioneZero
*/

async function main() {
  const [owner] = await ethers.getSigners();
  const oracle = owner; // Use same account for testing

  console.log("🧪 Testing FarmDataRegistry contract...");
  console.log("Owner:", owner.address);
  console.log("Oracle:", oracle.address);

  // Deploy contract
  console.log("\n1. Deploying FarmDataRegistry contract...");
  const FarmRegistry = await ethers.getContractFactory("FarmDataRegistry");
  const farmRegistry = await FarmRegistry.deploy();
  await farmRegistry.waitForDeployment();
  const farmRegistryAddress = await farmRegistry.getAddress();
  console.log("✅ FarmDataRegistry deployed at:", farmRegistryAddress);

  // Set oracle address
  console.log("\n2. Setting oracle address...");
  await farmRegistry.setOracleAddress(oracle.address);
  console.log("✅ Oracle address set");

  // Test sensor data recording
  console.log("\n3. Testing sensor data recording...");
  await farmRegistry.connect(oracle).recordSensorData(
    2500n,
    6000n,
    4000n,
    1000n,
    650n,
    100n // temp, humidity, soil, light, ph, ec
  );
  console.log("✅ Sensor data recorded");

  // Test AI result recording
  console.log("\n4. Testing AI result recording...");
  await farmRegistry
    .connect(oracle)
    .recordAIResult("DiseaseDetection", "Healthy crops detected", 95);
  console.log("✅ AI result recorded");

  // Test control event recording
  console.log("\n5. Testing control event recording...");
  await farmRegistry
    .connect(oracle)
    .recordControlEvent("WaterPump_01", "ON", "Manual activation");
  console.log("✅ Control event recorded");

  // Test offchain data recording
  console.log("\n6. Testing offchain data recording...");
  await farmRegistry
    .connect(oracle)
    .recordOffchainData("CropImage", "QmTestHash123");
  console.log("✅ Offchain data recorded");

  // Test device registration
  console.log("\n7. Testing device registration...");
  await farmRegistry.registerDevice("WaterPump_01", "Field A", "WaterPump");
  console.log("✅ Device registered");

  // Get latest data
  console.log("\n8. Retrieving latest data...");
  const latestSensor = await farmRegistry.getLatestSensorReading();
  const latestAI = await farmRegistry.getLatestAIResult();
  const latestControl = await farmRegistry.getLatestControlEvent();
  const latestOffchain = await farmRegistry.getLatestOffchainData();

  console.log("📊 Latest Sensor Data:");
  console.log(`   Temperature: ${Number(latestSensor.temperature) / 100}°C`);
  console.log(`   Humidity: ${Number(latestSensor.humidity) / 100}%`);
  console.log(`   Soil Moisture: ${Number(latestSensor.soilMoisture) / 100}%`);

  console.log("🤖 Latest AI Result:");
  console.log(`   Type: ${latestAI.resultType}`);
  console.log(`   Message: ${latestAI.message}`);
  console.log(`   Confidence: ${latestAI.confidence}%`);

  console.log("🎛️ Latest Control Event:");
  console.log(`   Device: ${latestControl.actuatorId}`);
  console.log(`   Action: ${latestControl.action}`);
  console.log(`   Reason: ${latestControl.reason}`);

  console.log("📁 Latest Offchain Data:");
  console.log(`   Type: ${latestOffchain.dataType}`);
  console.log(`   Hash: ${latestOffchain.dataHash}`);

  // Test pagination
  console.log("\n9. Testing pagination...");
  const sensorCount = await farmRegistry.getSensorReadingCount();
  const aiCount = await farmRegistry.getAIResultCount();
  const controlCount = await farmRegistry.getControlEventCount();
  const offchainCount = await farmRegistry.getOffchainDataCount();

  console.log(`📈 Data Counts:`);
  console.log(`   Sensor Readings: ${sensorCount}`);
  console.log(`   AI Results: ${aiCount}`);
  console.log(`   Control Events: ${controlCount}`);
  console.log(`   Offchain Data: ${offchainCount}`);

  console.log("\n🎉 All tests completed successfully!");
  console.log(`\n📋 Contract Information:`);
  console.log(`   FarmDataRegistry: ${farmRegistryAddress}`);
  console.log(
    `   Explorer: https://zeroscan.org/address/${farmRegistryAddress}`
  );
  console.log(`   Network: Pione Zero Chain (Chain ID: 5080)`);
}

main().catch((e) => {
  console.error("❌ Test failed:", e);
  process.exit(1);
});
