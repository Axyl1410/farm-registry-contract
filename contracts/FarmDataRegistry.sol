// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title FarmDataRegistry
 * @notice This smart contract acts as a decentralized ledger to record data
 * from IoT devices, AI analysis results, and control events in a
 * smart agriculture system.
 * @dev The contract uses Ownable for access control. Only an authorized Oracle
 * address can write data, ensuring integrity of the information.
 */
contract FarmDataRegistry is Ownable, ReentrancyGuard {
    // ===================================== //
    // ===== STATE VARIABLES & STRUCTS ===== //
    // ===================================== //

    address public oracleAddress; // Address of the Oracle Server authorized to write data

    // Structure to store sensor data
    struct SensorReading {
        uint256 timestamp;
        int256 temperature; // Store value multiplied by 100, e.g. 25.5°C -> 2550
        uint256 humidity; // Store value multiplied by 100, e.g. 65.5% -> 6550
        uint256 soilMoisture;
        uint256 lightIntensity;
        uint256 ph; // Store value multiplied by 100, e.g. 6.5 -> 650
        uint256 ec; // Electrical Conductivity
    }

    // Structure to store results from AI analysis
    struct AIResult {
        uint256 timestamp;
        string resultType; // e.g. "DiseaseDetection", "IrrigationPrediction"
        string message;
        uint8 confidence; // Confidence (0-100)
    }

    // Structure to store control event logs
    struct ControlEvent {
        uint256 timestamp;
        string actuatorId; // Device ID, e.g. "WaterPump_01"
        string action; // Action, e.g. "ON", "OFF"
        string reason; // Reason for activation
    }

    // Structure to store off-chain data info (images, videos)
    struct OffchainData {
        uint256 timestamp;
        string dataType; // e.g. "CropImage", "HealthReportVideo"
        string dataHash; // File hash (e.g. from IPFS)
    }

    // Structure to manage IoT devices
    struct Device {
        string deviceId;
        string location;
        string deviceType; // e.g. "TemperatureSensor", "WaterPump"
        bool isActive;
        uint256 lastUpdate;
        uint256 registeredAt;
    }

    // Structure to store auto-control thresholds
    struct Threshold {
        uint256 minSoilMoisture; // Minimum soil moisture threshold
        uint256 maxTemperature; // Maximum temperature threshold (x100)
        uint256 minHumidity; // Minimum air humidity threshold
        uint256 maxPh; // Maximum pH threshold
        uint256 minPh; // Minimum pH threshold
        bool autoControlEnabled; // Enable/disable auto control
    }

    // Arrays to store all records
    SensorReading[] public sensorReadings;
    AIResult[] public aiResults;
    ControlEvent[] public controlEvents;
    OffchainData[] public offchainDataRecords;

    // Mapping to manage devices
    mapping(string => Device) public devices;
    string[] public deviceIds; // List of all device IDs

    // Auto-control thresholds
    Threshold public thresholds;

    // Timelock for critical changes
    uint256 public constant TIMELOCK_DELAY = 24 hours; // 24 hours delay for critical changes
    uint256 public pendingThresholdsTimestamp;
    Threshold public pendingThresholds;
    bool public hasPendingThresholds;

    // Optimized storage for time-range queries
    mapping(uint256 => uint256) public timestampToSensorIndex; // timestamp => sensorReadings index
    mapping(uint256 => uint256) public timestampToAIIndex; // timestamp => aiResults index
    uint256[] public sensorTimestamps; // Sorted timestamps for sensor data
    uint256[] public aiTimestamps; // Sorted timestamps for AI data

    // ================== //
    // ===== EVENTS ===== //
    // ================== //

    event OracleAddressSet(address indexed newOracleAddress);
    event SensorDataRecorded(
        uint256 indexed timestamp,
        int256 temperature,
        uint256 humidity
    );
    event AIResultRecorded(
        uint256 indexed timestamp,
        string resultType,
        string message
    );
    event ControlEventRecorded(
        uint256 indexed timestamp,
        string actuatorId,
        string action
    );
    event OffchainDataRecorded(
        uint256 indexed timestamp,
        string dataType,
        string dataHash
    );
    event DeviceRegistered(
        string indexed deviceId,
        string location,
        string deviceType
    );
    event DeviceStatusChanged(string indexed deviceId, bool isActive);
    event ThresholdsUpdated(
        uint256 minSoilMoisture,
        uint256 maxTemperature,
        bool autoControlEnabled
    );
    event AutoControlTriggered(string reason, string action, uint256 timestamp);
    event ThresholdsChangeRequested(
        uint256 minSoilMoisture,
        uint256 maxTemperature,
        bool autoControlEnabled,
        uint256 executeAfter
    );
    event ThresholdsChangeExecuted(
        uint256 minSoilMoisture,
        uint256 maxTemperature,
        bool autoControlEnabled
    );

    // ==================== //
    // ===== MODIFIERS ==== //
    // ==================== //

    modifier onlyOracle() {
        require(
            msg.sender == oracleAddress,
            "Caller is not the authorized oracle"
        );
        _;
    }

    // ==================================== //
    // ===== OWNER & ORACLE MANAGEMENT ==== //
    // ==================================== //

    /**
     * @dev Constructor, sets the deployer as the initial owner.
     */
    constructor() Ownable(msg.sender) {}

    /**
     * @notice Allows the owner to set or update the Oracle Server address.
     * @param _oracleAddress Wallet address of the Oracle Server.
     */
    function setOracleAddress(address _oracleAddress) public onlyOwner {
        require(_oracleAddress != address(0), "Invalid oracle address");
        oracleAddress = _oracleAddress;
        emit OracleAddressSet(_oracleAddress);
    }

    /**
     * @notice Register a new IoT device in the system.
     * @param _deviceId Unique device ID
     * @param _location Device location
     * @param _deviceType Device type (sensor, actuator)
     */
    function registerDevice(
        string memory _deviceId,
        string memory _location,
        string memory _deviceType
    ) public onlyOwner {
        require(bytes(_deviceId).length > 0, "Device ID cannot be empty");
        require(!devices[_deviceId].isActive, "Device already registered");

        devices[_deviceId] = Device({
            deviceId: _deviceId,
            location: _location,
            deviceType: _deviceType,
            isActive: true,
            lastUpdate: block.timestamp,
            registeredAt: block.timestamp
        });

        deviceIds.push(_deviceId);
        emit DeviceRegistered(_deviceId, _location, _deviceType);
    }

    /**
     * @notice Update the operational status of a device.
     * @param _deviceId Device ID
     * @param _isActive Operational status
     */
    function setDeviceStatus(
        string memory _deviceId,
        bool _isActive
    ) public onlyOwner {
        require(
            bytes(devices[_deviceId].deviceId).length > 0,
            "Device not found"
        );
        devices[_deviceId].isActive = _isActive;
        devices[_deviceId].lastUpdate = block.timestamp;
        emit DeviceStatusChanged(_deviceId, _isActive);
    }

    /**
     * @notice Request to change thresholds for automatic control (with timelock).
     * @param _minSoilMoisture Minimum soil moisture threshold
     * @param _maxTemperature Maximum temperature threshold (x100)
     * @param _minHumidity Minimum air humidity threshold
     * @param _maxPh Maximum pH threshold
     * @param _minPh Minimum pH threshold
     * @param _autoControlEnabled Enable/disable auto control
     */
    function requestThresholdsChange(
        uint256 _minSoilMoisture,
        uint256 _maxTemperature,
        uint256 _minHumidity,
        uint256 _maxPh,
        uint256 _minPh,
        bool _autoControlEnabled
    ) public onlyOwner {
        pendingThresholds = Threshold({
            minSoilMoisture: _minSoilMoisture,
            maxTemperature: _maxTemperature,
            minHumidity: _minHumidity,
            maxPh: _maxPh,
            minPh: _minPh,
            autoControlEnabled: _autoControlEnabled
        });

        pendingThresholdsTimestamp = block.timestamp + TIMELOCK_DELAY;
        hasPendingThresholds = true;

        emit ThresholdsChangeRequested(
            _minSoilMoisture,
            _maxTemperature,
            _autoControlEnabled,
            pendingThresholdsTimestamp
        );
    }

    /**
     * @notice Execute the pending thresholds change after timelock delay.
     */
    function executeThresholdsChange() public onlyOwner {
        require(hasPendingThresholds, "No pending thresholds change");
        require(
            block.timestamp >= pendingThresholdsTimestamp,
            "Timelock not expired"
        );

        thresholds = pendingThresholds;
        hasPendingThresholds = false;

        emit ThresholdsChangeExecuted(
            thresholds.minSoilMoisture,
            thresholds.maxTemperature,
            thresholds.autoControlEnabled
        );
    }

    /**
     * @notice Cancel pending thresholds change.
     */
    function cancelThresholdsChange() public onlyOwner {
        require(hasPendingThresholds, "No pending thresholds change");
        hasPendingThresholds = false;
    }

    // =============================== //
    // ===== DATA LOGGING FUNCTIONS ==== //
    // =============================== //

    /**
     * @notice Record a new sensor data entry. Only callable by the Oracle.
     */
    function recordSensorData(
        int256 _temperature,
        uint256 _humidity,
        uint256 _soilMoisture,
        uint256 _lightIntensity,
        uint256 _ph,
        uint256 _ec
    ) public onlyOracle nonReentrant {
        uint256 currentTimestamp = block.timestamp;
        uint256 index = sensorReadings.length;

        sensorReadings.push(
            SensorReading({
                timestamp: currentTimestamp,
                temperature: _temperature,
                humidity: _humidity,
                soilMoisture: _soilMoisture,
                lightIntensity: _lightIntensity,
                ph: _ph,
                ec: _ec
            })
        );

        // Maintain optimized timestamp mappings
        timestampToSensorIndex[currentTimestamp] = index;
        sensorTimestamps.push(currentTimestamp);

        emit SensorDataRecorded(currentTimestamp, _temperature, _humidity);

        // Check and trigger automatic control
        if (thresholds.autoControlEnabled) {
            _checkAndTriggerAutoControl(
                _temperature,
                _humidity,
                _soilMoisture,
                _ph
            );
        }
    }

    /**
     * @notice Check thresholds and automatically trigger control actions.
     * @dev Internal function to check conditions and log control actions
     */
    function _checkAndTriggerAutoControl(
        int256 _temperature,
        uint256 _humidity,
        uint256 _soilMoisture,
        uint256 _ph
    ) internal {
        // Check if soil moisture is low -> turn on irrigation system
        if (_soilMoisture < thresholds.minSoilMoisture) {
            _triggerControlAction(
                "WaterPump_01",
                "ON",
                "Soil moisture below threshold"
            );
        }

        // Check if temperature is high -> turn on fan
        if (
            uint256(_temperature) > thresholds.maxTemperature &&
            _temperature > 0
        ) {
            _triggerControlAction(
                "CoolingFan_01",
                "ON",
                "Temperature above threshold"
            );
        }

        // Check if air humidity is low -> turn on misting system
        if (_humidity < thresholds.minHumidity) {
            _triggerControlAction(
                "MistSystem_01",
                "ON",
                "Air humidity below threshold"
            );
        }

        // Check if pH is out of range
        if (_ph > thresholds.maxPh || _ph < thresholds.minPh) {
            _triggerControlAction(
                "PHAdjuster_01",
                "ADJUST",
                "pH level outside optimal range"
            );
        }
    }

    /**
     * @notice Trigger a control action and log it.
     * @dev Internal function to perform automatic control
     */
    function _triggerControlAction(
        string memory _actuatorId,
        string memory _action,
        string memory _reason
    ) internal {
        controlEvents.push(
            ControlEvent({
                timestamp: block.timestamp,
                actuatorId: _actuatorId,
                action: _action,
                reason: _reason
            })
        );

        emit ControlEventRecorded(block.timestamp, _actuatorId, _action);
        emit AutoControlTriggered(_reason, _action, block.timestamp);
    }

    /**
     * @notice Record an AI analysis result. Only callable by the Oracle.
     */
    function recordAIResult(
        string memory _resultType,
        string memory _message,
        uint8 _confidence
    ) public onlyOracle nonReentrant {
        uint256 currentTimestamp = block.timestamp;
        uint256 index = aiResults.length;

        aiResults.push(
            AIResult({
                timestamp: currentTimestamp,
                resultType: _resultType,
                message: _message,
                confidence: _confidence
            })
        );

        // Maintain optimized timestamp mappings
        timestampToAIIndex[currentTimestamp] = index;
        aiTimestamps.push(currentTimestamp);

        emit AIResultRecorded(currentTimestamp, _resultType, _message);
    }

    /**
     * @notice Record a device control event. Only callable by the Oracle.
     */
    function recordControlEvent(
        string memory _actuatorId,
        string memory _action,
        string memory _reason
    ) public onlyOracle {
        controlEvents.push(
            ControlEvent({
                timestamp: block.timestamp,
                actuatorId: _actuatorId,
                action: _action,
                reason: _reason
            })
        );
        emit ControlEventRecorded(block.timestamp, _actuatorId, _action);
    }

    /**
     * @notice Record the hash of data stored off-chain. Only callable by the Oracle.
     */
    function recordOffchainData(
        string memory _dataType,
        string memory _dataHash
    ) public onlyOracle {
        offchainDataRecords.push(
            OffchainData({
                timestamp: block.timestamp,
                dataType: _dataType,
                dataHash: _dataHash
            })
        );
        emit OffchainDataRecorded(block.timestamp, _dataType, _dataHash);
    }

    // ============================ //
    // ===== GETTER FUNCTIONS ===== //
    // ============================ //

    /**
     * @notice Get total number of sensor records.
     */
    function getSensorReadingCount() public view returns (uint256) {
        return sensorReadings.length;
    }

    /**
     * @notice Get the latest sensor record.
     */
    function getLatestSensorReading()
        public
        view
        returns (SensorReading memory)
    {
        require(sensorReadings.length > 0, "No sensor data available");
        return sensorReadings[sensorReadings.length - 1];
    }

    /**
     * @notice Get the latest AI result.
     */
    function getLatestAIResult() public view returns (AIResult memory) {
        require(aiResults.length > 0, "No AI results available");
        return aiResults[aiResults.length - 1];
    }

    /**
     * @notice Get the latest control event.
     */
    function getLatestControlEvent() public view returns (ControlEvent memory) {
        require(controlEvents.length > 0, "No control events available");
        return controlEvents[controlEvents.length - 1];
    }

    /**
     * @notice Get the latest off-chain data record.
     */
    function getLatestOffchainData() public view returns (OffchainData memory) {
        require(offchainDataRecords.length > 0, "No offchain data available");
        return offchainDataRecords[offchainDataRecords.length - 1];
    }

    /**
     * @notice Get sensor data within a time range (optimized).
     * @param _from Start time (timestamp)
     * @param _to End time (timestamp)
     * @return Array of sensor records within the time range
     */
    function getSensorDataByTimeRange(
        uint256 _from,
        uint256 _to
    ) public view returns (SensorReading[] memory) {
        require(_from <= _to, "Invalid time range");

        // Use binary search for efficient range finding
        uint256 startIndex = _findFirstTimestampIndex(sensorTimestamps, _from);
        uint256 endIndex = _findLastTimestampIndex(sensorTimestamps, _to);

        if (startIndex > endIndex) {
            return new SensorReading[](0);
        }

        uint256 count = endIndex - startIndex + 1;
        SensorReading[] memory result = new SensorReading[](count);

        for (uint256 i = 0; i < count; i++) {
            uint256 timestamp = sensorTimestamps[startIndex + i];
            uint256 dataIndex = timestampToSensorIndex[timestamp];
            result[i] = sensorReadings[dataIndex];
        }

        return result;
    }

    /**
     * @notice Get AI results within a time range (optimized).
     * @param _from Start time (timestamp)
     * @param _to End time (timestamp)
     * @return Array of AI results within the time range
     */
    function getAIResultsByTimeRange(
        uint256 _from,
        uint256 _to
    ) public view returns (AIResult[] memory) {
        require(_from <= _to, "Invalid time range");

        // Use binary search for efficient range finding
        uint256 startIndex = _findFirstTimestampIndex(aiTimestamps, _from);
        uint256 endIndex = _findLastTimestampIndex(aiTimestamps, _to);

        if (startIndex > endIndex) {
            return new AIResult[](0);
        }

        uint256 count = endIndex - startIndex + 1;
        AIResult[] memory result = new AIResult[](count);

        for (uint256 i = 0; i < count; i++) {
            uint256 timestamp = aiTimestamps[startIndex + i];
            uint256 dataIndex = timestampToAIIndex[timestamp];
            result[i] = aiResults[dataIndex];
        }

        return result;
    }

    /**
     * @notice Get sensor data with pagination.
     * @param _offset Starting position (0-based)
     * @param _limit Maximum number of records
     * @return Array of sensor records
     */
    function getSensorDataPaginated(
        uint256 _offset,
        uint256 _limit
    ) public view returns (SensorReading[] memory) {
        require(_limit > 0, "Limit must be greater than 0");
        require(_offset < sensorReadings.length, "Offset out of bounds");

        uint256 end = _offset + _limit;
        if (end > sensorReadings.length) {
            end = sensorReadings.length;
        }

        uint256 length = end - _offset;
        SensorReading[] memory result = new SensorReading[](length);

        for (uint256 i = 0; i < length; i++) {
            result[i] = sensorReadings[_offset + i];
        }

        return result;
    }

    /**
     * @notice Get control events with pagination.
     * @param _offset Starting position (0-based)
     * @param _limit Maximum number of events
     * @return Array of control events
     */
    function getControlEventsPaginated(
        uint256 _offset,
        uint256 _limit
    ) public view returns (ControlEvent[] memory) {
        require(_limit > 0, "Limit must be greater than 0");
        require(_offset < controlEvents.length, "Offset out of bounds");

        uint256 end = _offset + _limit;
        if (end > controlEvents.length) {
            end = controlEvents.length;
        }

        uint256 length = end - _offset;
        ControlEvent[] memory result = new ControlEvent[](length);

        for (uint256 i = 0; i < length; i++) {
            result[i] = controlEvents[_offset + i];
        }

        return result;
    }

    /**
     * @notice Get the number of AI results.
     */
    function getAIResultCount() public view returns (uint256) {
        return aiResults.length;
    }

    /**
     * @notice Get the number of control events.
     */
    function getControlEventCount() public view returns (uint256) {
        return controlEvents.length;
    }

    /**
     * @notice Get the number of off-chain data records.
     */
    function getOffchainDataCount() public view returns (uint256) {
        return offchainDataRecords.length;
    }

    /**
     * @notice Get device information by ID.
     * @param _deviceId Device ID
     * @return Device information
     */
    function getDevice(
        string memory _deviceId
    ) public view returns (Device memory) {
        require(
            bytes(devices[_deviceId].deviceId).length > 0,
            "Device not found"
        );
        return devices[_deviceId];
    }

    /**
     * @notice Get a list of all device IDs.
     * @return Array of device IDs
     */
    function getAllDeviceIds() public view returns (string[] memory) {
        return deviceIds;
    }

    /**
     * @notice Get the number of registered devices.
     */
    function getDeviceCount() public view returns (uint256) {
        return deviceIds.length;
    }

    /**
     * @notice Get current thresholds.
     * @return Control thresholds
     */
    function getThresholds() public view returns (Threshold memory) {
        return thresholds;
    }

    /**
     * @notice Check whether auto control is enabled.
     * @return Auto control status
     */
    function isAutoControlEnabled() public view returns (bool) {
        return thresholds.autoControlEnabled;
    }

    // =============================== //
    // ===== HELPER FUNCTIONS ===== //
    // =============================== //

    /**
     * @notice Find the first index where timestamp >= target (binary search).
     * @param timestamps Sorted array of timestamps
     * @param target Target timestamp
     * @return Index of first timestamp >= target
     */
    function _findFirstTimestampIndex(
        uint256[] memory timestamps,
        uint256 target
    ) internal pure returns (uint256) {
        if (timestamps.length == 0) return 0;

        uint256 left = 0;
        uint256 right = timestamps.length;

        while (left < right) {
            uint256 mid = left + (right - left) / 2;
            if (timestamps[mid] < target) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }

        return left;
    }

    /**
     * @notice Find the last index where timestamp <= target (binary search).
     * @param timestamps Sorted array of timestamps
     * @param target Target timestamp
     * @return Index of last timestamp <= target
     */
    function _findLastTimestampIndex(
        uint256[] memory timestamps,
        uint256 target
    ) internal pure returns (uint256) {
        if (timestamps.length == 0) return 0;

        uint256 left = 0;
        uint256 right = timestamps.length;

        while (left < right) {
            uint256 mid = left + (right - left) / 2;
            if (timestamps[mid] <= target) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }

        return left > 0 ? left - 1 : 0;
    }
}
