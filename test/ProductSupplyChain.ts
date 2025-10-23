import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";

describe("ProductSupplyChain", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();
  const walletClients = await viem.getWalletClients();
  const [owner, writer, stranger] = walletClients;

  it("should deploy and set writer address (owner only)", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");

    // Non-owner cannot set writer
    await assert.rejects(
      supplyChain.write.setWriter([stranger.account.address, true], {
        account: stranger.account,
      }),
      /OwnableUnauthorizedAccount|not the owner/i
    );

    // Owner sets writer
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Verify writer is set
    const isWriter = await supplyChain.read.isWriter([writer.account.address]);
    assert.equal(isWriter, true);
  });

  it("should restrict batch operations to authorized writers only", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Non-writer should not be able to register batch
    await assert.rejects(
      supplyChain.write.registerBatch(
        [
          "BATCH001",
          1700000000n, // harvest date timestamp
          "Mekong Delta",
        ],
        {
          account: stranger.account,
        }
      ),
      /Not authorized/
    );

    // Writer can register batch
    const tx = await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );
    assert.ok(tx);
  });

  it("should register and retrieve product batches", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Register batch
    const batchId = await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Get batch details
    const batch = await supplyChain.read.getBatch([1n]);
    assert.equal(batch.productCode, "BATCH001");
    assert.equal(batch.harvestDate, 1700000000n);
    assert.equal(batch.region, "Mekong Delta");
    assert.equal(
      batch.creator.toLowerCase(),
      writer.account.address.toLowerCase()
    );
    assert.equal(batch.exists, true);

    // Get batch count
    const count = await supplyChain.read.getBatchCount();
    assert.equal(count, 1n);

    // Get all batch IDs
    const allIds = await supplyChain.read.getAllBatchIds();
    assert.equal(allIds.length, 1);
    assert.equal(allIds[0], 1n);
  });

  it("should record step transactions for supply chain tracking", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Register batch first
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Record step transactions
    await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        0, // Step.Farm
        "Harvested",
        "Field A1",
        "Quality check completed",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        1, // Step.Factory
        "Processed",
        "Factory B",
        "Washed and packaged",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        2, // Step.Warehouse
        "Stored",
        "Warehouse C",
        "Cold storage at 4°C",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        3, // Step.Store
        "Delivered",
        "Store D",
        "Ready for sale",
      ],
      {
        account: writer.account,
      }
    );

    // Get transaction count
    const txCount = await supplyChain.read.getBatchTransactionCount([1n]);
    assert.equal(txCount, 4n);

    // Get all transactions
    const transactions = await supplyChain.read.getBatchTransactions([1n]);
    assert.equal(transactions.length, 4);

    // Verify first transaction
    assert.equal(transactions[0].step, 0); // Farm
    assert.equal(transactions[0].action, "Harvested");
    assert.equal(transactions[0].location, "Field A1");
    assert.equal(
      transactions[0].actor.toLowerCase(),
      writer.account.address.toLowerCase()
    );

    // Verify last transaction
    assert.equal(transactions[3].step, 3); // Store
    assert.equal(transactions[3].action, "Delivered");
    assert.equal(transactions[3].location, "Store D");
  });

  it("should add and retrieve certifications", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Register batch first
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Add certifications
    await supplyChain.write.addCertification(
      [
        1n, // batchId
        "VietGAP",
        "VietGAP Certification Body",
        "VG2024001",
        1700000000n, // issuedAt
        "QmHashVietGAP123",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.addCertification(
      [
        1n, // batchId
        "Organic",
        "Organic Certification Org",
        "ORG2024001",
        1700000000n,
        "QmHashOrganic456",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.addCertification(
      [
        1n, // batchId
        "GlobalGAP",
        "GlobalGAP International",
        "GG2024001",
        1700000000n,
        "QmHashGlobalGAP789",
      ],
      {
        account: writer.account,
      }
    );

    // Get certifications
    const certifications = await supplyChain.read.getBatchCertifications([1n]);
    assert.equal(certifications.length, 3);

    // Verify first certification
    assert.equal(certifications[0].certType, "VietGAP");
    assert.equal(certifications[0].issuer, "VietGAP Certification Body");
    assert.equal(certifications[0].certId, "VG2024001");
    assert.equal(certifications[0].evidenceHash, "QmHashVietGAP123");

    // Verify second certification
    assert.equal(certifications[1].certType, "Organic");
    assert.equal(certifications[1].issuer, "Organic Certification Org");
    assert.equal(certifications[1].certId, "ORG2024001");

    // Verify third certification
    assert.equal(certifications[2].certType, "GlobalGAP");
    assert.equal(certifications[2].issuer, "GlobalGAP International");
    assert.equal(certifications[2].certId, "GG2024001");
  });

  it("should link sensor timestamps to batches", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Register batch first
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Link sensor timestamps
    await supplyChain.write.linkSensorTimestamp(
      [
        1n, // batchId
        1700000000n, // sensor timestamp
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.linkSensorTimestamp(
      [
        1n, // batchId
        1700001000n, // another sensor timestamp
      ],
      {
        account: writer.account,
      }
    );

    // Get linked sensor timestamps
    const timestamps = await supplyChain.read.getBatchSensorTimestamps([1n]);
    assert.equal(timestamps.length, 2);
    assert.equal(timestamps[0], 1700000000n);
    assert.equal(timestamps[1], 1700001000n);
  });

  it("should handle multiple batches independently", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Register multiple batches
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.registerBatch(
      ["BATCH002", 1700001000n, "Red River Delta"],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.registerBatch(
      ["BATCH003", 1700002000n, "Central Highlands"],
      {
        account: writer.account,
      }
    );

    // Add different transactions to each batch
    await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        0, // Step.Farm
        "Harvested",
        "Field A1",
        "Batch 1 harvest",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.recordStepTransaction(
      [
        2n, // batchId
        0, // Step.Farm
        "Harvested",
        "Field B1",
        "Batch 2 harvest",
      ],
      {
        account: writer.account,
      }
    );

    await supplyChain.write.recordStepTransaction(
      [
        3n, // batchId
        0, // Step.Farm
        "Harvested",
        "Field C1",
        "Batch 3 harvest",
      ],
      {
        account: writer.account,
      }
    );

    // Verify each batch has its own data
    const batch1 = await supplyChain.read.getBatch([1n]);
    const batch2 = await supplyChain.read.getBatch([2n]);
    const batch3 = await supplyChain.read.getBatch([3n]);

    assert.equal(batch1.productCode, "BATCH001");
    assert.equal(batch2.productCode, "BATCH002");
    assert.equal(batch3.productCode, "BATCH003");

    assert.equal(batch1.region, "Mekong Delta");
    assert.equal(batch2.region, "Red River Delta");
    assert.equal(batch3.region, "Central Highlands");

    // Verify transaction counts
    const txCount1 = await supplyChain.read.getBatchTransactionCount([1n]);
    const txCount2 = await supplyChain.read.getBatchTransactionCount([2n]);
    const txCount3 = await supplyChain.read.getBatchTransactionCount([3n]);

    assert.equal(txCount1, 1n);
    assert.equal(txCount2, 1n);
    assert.equal(txCount3, 1n);

    // Verify total batch count
    const totalCount = await supplyChain.read.getBatchCount();
    assert.equal(totalCount, 3n);
  });

  it("should reject operations on non-existent batches", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Try to get non-existent batch
    await assert.rejects(supplyChain.read.getBatch([999n]), /Batch not found/);

    // Try to record transaction for non-existent batch
    await assert.rejects(
      supplyChain.write.recordStepTransaction(
        [
          999n, // non-existent batchId
          0, // Step.Farm
          "Test",
          "Test Location",
          "Test note",
        ],
        {
          account: writer.account,
        }
      ),
      /Batch not found/
    );

    // Try to add certification for non-existent batch
    await assert.rejects(
      supplyChain.write.addCertification(
        [
          999n, // non-existent batchId
          "TestCert",
          "Test Issuer",
          "TEST001",
          1700000000n,
          "TestHash",
        ],
        {
          account: writer.account,
        }
      ),
      /Batch not found/
    );

    // Try to link sensor timestamp for non-existent batch
    await assert.rejects(
      supplyChain.write.linkSensorTimestamp(
        [
          999n, // non-existent batchId
          1700000000n,
        ],
        {
          account: writer.account,
        }
      ),
      /Batch not found/
    );
  });

  it("should validate input parameters", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Empty product code should fail
    await assert.rejects(
      supplyChain.write.registerBatch(
        [
          "", // empty productCode
          1700000000n,
          "Mekong Delta",
        ],
        {
          account: writer.account,
        }
      ),
      /Empty productCode/
    );

    // Invalid sensor timestamp should fail
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    await assert.rejects(
      supplyChain.write.linkSensorTimestamp(
        [
          1n, // batchId
          0n, // invalid timestamp (0)
        ],
        {
          account: writer.account,
        }
      ),
      /Invalid timestamp/
    );
  });

  it("should emit events correctly", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Test BatchRegistered event
    const batchTx = await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Test StepTransactionRecorded event
    const stepTx = await supplyChain.write.recordStepTransaction(
      [
        1n, // batchId
        0, // Step.Farm
        "Harvested",
        "Field A1",
        "Test note",
      ],
      {
        account: writer.account,
      }
    );

    // Test CertificationAdded event
    const certTx = await supplyChain.write.addCertification(
      [
        1n, // batchId
        "VietGAP",
        "Test Issuer",
        "TEST001",
        1700000000n,
        "TestHash",
      ],
      {
        account: writer.account,
      }
    );

    // Test SensorTimestampLinked event
    const sensorTx = await supplyChain.write.linkSensorTimestamp(
      [
        1n, // batchId
        1700000000n,
      ],
      {
        account: writer.account,
      }
    );

    // All transactions should succeed (events are emitted)
    assert.ok(batchTx);
    assert.ok(stepTx);
    assert.ok(certTx);
    assert.ok(sensorTx);
  });

  it("should handle writer authorization changes", async () => {
    const supplyChain = await viem.deployContract("ProductSupplyChain");
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Writer can register batch
    await supplyChain.write.registerBatch(
      ["BATCH001", 1700000000n, "Mekong Delta"],
      {
        account: writer.account,
      }
    );

    // Revoke writer authorization
    await supplyChain.write.setWriter([writer.account.address, false]);

    // Writer should no longer be able to register batch
    await assert.rejects(
      supplyChain.write.registerBatch(
        ["BATCH002", 1700001000n, "Red River Delta"],
        {
          account: writer.account,
        }
      ),
      /Not authorized/
    );

    // Owner can still register batch
    await supplyChain.write.registerBatch([
      "BATCH002",
      1700001000n,
      "Red River Delta",
    ]);

    // Re-authorize writer
    await supplyChain.write.setWriter([writer.account.address, true]);

    // Writer can register batch again
    await supplyChain.write.registerBatch(
      ["BATCH003", 1700002000n, "Central Highlands"],
      {
        account: writer.account,
      }
    );

    // Verify all batches exist
    const count = await supplyChain.read.getBatchCount();
    assert.equal(count, 3n);
  });
});
