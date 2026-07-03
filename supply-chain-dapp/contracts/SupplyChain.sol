// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SupplyChain
 * @notice Tracks products through a supply chain on the blockchain.
 *         Roles: Admin → Manufacturer → Distributor → Retailer → Sold (to Customer)
 *         Added: Inspectors (Certifications), Product Recalls
 */
contract SupplyChain {

    enum Stage { Created, Manufactured, Shipped, Delivered, Sold }

    struct Product {
        uint256 id;
        string  name;
        string  description;
        uint256 price;
        address manufacturer;
        address distributor;
        address retailer;
        address customer;
        Stage   stage;
        uint256 createdAt;
        uint256 updatedAt;
        bool    isRecalled;
        bool    exists;
    }

    struct TrackingEvent {
        Stage   stage;
        address actor;
        string  location;
        string  notes;
        uint256 timestamp;
    }

    address public owner;
    uint256 private _productCounter;

    mapping(uint256 => Product)         private _products;
    mapping(uint256 => TrackingEvent[]) private _history;
    mapping(uint256 => string[])        private _certifications;

    mapping(address => bool) public manufacturers;
    mapping(address => bool) public distributors;
    mapping(address => bool) public retailers;
    mapping(address => bool) public inspectors;

    event ProductCreated(uint256 indexed productId, string name, address indexed manufacturer, uint256 price, uint256 timestamp);
    event StageUpdated(uint256 indexed productId, Stage oldStage, Stage newStage, address indexed actor, string location, uint256 timestamp);
    event RoleGranted(address indexed account, string role);
    event RoleRevoked(address indexed account, string role);
    event PriceUpdated(uint256 indexed productId, uint256 oldPrice, uint256 newPrice);
    event ProductCertified(uint256 indexed productId, string certification, address indexed inspector);
    event ProductRecalled(uint256 indexed productId, string reason, address indexed actor);

    error NotOwner();
    error NotManufacturer();
    error NotDistributor();
    error NotRetailer();
    error NotInspector();
    error ProductNotFound(uint256 id);
    error InvalidStageTransition(Stage current, Stage attempted);
    error EmptyName();
    error ZeroPrice();
    error NotAssignedActor();
    error ProductIsRecalled(uint256 id);
    error InvalidAddress();

    modifier onlyOwner() { if (msg.sender != owner) revert NotOwner(); _; }
    modifier onlyManufacturer() { if (!manufacturers[msg.sender]) revert NotManufacturer(); _; }
    modifier onlyDistributor()  { if (!distributors[msg.sender])  revert NotDistributor();  _; }
    modifier onlyRetailer()     { if (!retailers[msg.sender])     revert NotRetailer();     _; }
    modifier onlyInspector()    { if (!inspectors[msg.sender])    revert NotInspector();    _; }
    modifier productExists(uint256 id) { if (!_products[id].exists) revert ProductNotFound(id); _; }
    modifier notRecalled(uint256 id) { if (_products[id].isRecalled) revert ProductIsRecalled(id); _; }

    constructor() { owner = msg.sender; }

    // ── Role Management ──────────────────────────────────────────

    function addManufacturer(address a) external onlyOwner { manufacturers[a] = true;  emit RoleGranted(a, "Manufacturer"); }
    function removeManufacturer(address a) external onlyOwner { manufacturers[a] = false; emit RoleRevoked(a, "Manufacturer"); }
    function addDistributor(address a)   external onlyOwner { distributors[a]  = true;  emit RoleGranted(a, "Distributor"); }
    function removeDistributor(address a) external onlyOwner { distributors[a] = false; emit RoleRevoked(a, "Distributor"); }
    function addRetailer(address a)      external onlyOwner { retailers[a]     = true;  emit RoleGranted(a, "Retailer"); }
    function removeRetailer(address a)   external onlyOwner { retailers[a]     = false; emit RoleRevoked(a, "Retailer"); }
    function addInspector(address a)     external onlyOwner { inspectors[a]    = true;  emit RoleGranted(a, "Inspector"); }
    function removeInspector(address a)  external onlyOwner { inspectors[a]    = false; emit RoleRevoked(a, "Inspector"); }

    // ── Product Lifecycle ─────────────────────────────────────────

    function createProduct(
        string calldata name, string calldata description, uint256 price,
        address manufacturer, address distributor, address retailer
    ) external onlyOwner returns (uint256) {
        if (bytes(name).length == 0)      revert EmptyName();
        if (price == 0)                   revert ZeroPrice();
        if (!manufacturers[manufacturer]) revert NotManufacturer();
        if (!distributors[distributor])   revert NotDistributor();
        if (!retailers[retailer])         revert NotRetailer();

        _productCounter++;
        uint256 id = _productCounter;
        _products[id] = Product(id, name, description, price, manufacturer, distributor, retailer, address(0), Stage.Created, block.timestamp, block.timestamp, false, true);
        _history[id].push(TrackingEvent(Stage.Created, msg.sender, "Origin", "Product registered", block.timestamp));
        emit ProductCreated(id, name, manufacturer, price, block.timestamp);
        return id;
    }

    function markManufactured(uint256 pid, string calldata loc, string calldata notes)
        external onlyManufacturer productExists(pid) notRecalled(pid)
    {
        Product storage p = _products[pid];
        if (p.manufacturer != msg.sender) revert NotAssignedActor();
        if (p.stage != Stage.Created)     revert InvalidStageTransition(p.stage, Stage.Manufactured);
        Stage old = p.stage; p.stage = Stage.Manufactured; p.updatedAt = block.timestamp;
        _history[pid].push(TrackingEvent(Stage.Manufactured, msg.sender, loc, notes, block.timestamp));
        emit StageUpdated(pid, old, Stage.Manufactured, msg.sender, loc, block.timestamp);
    }

    function markShipped(uint256 pid, string calldata loc, string calldata notes)
        external onlyDistributor productExists(pid) notRecalled(pid)
    {
        Product storage p = _products[pid];
        if (p.distributor != msg.sender)   revert NotAssignedActor();
        if (p.stage != Stage.Manufactured) revert InvalidStageTransition(p.stage, Stage.Shipped);
        Stage old = p.stage; p.stage = Stage.Shipped; p.updatedAt = block.timestamp;
        _history[pid].push(TrackingEvent(Stage.Shipped, msg.sender, loc, notes, block.timestamp));
        emit StageUpdated(pid, old, Stage.Shipped, msg.sender, loc, block.timestamp);
    }

    function markDelivered(uint256 pid, string calldata loc, string calldata notes)
        external onlyRetailer productExists(pid) notRecalled(pid)
    {
        Product storage p = _products[pid];
        if (p.retailer != msg.sender) revert NotAssignedActor();
        if (p.stage != Stage.Shipped) revert InvalidStageTransition(p.stage, Stage.Delivered);
        Stage old = p.stage; p.stage = Stage.Delivered; p.updatedAt = block.timestamp;
        _history[pid].push(TrackingEvent(Stage.Delivered, msg.sender, loc, notes, block.timestamp));
        emit StageUpdated(pid, old, Stage.Delivered, msg.sender, loc, block.timestamp);
    }

    function markSold(uint256 pid, string calldata loc, string calldata notes, address customer)
        external onlyRetailer productExists(pid) notRecalled(pid)
    {
        if (customer == address(0)) revert InvalidAddress();
        Product storage p = _products[pid];
        if (p.retailer != msg.sender)   revert NotAssignedActor();
        if (p.stage != Stage.Delivered) revert InvalidStageTransition(p.stage, Stage.Sold);
        Stage old = p.stage; p.stage = Stage.Sold; p.updatedAt = block.timestamp; p.customer = customer;
        _history[pid].push(TrackingEvent(Stage.Sold, msg.sender, loc, notes, block.timestamp));
        emit StageUpdated(pid, old, Stage.Sold, msg.sender, loc, block.timestamp);
    }

    // ── Advanced Features ─────────────────────────────────────────

    function certifyProduct(uint256 pid, string calldata certName) external onlyInspector productExists(pid) notRecalled(pid) {
        if (bytes(certName).length == 0) revert EmptyName();
        _certifications[pid].push(certName);
        emit ProductCertified(pid, certName, msg.sender);
    }

    function recallProduct(uint256 pid, string calldata reason) external productExists(pid) notRecalled(pid) {
        Product storage p = _products[pid];
        if (msg.sender != owner && msg.sender != p.manufacturer) revert NotOwner(); // Only admin or manufacturer can recall
        p.isRecalled = true;
        p.updatedAt = block.timestamp;
        _history[pid].push(TrackingEvent(p.stage, msg.sender, "GLOBAL", string.concat("RECALL: ", reason), block.timestamp));
        emit ProductRecalled(pid, reason, msg.sender);
    }

    function updatePrice(uint256 pid, uint256 newPrice) external onlyOwner productExists(pid) notRecalled(pid) {
        if (newPrice == 0) revert ZeroPrice();
        uint256 old = _products[pid].price;
        _products[pid].price = newPrice;
        emit PriceUpdated(pid, old, newPrice);
    }

    // ── View Functions ────────────────────────────────────────────

    function getProduct(uint256 pid) external view productExists(pid) returns (Product memory) {
        return _products[pid];
    }

    function getProductHistory(uint256 pid) external view productExists(pid) returns (TrackingEvent[] memory) {
        return _history[pid];
    }

    function getProductCertifications(uint256 pid) external view productExists(pid) returns (string[] memory) {
        return _certifications[pid];
    }

    function getProductStage(uint256 pid) external view productExists(pid) returns (Stage) {
        return _products[pid].stage;
    }

    function totalProducts() external view returns (uint256) { return _productCounter; }

    function getAllProducts() external view returns (Product[] memory) {
        Product[] memory result = new Product[](_productCounter);
        for (uint256 i = 1; i <= _productCounter; i++) result[i-1] = _products[i];
        return result;
    }

    function getRole(address account) external view returns (bool isManufacturer, bool isDistributor, bool isRetailer, bool isInspector, bool isAdmin) {
        return (manufacturers[account], distributors[account], retailers[account], inspectors[account], account == owner);
    }
}
