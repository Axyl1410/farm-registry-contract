import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "@nomicfoundation/hardhat-verify";
import * as dotenv from "dotenv";

dotenv.config();

const config: HardhatUserConfig = {
  solidity: "0.8.28",
  networks: {
    pioneZero: {
      url: "https://rpc.zeroscan.org",
      accounts: [process.env.PRIVATE_KEY || ""],
      chainId: 5080,
    },
  },
  etherscan: {
    apiKey: {
      pioneZero: process.env.ZEROSCAN_API_KEY || "abc",
    },
    customChains: [
      {
        network: "pioneZero",
        chainId: 5080,
        urls: {
          apiURL: "https://zeroscan.org/api",
          browserURL: "https://zeroscan.org",
        },
      },
    ],
  },
};

export default config;
