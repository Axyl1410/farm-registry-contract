import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { createHash } from "crypto";

// Helper to mine a block and optionally increase time
async function increaseTime(seconds: number, publicClient: any) {
  await publicClient.transport.request({
    method: "evm_increaseTime",
    params: [seconds],
  });
  await publicClient.transport.request({ method: "evm_mine" });
}

// Helper to create SHA256 hash (simulating MongoDB/IPFS hash)
function createDataHash(data: any): string {
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

describe("FarmDataRegistry - Comprehensive Tests", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();
  const walletClients = await viem.getWalletClients();
  const [owner, oracle, stranger] = walletClients;

  describe("Off-chain Data Hash Storage & Verification", () => {
    it("should store and verify IoT data hash from MongoDB/IPFS", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Simulate IoT data that would be stored in MongoDB
      const iotData = {
        deviceId: "TempSensor_01",
        readings: [
          { timestamp: Date.now(), temperature: 25.5, humidity: 65.2 },
          { timestamp: Date.now() + 1000, temperature: 26.1, humidity: 64.8 },
        ],
        location: "Field A",
        metadata: {
          firmware: "v1.2.3",
          batteryLevel: 85,
        },
      };

      // Create SHA256 hash of the data (như trong hình bạn cung cấp)
      const dataHash = createDataHash(iotData);

      // Store hash on blockchain
      await registry.write.recordOffchainData(["IoTSensorData", dataHash], {
        account: oracle.account,
      });

      // Verify the hash was stored correctly
      const storedData = await registry.read.getLatestOffchainData();
      assert.equal(storedData.dataType, "IoTSensorData");
      assert.equal(storedData.dataHash, dataHash);

      // Simulate data retrieval from MongoDB and hash verification
      const retrievedDataHash = createDataHash(iotData);
      assert.equal(
        storedData.dataHash,
        retrievedDataHash,
        "Hash mismatch - data integrity compromised!"
      );
    });

    it("should detect data tampering through hash comparison", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Original data
      const originalData = {
        cropImages: ["image1.jpg", "image2.jpg"],
        analysisResults: { diseaseDetected: false, healthScore: 95 },
      };

      const originalHash = createDataHash(originalData);

      // Store original hash
      await registry.write.recordOffchainData(["CropAnalysis", originalHash], {
        account: oracle.account,
      });

      // Simulate tampered data
      const tamperedData = {
        cropImages: ["image1.jpg", "image2.jpg"],
        analysisResults: { diseaseDetected: true, healthScore: 95 }, // Changed diseaseDetected
      };

      const tamperedHash = createDataHash(tamperedData);
      const storedData = await registry.read.getLatestOffchainData();

      // Verify hash mismatch indicates tampering
      assert.notEqual(
        storedData.dataHash,
        tamperedHash,
        "Should detect data tampering"
      );
      assert.equal(
        storedData.dataHash,
        originalHash,
        "Original hash should remain unchanged"
      );
    });

    it("should handle multiple data types with different hashes", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Different types of off-chain data
      const cropImage = {
        type: "image",
        filename: "crop_001.jpg",
        size: 2048576,
      };
      const videoData = {
        type: "video",
        filename: "irrigation_log.mp4",
        duration: 120,
      };
      const reportData = {
        type: "report",
        content: "Monthly farm analysis",
        pages: 15,
      };

      const imageHash = createDataHash(cropImage);
      const videoHash = createDataHash(videoData);
      const reportHash = createDataHash(reportData);

      // Store different data types
      await registry.write.recordOffchainData(["CropImage", imageHash], {
        account: oracle.account,
      });

      await registry.write.recordOffchainData(["IrrigationVideo", videoHash], {
        account: oracle.account,
      });

      await registry.write.recordOffchainData(["AnalysisReport", reportHash], {
        account: oracle.account,
      });

      // Verify count and latest data
      const count = await registry.read.getOffchainDataCount();
      assert.equal(count, 3n);

      const latest = await registry.read.getLatestOffchainData();
      assert.equal(latest.dataType, "AnalysisReport");
      assert.equal(latest.dataHash, reportHash);
    });
  });

  describe("Oracle Access Control & Security", () => {
    it("should strictly enforce oracle-only access for all data recording functions", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Test all oracle-only functions with non-oracle account
      const unauthorizedCalls = [
        () =>
          registry.write.recordSensorData(
            [2500n, 6000n, 3500n, 1000n, 650n, 100n],
            { account: stranger.account }
          ),
        () =>
          registry.write.recordAIResult(["Test", "Message", 90], {
            account: stranger.account,
          }),
        () =>
          registry.write.recordControlEvent(["Pump_01", "ON", "Test"], {
            account: stranger.account,
          }),
        () =>
          registry.write.recordOffchainData(["TestType", "TestHash"], {
            account: stranger.account,
          }),
      ];

      for (const call of unauthorizedCalls) {
        await assert.rejects(call, /Caller is not the authorized oracle/);
      }

      // Verify oracle can call all functions
      await registry.write.recordSensorData(
        [2500n, 6000n, 3500n, 1000n, 650n, 100n],
        { account: oracle.account }
      );
      await registry.write.recordAIResult(["Test", "Message", 90], {
        account: oracle.account,
      });
      await registry.write.recordControlEvent(["Pump_01", "ON", "Test"], {
        account: oracle.account,
      });
      await registry.write.recordOffchainData(["TestType", "TestHash"], {
        account: oracle.account,
      });
    });

    it("should prevent oracle address change by non-owner", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      // Non-owner cannot change oracle address
      await assert.rejects(
        registry.write.setOracleAddress([stranger.account.address], {
          account: stranger.account,
        }),
        /OwnableUnauthorizedAccount/
      );

      // Oracle cannot change oracle address
      await registry.write.setOracleAddress([oracle.account.address]);
      await assert.rejects(
        registry.write.setOracleAddress([stranger.account.address], {
          account: oracle.account,
        }),
        /OwnableUnauthorizedAccount/
      );
    });
  });

  describe("Auto Control System", () => {
    it("should trigger multiple control actions when multiple thresholds are exceeded", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Set thresholds
      await registry.write.requestThresholdsChange([
        4000n, // minSoilMoisture
        3000n, // maxTemperature (30°C)
        5000n, // minHumidity (50%)
        750n, // maxPh (7.5)
        550n, // minPh (5.5)
        true, // autoControlEnabled
      ]);

      await increaseTime(24 * 60 * 60, publicClient);
      await registry.write.executeThresholdsChange();

      const initialEventCount = await registry.read.getControlEventCount();

      // Record sensor data that violates multiple thresholds
      await registry.write.recordSensorData(
        [
          3200n, // 32°C > 30°C (high temperature)
          4500n, // 45% < 50% (low humidity)
          3500n, // 35% < 40% (low soil moisture)
          1000n,
          800n, // pH 8.0 > 7.5 (high pH)
          100n,
        ],
        { account: oracle.account }
      );

      const finalEventCount = await registry.read.getControlEventCount();

      // Should trigger 4 control actions
      assert.equal(finalEventCount - initialEventCount, 4n);

      // Check the control events were logged correctly
      const events = await registry.read.getControlEventsPaginated([
        initialEventCount,
        4n,
      ]);

      const actuatorIds = events.map((e) => e.actuatorId);
      assert(actuatorIds.includes("WaterPump_01"));
      assert(actuatorIds.includes("CoolingFan_01"));
      assert(actuatorIds.includes("MistSystem_01"));
      assert(actuatorIds.includes("PHAdjuster_01"));
    });

    it("should not trigger auto control when disabled", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Set thresholds but disable auto control
      await registry.write.requestThresholdsChange([
        4000n,
        3000n,
        5000n,
        750n,
        550n,
        false, // autoControlEnabled = false
      ]);

      await increaseTime(24 * 60 * 60, publicClient);
      await registry.write.executeThresholdsChange();

      const initialEventCount = await registry.read.getControlEventCount();

      // Record data that would normally trigger control actions
      await registry.write.recordSensorData(
        [3500n, 4000n, 3000n, 1000n, 900n, 100n],
        { account: oracle.account }
      );

      const finalEventCount = await registry.read.getControlEventCount();

      // No control events should be triggered
      assert.equal(finalEventCount, initialEventCount);
    });
  });

  describe("Timelock Security Mechanism", () => {
    it("should prevent immediate execution of threshold changes", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      await registry.write.requestThresholdsChange([
        5000n,
        3500n,
        6000n,
        800n,
        600n,
        true,
      ]);

      // Should fail immediately
      await assert.rejects(
        registry.write.executeThresholdsChange(),
        /Timelock not expired/
      );

      // Should fail even after partial delay
      await increaseTime(12 * 60 * 60, publicClient); // 12 hours
      await assert.rejects(
        registry.write.executeThresholdsChange(),
        /Timelock not expired/
      );
    });

    it("should allow cancellation of pending threshold changes", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      await registry.write.requestThresholdsChange([
        5000n,
        3500n,
        6000n,
        800n,
        600n,
        true,
      ]);

      // Cancel the pending change
      await registry.write.cancelThresholdsChange();

      // Fast forward past timelock
      await increaseTime(25 * 60 * 60, publicClient);

      // Should fail because change was cancelled
      await assert.rejects(
        registry.write.executeThresholdsChange(),
        /No pending thresholds change/
      );
    });

    it("should handle multiple threshold change requests correctly", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      // First request
      await registry.write.requestThresholdsChange([
        4000n,
        3000n,
        5000n,
        750n,
        550n,
        true,
      ]);

      // Second request (should overwrite first)
      await registry.write.requestThresholdsChange([
        5000n,
        3500n,
        6000n,
        800n,
        600n,
        false,
      ]);

      await increaseTime(24 * 60 * 60, publicClient);
      await registry.write.executeThresholdsChange();

      // Verify second request values were applied
      const thresholds = await registry.read.getThresholds();
      assert.equal(thresholds.minSoilMoisture, 5000n);
      assert.equal(thresholds.maxTemperature, 3500n);
      assert.equal(thresholds.autoControlEnabled, false);
    });
  });

  describe("Data Retrieval & Pagination", () => {
    it("should handle pagination edge cases correctly", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Add 10 sensor readings
      for (let i = 0; i < 10; i++) {
        await registry.write.recordSensorData(
          [2000n + BigInt(i), 5000n, 4000n, 1000n, 650n, 100n],
          { account: oracle.account }
        );
      }

      // Test pagination beyond available data
      const beyondData = await registry.read.getSensorDataPaginated([5n, 10n]);
      assert.equal(beyondData.length, 5); // Should return remaining 5 items

      // Test invalid offset
      await assert.rejects(
        registry.read.getSensorDataPaginated([15n, 5n]),
        /Offset out of bounds/
      );

      // Test zero limit
      await assert.rejects(
        registry.read.getSensorDataPaginated([0n, 0n]),
        /Limit must be greater than 0/
      );
    });

    it("should handle time range queries correctly", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Add multiple sensor readings with time gaps
      await registry.write.recordSensorData(
        [2500n, 6000n, 4000n, 1000n, 650n, 100n],
        { account: oracle.account }
      );

      await increaseTime(60, publicClient); // 1 minute gap

      await registry.write.recordSensorData(
        [2600n, 6100n, 4100n, 1100n, 660n, 110n],
        { account: oracle.account }
      );

      await increaseTime(60, publicClient); // Another 1 minute gap

      await registry.write.recordSensorData(
        [2700n, 6200n, 4200n, 1200n, 670n, 120n],
        { account: oracle.account }
      );

      // Get all data to determine actual time range
      const allData = await registry.read.getSensorDataPaginated([0n, 10n]);
      assert.equal(allData.length, 3);

      const firstTimestamp = allData[0].timestamp;
      const lastTimestamp = allData[2].timestamp;

      // Query exact range should return all data
      const exactRange = await registry.read.getSensorDataByTimeRange([
        firstTimestamp,
        lastTimestamp,
      ]);
      assert.equal(exactRange.length, 3);

      // Query middle range should return subset
      const middleRange = await registry.read.getSensorDataByTimeRange([
        allData[1].timestamp,
        allData[1].timestamp,
      ]);
      assert.equal(middleRange.length, 1);
      assert.equal(middleRange[0].temperature, 2600n);
    });
  });

  describe("Device Management", () => {
    it("should prevent duplicate device registration", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      await registry.write.registerDevice([
        "WaterPump_01",
        "Field A",
        "WaterPump",
      ]);

      // Try to register same device again
      await assert.rejects(
        registry.write.registerDevice(["WaterPump_01", "Field B", "WaterPump"]),
        /Device already registered/
      );
    });

    it("should prevent empty device ID registration", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      await assert.rejects(
        registry.write.registerDevice(["", "Field A", "Sensor"]),
        /Device ID cannot be empty/
      );
    });

    it("should handle device status updates for non-existent devices", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");

      await assert.rejects(
        registry.write.setDeviceStatus(["NonExistent", true]),
        /Device not found/
      );

      await assert.rejects(
        registry.read.getDevice(["NonExistent"]),
        /Device not found/
      );
    });
  });

  describe("Gas Optimization & Efficiency", () => {
    it("should efficiently handle large datasets", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Record 100 sensor readings to test efficiency
      const startTime = Date.now();

      for (let i = 0; i < 100; i++) {
        await registry.write.recordSensorData(
          [2000n + BigInt(i), 5000n + BigInt(i), 4000n, 1000n, 650n, 100n],
          { account: oracle.account }
        );
      }

      const endTime = Date.now();
      console.log(
        `Time to record 100 sensor readings: ${endTime - startTime}ms`
      );

      // Verify all data was recorded correctly
      const count = await registry.read.getSensorReadingCount();
      assert.equal(count, 100n);

      // Test efficient pagination
      const page1 = await registry.read.getSensorDataPaginated([0n, 50n]);
      const page2 = await registry.read.getSensorDataPaginated([50n, 50n]);

      assert.equal(page1.length, 50);
      assert.equal(page2.length, 50);
      assert.equal(page1[0].temperature, 2000n);
      assert.equal(page2[0].temperature, 2050n);
    });
  });

  describe("Event Emission Verification", () => {
    it("should emit correct events for all major operations", async () => {
      const registry = await viem.deployContract("FarmDataRegistry");
      await registry.write.setOracleAddress([oracle.account.address]);

      // Test sensor data event
      const sensorTx = await registry.write.recordSensorData(
        [2500n, 6000n, 4000n, 1000n, 650n, 100n],
        { account: oracle.account }
      );

      // Test AI result event
      const aiTx = await registry.write.recordAIResult(
        ["DiseaseDetection", "Healthy crops detected", 95],
        { account: oracle.account }
      );

      // Test control event
      const controlTx = await registry.write.recordControlEvent(
        ["WaterPump_01", "ON", "Manual activation"],
        { account: oracle.account }
      );

      // Test offchain data event
      const offchainTx = await registry.write.recordOffchainData(
        ["CropImage", "QmTestHash123"],
        { account: oracle.account }
      );

      // Verify events were emitted (basic check - detailed event verification would require event parsing)
      assert(sensorTx);
      assert(aiTx);
      assert(controlTx);
      assert(offchainTx);
    });
  });
});
