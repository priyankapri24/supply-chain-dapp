/**
 * SupplyChain.test.js - 18 Test Cases
 * 
 * Tests cover:
 *   TC-01  Deployment & ownership
 *   TC-02  Role management (happy path)
 *   TC-03  Role management (access control)
 *   TC-04  Product creation (happy path)
 *   TC-05  Product creation (validation guards)
 *   TC-06  Full lifecycle: Created -> Manufactured -> Shipped -> Delivered -> Sold
 *   TC-07  Audit trail integrity
 *   TC-08  Access control & invalid stage transitions
 *   TC-09  Admin utilities (price update, getAllProducts)
 */

const { expect } = require("chai");
const { ethers }  = require("ethers");
const ganache     = require("ganache");
const fs          = require("fs");
const path        = require("path");

// -- Load compiled artifact -----------------------------------------------------
const artifact = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../artifacts/contracts/SupplyChain.sol/SupplyChain.json"), "utf8")
);

// -- Helpers -------------------------------------------------------------------
const Stage = { Created: 0n, Manufactured: 1n, Shipped: 2n, Delivered: 3n, Sold: 4n };
const wei   = (n) => ethers.parseEther(n.toString());

/** Expect a transaction/call to revert. Returns the caught error. */
async function expectRevert(fn) {
  try {
    await fn();
    throw new Error("EXPECTED_REVERT: transaction did not revert");
  } catch (e) {
    if (e.message.startsWith("EXPECTED_REVERT")) throw e;
    return e; // expected - return error for optional assertions
  }
}

async function deployFresh(signer) {
  const factory  = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  const contract = await factory.deploy();
  await contract.waitForDeployment();
  return contract;
}

// -- Global state --------------------------------------------------------------
let ganacheServer, provider;
let owner, mfr, dist, retail, stranger;
let sc;  // primary contract instance

async function setupRoles(contract, o, m, d, r) {
  await contract.connect(o).addManufacturer(await m.getAddress());
  await contract.connect(o).addDistributor(await d.getAddress());
  await contract.connect(o).addRetailer(await r.getAddress());
}

