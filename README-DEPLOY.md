# Deploy Farm Registry Contracts lên Pione Zero Chain

## Cấu hình .env

Tạo file `.env` trong thư mục `farm-registry-contract/`:

```bash
PRIVATE_KEY=your_private_key_here
RPC_URL=https://rpc.zeroscan.org
ZEROSCAN_API_KEY=optional_if_needed_for_verification
```

## Deploy & Test

### Deploy FarmDataRegistry

```bash
cd farm-registry-contract
npm install
npm run deploy:pione
```

### Deploy ProductSupplyChain

```bash
npm run deploy-supply:pione
```

### Test Contracts

```bash
npm run test:pione
npm run test-supply:pione
```

### Verify Contracts

```bash
npm run verify:pione CONTRACT_ADDRESS
```

## Network Info

- **Chain ID**: 5080
- **RPC**: https://rpc.zeroscan.org
- **Explorer**: https://zeroscan.org
- **Faucet**: https://dex.pionechain.com/testnet/faucet/

## Contracts

1. **FarmDataRegistry**: Quản lý dữ liệu IoT, AI, và điều khiển tự động
2. **ProductSupplyChain**: Theo dõi chuỗi cung ứng sản phẩm nông nghiệp

## Usage

Sau khi deploy, sử dụng các contract addresses trong backend để kết nối với blockchain.
