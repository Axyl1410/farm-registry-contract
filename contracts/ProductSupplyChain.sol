// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title ProductSupplyChain
 * @notice Tracks immutable product batch metadata, supply-chain step transactions,
 *         transport/storage events, certifications, and links to sensor data timestamps.
 * @dev Designed to complement `FarmDataRegistry` by focusing on product/batch lifecycle.
 */
contract ProductSupplyChain is Ownable, ReentrancyGuard {
    // ========================= //
    // ======== STRUCTS ======= //
    // ========================= //

    struct ProductBatch {
        uint256 batchId; // Incremental internal id
        string productCode; // Mã lô
        uint256 harvestDate; // Ngày thu hoạch (timestamp)
        string region; // Vùng trồng
        address creator; // Creator (usually farm/owner)
        uint256 createdAt; // Block timestamp
        bool exists; // Existence flag
    }

    enum Step {
        Farm,
        Factory,
        Warehouse,
        Store
    }

    struct StepTransaction {
        uint256 timestamp; // Khi ghi nhận
        Step step; // Bước (farm → factory → warehouse → store)
        string action; // Nhận / Giao / Lưu kho / Vận chuyển...
        string location; // Địa điểm (có thể là mã kho/địa chỉ)
        address actor; // Ai thực hiện
        string note; // Ghi chú tuỳ chọn
    }

    struct Certification {
        string certType; // VietGAP, Hữu cơ, GlobalGAP, ...
        string issuer; // Tổ chức cấp
        string certId; // Mã chứng nhận
        uint256 issuedAt; // Thời điểm cấp (timestamp)
        string evidenceHash; // Hash tài liệu/ảnh bằng chứng (IPFS/URL hash)
    }

    // ========================= //
    // ======== STORAGE ======== //
    // ========================= //

    uint256 private nextBatchId = 1;
    mapping(uint256 => ProductBatch) public batches; // batchId => batch
    mapping(uint256 => StepTransaction[]) private batchTransactions; // batchId => transactions
    mapping(uint256 => Certification[]) private batchCertifications; // batchId => certifications
    mapping(uint256 => uint256[]) private batchSensorTimestamps; // batchId => sensor timestamps (from FarmDataRegistry)
    uint256[] private allBatchIds;

    // Simple writer authorization (oracle/operators)
    mapping(address => bool) public isWriter;

    // ========================= //
    // ========= EVENTS ======== //
    // ========================= //

    event WriterUpdated(address indexed account, bool isAuthorized);
    event BatchRegistered(
        uint256 indexed batchId,
        string productCode,
        uint256 harvestDate,
        string region
    );
    event StepTransactionRecorded(
        uint256 indexed batchId,
        Step step,
        string action,
        string location,
        address indexed actor
    );
    event CertificationAdded(
        uint256 indexed batchId,
        string certType,
        string issuer,
        string certId
    );
    event SensorTimestampLinked(
        uint256 indexed batchId,
        uint256 sensorTimestamp
    );

    // ========================= //
    // ======== MODIFIERS ====== //
    // ========================= //

    modifier onlyWriter() {
        require(
            isWriter[msg.sender] || msg.sender == owner(),
            "Not authorized"
        );
        _;
    }

    constructor() Ownable(msg.sender) {}

    // ========================= //
    // ====== ADMIN / ACL ====== //
    // ========================= //

    function setWriter(address account, bool authorized) external onlyOwner {
        require(account != address(0), "Invalid address");
        isWriter[account] = authorized;
        emit WriterUpdated(account, authorized);
    }

    // ========================= //
    // ====== BATCH LOGIC ====== //
    // ========================= //

    /**
     * @notice Register a new product batch with immutable core metadata.
     * @param productCode Mã lô sản phẩm
     * @param harvestDate Ngày thu hoạch (timestamp)
     * @param region Vùng trồng
     */
    function registerBatch(
        string memory productCode,
        uint256 harvestDate,
        string memory region
    ) external onlyWriter nonReentrant returns (uint256 batchId) {
        require(bytes(productCode).length > 0, "Empty productCode");

        batchId = nextBatchId++;
        batches[batchId] = ProductBatch({
            batchId: batchId,
            productCode: productCode,
            harvestDate: harvestDate,
            region: region,
            creator: msg.sender,
            createdAt: block.timestamp,
            exists: true
        });
        allBatchIds.push(batchId);

        emit BatchRegistered(batchId, productCode, harvestDate, region);
    }

    /**
     * @notice Record a supply-chain step transaction for a batch.
     */
    function recordStepTransaction(
        uint256 batchId,
        Step step,
        string memory action,
        string memory location,
        string memory note
    ) external onlyWriter nonReentrant {
        require(batches[batchId].exists, "Batch not found");

        batchTransactions[batchId].push(
            StepTransaction({
                timestamp: block.timestamp,
                step: step,
                action: action,
                location: location,
                actor: msg.sender,
                note: note
            })
        );

        emit StepTransactionRecorded(
            batchId,
            step,
            action,
            location,
            msg.sender
        );
    }

    /**
     * @notice Add a certification to a batch (e.g., VietGAP, Hữu cơ, GlobalGAP).
     */
    function addCertification(
        uint256 batchId,
        string memory certType,
        string memory issuer,
        string memory certId,
        uint256 issuedAt,
        string memory evidenceHash
    ) external onlyWriter nonReentrant {
        require(batches[batchId].exists, "Batch not found");

        batchCertifications[batchId].push(
            Certification({
                certType: certType,
                issuer: issuer,
                certId: certId,
                issuedAt: issuedAt,
                evidenceHash: evidenceHash
            })
        );

        emit CertificationAdded(batchId, certType, issuer, certId);
    }

    /**
     * @notice Link an existing sensor reading timestamp (from FarmDataRegistry) to a batch.
     */
    function linkSensorTimestamp(
        uint256 batchId,
        uint256 sensorTimestamp
    ) external onlyWriter nonReentrant {
        require(batches[batchId].exists, "Batch not found");
        require(sensorTimestamp > 0, "Invalid timestamp");
        batchSensorTimestamps[batchId].push(sensorTimestamp);
        emit SensorTimestampLinked(batchId, sensorTimestamp);
    }

    // ========================= //
    // ========= VIEWS ========= //
    // ========================= //

    function getBatch(
        uint256 batchId
    ) external view returns (ProductBatch memory) {
        require(batches[batchId].exists, "Batch not found");
        return batches[batchId];
    }

    function getBatchTransactionCount(
        uint256 batchId
    ) external view returns (uint256) {
        require(batches[batchId].exists, "Batch not found");
        return batchTransactions[batchId].length;
    }

    function getBatchTransactions(
        uint256 batchId
    ) external view returns (StepTransaction[] memory) {
        require(batches[batchId].exists, "Batch not found");
        return batchTransactions[batchId];
    }

    function getBatchCertifications(
        uint256 batchId
    ) external view returns (Certification[] memory) {
        require(batches[batchId].exists, "Batch not found");
        return batchCertifications[batchId];
    }

    function getBatchSensorTimestamps(
        uint256 batchId
    ) external view returns (uint256[] memory) {
        require(batches[batchId].exists, "Batch not found");
        return batchSensorTimestamps[batchId];
    }

    function getAllBatchIds() external view returns (uint256[] memory) {
        return allBatchIds;
    }

    function getBatchCount() external view returns (uint256) {
        return allBatchIds.length;
    }
}