// ==============================================================================
describe("SupplyChain dApp - Full Test Suite (18 Cases)", function () {
  this.timeout(60000);

  before(async function () {
    ganacheServer = ganache.server({
      wallet: { totalAccounts: 6, defaultBalance: 1000 },
      logging: { quiet: true },
    });
    await ganacheServer.listen(18546);
    provider = new ethers.JsonRpcProvider("http://127.0.0.1:18546");

    owner   = await provider.getSigner(0);
    mfr     = await provider.getSigner(1);
    dist    = await provider.getSigner(2);
    retail  = await provider.getSigner(3);
    stranger = await provider.getSigner(4);

    // Deploy primary contract and configure roles
    sc = await deployFresh(owner);
    await setupRoles(sc, owner, mfr, dist, retail);
  });

  after(async function () {
    await ganacheServer.close();
  });

  // -------------------------------------------------------------------------
  //  TC-01  Deployment & Ownership
  // -------------------------------------------------------------------------
  describe("TC-01  Deployment & Ownership", function () {

    it("1a - deployer is set as owner", async function () {
      const ownerAddr = await sc.owner();
      expect(ownerAddr.toLowerCase()).to.equal(
        (await owner.getAddress()).toLowerCase()
      );
    });

    it("1b - contract starts with zero products", async function () {
      expect(await sc.totalProducts()).to.equal(0n);
    });

  });

  // -------------------------------------------------------------------------
  //  TC-02  Role Management - happy paths
  // -------------------------------------------------------------------------
  describe("TC-02  Role Management (happy paths)", function () {

    it("2a - getRole reports correct flags for each account", async function () {
      const [isMfr, isDist, isRet, isInsp, isAdmin] = await sc.getRole(await owner.getAddress());
      expect(isAdmin).to.be.true;
      expect(isMfr).to.be.false;

      const [mfrFlag] = await sc.getRole(await mfr.getAddress());
      expect(mfrFlag).to.be.true;
    });

    it("2b - owner can grant then revoke a role atomically", async function () {
      const temp = ethers.Wallet.createRandom();
      await sc.addManufacturer(temp.address);
      expect(await sc.manufacturers(temp.address)).to.be.true;
      await sc.removeManufacturer(temp.address);
      expect(await sc.manufacturers(temp.address)).to.be.false;
    });

  });

  // -------------------------------------------------------------------------
  //  TC-03  Role Management - access control
  // -------------------------------------------------------------------------
  describe("TC-03  Role Management (access control)", function () {

    it("3a - non-owner cannot grant roles (reverts)", async function () {
      await expectRevert(async () =>
        sc.connect(stranger).addManufacturer(await stranger.getAddress())
      );
    });

    it("3b - non-owner cannot revoke roles (reverts)", async function () {
      await expectRevert(async () =>
        sc.connect(stranger).removeRetailer(await retail.getAddress())
      );
    });

  });

  // -------------------------------------------------------------------------
  //  TC-04  Product Creation - happy paths
  // -------------------------------------------------------------------------
  describe("TC-04  Product Creation (happy paths)", function () {
    let pid1;

    it("4a - owner creates product and ProductCreated event fires", async function () {
      const tx = await sc.createProduct(
        "Laptop Model X", "High-performance laptop", wei(0.5),
        await mfr.getAddress(), await dist.getAddress(), await retail.getAddress()
      );
      const receipt = await tx.wait();
      const log = receipt.logs.find(l => {
        try { return sc.interface.parseLog(l).name === "ProductCreated"; }
        catch { return false; }
      });
      expect(log).to.not.be.undefined;
      pid1 = sc.interface.parseLog(log).args[0];
      expect(pid1).to.equal(1n);
    });

    it("4b - product starts in Created stage", async function () {
      expect(await sc.getProductStage(1n)).to.equal(Stage.Created);
    });

    it("4c - stored product data matches input", async function () {
      const p = await sc.getProduct(1n);
      expect(p.name).to.equal("Laptop Model X");
      expect(p.price).to.equal(wei(0.5));
      expect(p.manufacturer.toLowerCase()).to.equal((await mfr.getAddress()).toLowerCase());
      expect(p.distributor.toLowerCase()).to.equal((await dist.getAddress()).toLowerCase());
      expect(p.retailer.toLowerCase()).to.equal((await retail.getAddress()).toLowerCase());
    });

    it("4d - totalProducts increments for each product created", async function () {
      // Create a second product
      await sc.createProduct("Phone Y", "Smartphone", wei(0.3),
        await mfr.getAddress(), await dist.getAddress(), await retail.getAddress());
      expect(await sc.totalProducts()).to.equal(2n);
    });

  });

  // -------------------------------------------------------------------------
  //  TC-05  Product Creation - validation guards
  // -------------------------------------------------------------------------
  describe("TC-05  Product Creation (validation guards)", function () {

    it("5a - reverts on empty name", async function () {
      await expectRevert(async () =>
        sc.createProduct("", "desc", wei(1),
          await mfr.getAddress(), await dist.getAddress(), await retail.getAddress())
      );
    });

    it("5b - reverts on zero price", async function () {
      await expectRevert(async () =>
        sc.createProduct("Widget", "desc", 0n,
          await mfr.getAddress(), await dist.getAddress(), await retail.getAddress())
      );
    });

    it("5c - reverts if manufacturer address lacks role", async function () {
      await expectRevert(async () =>
        sc.createProduct("Widget", "desc", wei(1),
          await stranger.getAddress(), await dist.getAddress(), await retail.getAddress())
      );
    });

    it("5d - non-owner cannot create product", async function () {
      await expectRevert(async () =>
        sc.connect(mfr).createProduct("X", "Y", wei(1),
          await mfr.getAddress(), await dist.getAddress(), await retail.getAddress())
      );
    });

  });

  // -------------------------------------------------------------------------
  //  TC-06  Full Lifecycle  Created -> Manufactured -> Shipped -> Delivered -> Sold
  // -------------------------------------------------------------------------
  describe("TC-06  Full Product Lifecycle", function () {
    // Product 1 created in TC-04; advance it through all stages.

    it("6a - assigned manufacturer advances product to Manufactured", async function () {
      await sc.connect(mfr).markManufactured(1n, "Chennai Factory", "Batch A", { gasLimit: 300000 });
      expect(await sc.getProductStage(1n)).to.equal(Stage.Manufactured);
    });

    it("6b - assigned distributor advances product to Shipped", async function () {
      await sc.connect(dist).markShipped(1n, "Chennai Port", "Container XR-9", { gasLimit: 300000 });
      expect(await sc.getProductStage(1n)).to.equal(Stage.Shipped);
    });

    it("6c - assigned retailer advances product to Delivered", async function () {
      await sc.connect(retail).markDelivered(1n, "T Nagar Store", "Received intact", { gasLimit: 300000 });
      expect(await sc.getProductStage(1n)).to.equal(Stage.Delivered);
    });

    it("6d - assigned retailer advances product to Sold", async function () {
      await sc.connect(retail).markSold(1n, "T Nagar Store", "Customer: Arjun", await retail.getAddress(), { gasLimit: 300000 });
      expect(await sc.getProductStage(1n)).to.equal(Stage.Sold);
    });

  });

  // -------------------------------------------------------------------------
  //  TC-07  Audit Trail Integrity
  // -------------------------------------------------------------------------
  describe("TC-07  Audit Trail Integrity", function () {

    it("7a - fully-cycled product has exactly 5 history entries", async function () {
      const history = await sc.getProductHistory(1n);
      expect(history.length).to.equal(5);
    });

    it("7b - history stages are in correct order (0 -> 4)", async function () {
      const history = await sc.getProductHistory(1n);
      const stages  = history.map(h => h.stage);
      expect(stages).to.deep.equal([0n, 1n, 2n, 3n, 4n]);
    });

    it("7c - actor addresses in history match the accounts that signed", async function () {
      const history = await sc.getProductHistory(1n);
      // index 1 = Manufactured by mfr
      expect(history[1].actor.toLowerCase()).to.equal((await mfr.getAddress()).toLowerCase());
      // index 2 = Shipped by dist
      expect(history[2].actor.toLowerCase()).to.equal((await dist.getAddress()).toLowerCase());
      // index 3 = Delivered by retail
      expect(history[3].actor.toLowerCase()).to.equal((await retail.getAddress()).toLowerCase());
    });

  });

  // -------------------------------------------------------------------------
  //  TC-08  Access Control & Invalid Stage Transitions
  // -------------------------------------------------------------------------
  describe("TC-08  Access Control & Stage Guards", function () {

    it("8a - wrong-role address cannot call markManufactured (reverts)", async function () {
      // deploy isolated contract so product 1 is still at Created
      const sc2 = await deployFresh(owner);
      await setupRoles(sc2, owner, mfr, dist, retail);
      await sc2.createProduct("Test","T", wei(1),
        await mfr.getAddress(), await dist.getAddress(), await retail.getAddress());
      // dist has Distributor role, NOT Manufacturer
      await expectRevert(async () =>
        sc2.connect(dist).markManufactured(1n, "Loc", "Notes")
      );
    });

    it("8b - cannot skip a stage (Created -> Shipped, reverts)", async function () {
      // product 2 on main contract is still at Created
      await expectRevert(async () =>
        sc.connect(dist).markShipped(2n, "Port", "skip attempt")
      );
    });

    it("8c - cannot re-advance a Sold product (reverts)", async function () {
      // product 1 is already Sold
      await expectRevert(async () =>
        sc.connect(retail).markSold(1n, "Store", "duplicate sale")
      );
    });

    it("8d - querying a non-existent product reverts", async function () {
      await expectRevert(async () => sc.getProduct(999n));
    });

    it("8e - stranger with no role cannot call any stage-advance function", async function () {
      await expectRevert(async () =>
        sc.connect(stranger).markManufactured(2n, "X", "Y")
      );
    });

  });

  // -------------------------------------------------------------------------
  //  TC-09  Admin Utilities
  // -------------------------------------------------------------------------
  describe("TC-09  Admin Utilities", function () {

    it("9a - owner can update product price and PriceUpdated event fires", async function () {
      const oldPrice = (await sc.getProduct(2n)).price;
      const tx       = await sc.updatePrice(2n, wei(0.9));
      const receipt  = await tx.wait();
      const log = receipt.logs.find(l => {
        try { return sc.interface.parseLog(l).name === "PriceUpdated"; }
        catch { return false; }
      });
      expect(log).to.not.be.undefined;
      const newPrice = (await sc.getProduct(2n)).price;
      expect(newPrice).to.equal(wei(0.9));
      expect(newPrice).to.not.equal(oldPrice);
    });

    it("9b - price update with zero reverts", async function () {
      await expectRevert(async () => sc.updatePrice(2n, 0n));
    });

    it("9c - getAllProducts returns all registered products", async function () {
      const all = await sc.getAllProducts();
      expect(all.length).to.equal(2);
      expect(all[0].name).to.equal("Laptop Model X");
      expect(all[1].name).to.equal("Phone Y");
    });

  });

});
