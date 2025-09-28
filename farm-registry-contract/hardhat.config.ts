import type { HardhatUserConfig } from "hardhat/config";
import hardhatToolboxViemPlugin from "@nomicfoundation/hardhat-toolbox-viem";
import { configVariable } from "hardhat/config";
import * as dotenv from "dotenv";
dotenv.config();
const LOCAL_PK = process.env.LOCAL_PRIVATE_KEY || "";
const config: HardhatUserConfig = {
  plugins: [hardhatToolboxViemPlugin],
  solidity: {
    profiles: {
      default: {
        version: "0.8.28",
      },
      production: {
        version: "0.8.28",
        settings: {
          optimizer: {
            enabled: true,
            runs: 200,
          },
        },
      },
    },
  },
  networks: {
    // Local dual-chain testing (Cách 1): run two anvil instances
    localSource: {
      type: "http",
      chainType: "l1",
      url: process.env.LOCAL_SOURCE_RPC || "http://127.0.0.1:8545",
      chainId: Number(process.env.LOCAL_SOURCE_CHAIN_ID || 5001),
      accounts: [LOCAL_PK],
    },
    localTarget: {
      type: "http",
      chainType: "l1",
      url: process.env.LOCAL_TARGET_RPC || "http://127.0.0.1:9545",
      chainId: Number(process.env.LOCAL_TARGET_CHAIN_ID || 5002),
      accounts: [LOCAL_PK],
    },

    // Ví dụ thêm Sepolia
    sepolia: {
      type: "http",
      chainType: "l1",
      url: configVariable("SEPOLIA_RPC_URL"),
      accounts: [configVariable("SEPOLIA_PRIVATE_KEY")],
    },
  },
};

export default config;