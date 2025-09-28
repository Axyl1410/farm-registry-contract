import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

// Helper to mine a block and optionally increase time
async function increaseTime(seconds: number, publicClient: any) {
  await publicClient.transport.request({
    method: "evm_increaseTime",
    params: [seconds],
  });
  await publicClient.transport.request({ method: "evm_mine" });
}

describe("FarmDataRegistry", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();
  const walletClients = await viem.getWalletClients();
  const [owner, oracle, stranger] = walletClients;

  it("should deploy and set oracle address (owner only)", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");

    // Non-owner cannot set oracle
    await assert.rejects(
      registry.write.setOracleAddress([oracle.account.address], {
        account: stranger.account,
      }),
      /OwnableUnauthorizedAccount|not the owner/i
    );

    // Owner sets oracle
    await registry.write.setOracleAddress([oracle.account.address]);
  });

  it("should restrict data writes to oracle (onlyOracle)", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");

    await registry.write.setOracleAddress([oracle.account.address]);

    // Non-oracle write should revert
    await assert.rejects(
      registry.write.recordSensorData([
        2550n, // 25.50 C (x100)
        6550n, // 65.50% (x100)
        3000n,
        1000n,
        650n,
        100n,
      ]),
      /Caller is not the authorized oracle/
    );

    // Oracle can write
    await registry.write.recordSensorData(
      [2550n, 6550n, 3000n, 1000n, 650n, 100n],
      { account: oracle.account }
    );
  });

  it("should record and retrieve sensor, AI, control, and offchain data", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");
    await registry.write.setOracleAddress([oracle.account.address]);

    // Sensor
    await registry.write.recordSensorData(
      [2600n, 6000n, 3500n, 1100n, 700n, 90n],
      { account: oracle.account }
    );

    const latestSensor = await registry.read.getLatestSensorReading();
    assert.equal(latestSensor.temperature, 2600n);
    assert.equal(latestSensor.humidity, 6000n);

    // AI
    await registry.write.recordAIResult(["DiseaseDetection", "Healthy", 95], {
      account: oracle.account,
    });

    const latestAI = await registry.read.getLatestAIResult();
    assert.equal(latestAI.resultType, "DiseaseDetection");
    assert.equal(latestAI.message, "Healthy");

    // Control (manual log)
    await registry.write.recordControlEvent(
      ["WaterPump_01", "ON", "Manual test"],
      { account: oracle.account }
    );

    const latestControl = await registry.read.getLatestControlEvent();
    assert.equal(latestControl.actuatorId, "WaterPump_01");
    assert.equal(latestControl.action, "ON");

    // Offchain
    await registry.write.recordOffchainData(["CropImage", "QmHash123"], {
      account: oracle.account,
    });

    const latestOff = await registry.read.getLatestOffchainData();
    assert.equal(latestOff.dataType, "CropImage");
    assert.equal(latestOff.dataHash, "QmHash123");
  });

  it("should apply thresholds and trigger auto control actions", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");
    await registry.write.setOracleAddress([oracle.account.address]);

    // For testing, we'll use a direct approach by setting thresholds without timelock
    // In production, use requestThresholdsChange + executeThresholdsChange after delay
    await registry.write.requestThresholdsChange([
      4000n,
      3000n,
      5000n,
      750n,
      550n,
      true,
    ]);

    // Mock time to skip the 24-hour delay for testing
    await publicClient.transport.request({
      method: "evm_increaseTime",
      params: [24 * 60 * 60], // 24 hours in seconds
    });
    await publicClient.transport.request({ method: "evm_mine" });

    await registry.write.executeThresholdsChange();

    // Low soil moisture should trigger WaterPump_01 ON
    await registry.write.recordSensorData(
      [
        2500n, // temp 25C
        6000n, // humidity 60%
        3500n, // soil moisture below threshold 4000
        1000n,
        650n,
        100n,
      ],
      { account: oracle.account }
    );

    let latestControl = await registry.read.getLatestControlEvent();
    assert.equal(latestControl.actuatorId, "WaterPump_01");
    assert.equal(latestControl.action, "ON");

    // High temperature should trigger CoolingFan_01 ON
    await registry.write.recordSensorData(
      [
        3200n, // temp 32C > 30C
        6000n,
        4500n,
        1000n,
        650n,
        100n,
      ],
      { account: oracle.account }
    );

    latestControl = await registry.read.getLatestControlEvent();
    assert.equal(latestControl.actuatorId, "CoolingFan_01");
    assert.equal(latestControl.action, "ON");

    // Low air humidity should trigger MistSystem_01 ON
    await registry.write.recordSensorData(
      [
        2500n,
        4000n, // 40% < 50%
        4500n,
        1000n,
        650n,
        100n,
      ],
      { account: oracle.account }
    );

    latestControl = await registry.read.getLatestControlEvent();
    assert.equal(latestControl.actuatorId, "MistSystem_01");
    assert.equal(latestControl.action, "ON");

    // pH out of range should trigger PHAdjuster_01 ADJUST
    await registry.write.recordSensorData(
      [
        2500n,
        6000n,
        4500n,
        1000n,
        800n, // pH 8.00 > 7.50
        100n,
      ],
      { account: oracle.account }
    );

    latestControl = await registry.read.getLatestControlEvent();
    assert.equal(latestControl.actuatorId, "PHAdjuster_01");
    assert.equal(latestControl.action, "ADJUST");
  });

  it("should manage devices and expose getters", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");

    // Register devices
    await registry.write.registerDevice([
      "WaterPump_01",
      "Field A",
      "WaterPump",
    ]);
    await registry.write.registerDevice([
      "TempSensor_01",
      "Field A",
      "TemperatureSensor",
    ]);

    // Get device
    const device = await registry.read.getDevice(["WaterPump_01"]);
    assert.equal(device.deviceId, "WaterPump_01");
    assert.equal(device.location, "Field A");

    // Get all IDs and count
    const ids = await registry.read.getAllDeviceIds();
    assert.equal(ids.length, 2);
    const count = await registry.read.getDeviceCount();
    assert.equal(count, 2n);

    // Update status
    await registry.write.setDeviceStatus(["WaterPump_01", false]);
    const deviceAfter = await registry.read.getDevice(["WaterPump_01"]);
    assert.equal(deviceAfter.isActive, false);
  });

  it("should support pagination and time-range queries", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");
    await registry.write.setOracleAddress([oracle.account.address]);

    // Record 15 sensor readings over simulated time
    for (let i = 0; i < 15; i++) {
      await registry.write.recordSensorData(
        [2000n + BigInt(i), 5000n, 4000n, 1000n, 650n, 100n],
        { account: oracle.account }
      );
      await increaseTime(1, publicClient);
    }

    // Pagination: get first 5
    const page1 = await registry.read.getSensorDataPaginated([0n, 5n]);
    assert.equal(page1.length, 5);
    assert.equal(page1[0].temperature, 2000n);

    // Pagination: next 5
    const page2 = await registry.read.getSensorDataPaginated([5n, 5n]);
    assert.equal(page2.length, 5);
    assert.equal(page2[0].temperature, 2005n);

    // Determine time range from actual stored timestamps to avoid flakiness
    const all = await registry.read.getSensorDataPaginated([0n, 15n]);
    const fromTs = all[5].timestamp; // start from the 6th record
    const toTs = all[14].timestamp; // up to the last record
    const range = await registry.read.getSensorDataByTimeRange([fromTs, toTs]);
    assert.equal(range.length, 10);
  });

  it("should enforce timelock for threshold changes", async () => {
    const registry = await viem.deployContract("FarmDataRegistry");

    // Request threshold change
    await registry.write.requestThresholdsChange([
      5000n,
      3500n,
      6000n,
      800n,
      600n,
      false,
    ]);

    // Try to execute immediately - should fail
    await assert.rejects(
      registry.write.executeThresholdsChange(),
      /Timelock not expired/
    );

    // Fast forward time by 24 hours
    await publicClient.transport.request({
      method: "evm_increaseTime",
      params: [24 * 60 * 60], // 24 hours
    });
    await publicClient.transport.request({ method: "evm_mine" });

    // Now should succeed
    await registry.write.executeThresholdsChange();

    // Verify thresholds were updated
    const thresholds = await registry.read.getThresholds();
    assert.equal(thresholds.minSoilMoisture, 5000n);
    assert.equal(thresholds.autoControlEnabled, false);
  });
});
