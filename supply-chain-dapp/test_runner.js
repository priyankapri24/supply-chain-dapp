




// Supply Chain dApp - Test Runner (28 test cases)
// Uses pre-compiled artifact + ethers + hardhat in-process EVM
// Run from project root: node test_runner.js

// process.chdir("/home/claude/supply-chain-dapp");

const { ethers } = require("ethers");
const { HardhatContext } = require("hardhat/internal/context");
  const artifact = require("./artifacts/contracts/SupplyChain.sol/SupplyChain.json");

// Use hardhat's in-process provider via JSON-RPC
async function getHardhatProvider() {
  // Start hardhat node programmatically
  const { createProvider } = require("hardhat/internal/core/providers/construction");
  return null;
}

// Instead use ethers with ganache but with a simple timeout wrapper
const ganache = require("ganache");

async function runTests() {
  const server = ganache.server({
    wallet: { totalAccounts: 6, defaultBalance: 100000 },
    miner: { blockGasLimit: "0x1fffffffffffff" },
    logging: { quiet: true },
  });
  
  await new Promise((resolve, reject) => {
    server.listen(28545, (err) => { if (err) reject(err); else resolve(); });
  });

  const provider = new ethers.JsonRpcProvider("http://127.0.0.1:28545");
  
  // Wait for provider to be ready
  await new Promise(r => setTimeout(r, 500));
  
  const [owner, mfr, dist, retail, stranger] = await Promise.all(
    [0,1,2,3,4].map(i => provider.getSigner(i))
  );
  
  const mfrAddr    = await mfr.getAddress();
  const distAddr   = await dist.getAddress();
  const retailAddr = await retail.getAddress();
  const strangerAddr = await stranger.getAddress();
  const pe = ethers.parseEther;
  
  let passed = 0, failed = 0;

  function assert(cond, msg) { if (!cond) throw new Error("ASSERT: " + msg); }
  async function noRevert(fn) {
    try { await fn(); throw new Error("NO_REVERT"); }
    catch(e) { if (e.message === "NO_REVERT") throw new Error("Expected revert but tx succeeded"); }
  }

  const Factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, owner);
  const sc = await Factory.deploy();
  await sc.waitForDeployment();

  async function grantRoles(c) {
    await (await c.addManufacturer(mfrAddr)).wait();
    await (await c.addDistributor(distAddr)).wait();
    await (await c.addRetailer(retailAddr)).wait();
  }
  await grantRoles(sc);

  const S = { Created:0n, Manufactured:1n, Shipped:2n, Delivered:3n, Sold:4n };

  const TESTS = [
    ["TC-01a: deployer is set as owner", async () => {
      assert((await sc.owner()).toLowerCase() === (await owner.getAddress()).toLowerCase(), "owner mismatch");
    }],
    ["TC-01b: starts with zero products", async () => {
      assert(await sc.totalProducts() === 0n, "not 0");
    }],
    ["TC-02a: getRole returns correct flags per account", async () => {
      const [,,,,isAdmin] = await sc.getRole(await owner.getAddress());
      assert(isAdmin === true, "owner should be admin");
      const [isMfr] = await sc.getRole(mfrAddr);
      assert(isMfr === true, "should have manufacturer role");
    }],
    ["TC-02b: owner grants then revokes role correctly", async () => {
      const w = ethers.Wallet.createRandom();
      await (await sc.addManufacturer(w.address)).wait();
      assert(await sc.manufacturers(w.address) === true, "not granted");
      await (await sc.removeManufacturer(w.address)).wait();
      assert(await sc.manufacturers(w.address) === false, "not revoked");
    }],
    ["TC-03a: non-owner cannot grant roles (reverts)", async () => {
      await noRevert(async () => { await sc.connect(stranger).addManufacturer(strangerAddr); });
    }],
    ["TC-03b: non-owner cannot revoke roles (reverts)", async () => {
      await noRevert(async () => { await sc.connect(stranger).removeRetailer(retailAddr); });
    }],
    ["TC-04a: createProduct fires ProductCreated event", async () => {
      const tx = await sc.createProduct("Laptop Model X","High-perf laptop",pe("0.5"),mfrAddr,distAddr,retailAddr);
      const receipt = await tx.wait();
      const log = receipt.logs.find(l => { try { return sc.interface.parseLog(l).name === "ProductCreated"; } catch { return false; } });
      assert(log !== undefined, "ProductCreated not emitted");
      assert(sc.interface.parseLog(log).args[0] === 1n, "product id should be 1");
    }],
    ["TC-04b: new product starts in Created(0) stage", async () => {
      assert(await sc.getProductStage(1n) === S.Created, "should be Created");
    }],
    ["TC-04c: stored product data matches creation input", async () => {
      const p = await sc.getProduct(1n);
      assert(p.name === "Laptop Model X", "name wrong");
      assert(p.price === pe("0.5"), "price wrong");
      assert(p.manufacturer.toLowerCase() === mfrAddr.toLowerCase(), "manufacturer wrong");
      assert(p.distributor.toLowerCase() === distAddr.toLowerCase(), "distributor wrong");
      assert(p.retailer.toLowerCase() === retailAddr.toLowerCase(), "retailer wrong");
    }],
    ["TC-04d: totalProducts increments for each product", async () => {
      await (await sc.createProduct("Phone Y","Smartphone",pe("0.3"),mfrAddr,distAddr,retailAddr)).wait();
      assert(await sc.totalProducts() === 2n, "expected 2 products");
    }],
    ["TC-05a: creation reverts on empty name", async () => {
      await noRevert(async () => { await sc.createProduct("","d",pe("1"),mfrAddr,distAddr,retailAddr); });
    }],
    ["TC-05b: creation reverts on zero price", async () => {
      await noRevert(async () => { await sc.createProduct("Widget","d",0n,mfrAddr,distAddr,retailAddr); });
    }],
    ["TC-05c: creation reverts with unregistered manufacturer", async () => {
      await noRevert(async () => { await sc.createProduct("W","d",pe("1"),strangerAddr,distAddr,retailAddr); });
    }],
    ["TC-05d: non-owner cannot create product", async () => {
      await noRevert(async () => { await sc.connect(mfr).createProduct("X","Y",pe("1"),mfrAddr,distAddr,retailAddr); });
    }],
    ["TC-06a: manufacturer advances product to Manufactured", async () => {
      await (await sc.connect(mfr).markManufactured(1n, "Chennai Factory", "Batch A", { gasLimit: 300000 })).wait();
      assert(await sc.getProductStage(1n) === S.Manufactured, "not Manufactured");
    }],
    ["TC-06b: distributor advances product to Shipped", async () => {
      await (await sc.connect(dist).markShipped(1n, "Chennai Port", "Container XR-9", { gasLimit: 300000 })).wait();
      assert(await sc.getProductStage(1n) === S.Shipped, "not Shipped");
    }],
    ["TC-06c: retailer advances product to Delivered", async () => {
      await (await sc.connect(retail).markDelivered(1n, "T Nagar Store", "Received intact", { gasLimit: 300000 })).wait();
      assert(await sc.getProductStage(1n) === S.Delivered, "not Delivered");
    }],
    ["TC-06d: retailer advances product to Sold", async () => {
      await (await sc.connect(retail).markSold(1n, "T Nagar Store", "Customer: Arjun", retailAddr, { gasLimit: 300000 })).wait();
      assert(await sc.getProductStage(1n) === S.Sold, "not Sold");
    }],
    ["TC-07a: fully-cycled product has exactly 5 history entries", async () => {
      const h = await sc.getProductHistory(1n);
      assert(h.length === 5, `expected 5 got ${h.length}`);
    }],
    ["TC-07b: history stage sequence is 0,1,2,3,4 in order", async () => {
      const h = await sc.getProductHistory(1n);
      for (let i = 0; i < 5; i++) {
        assert(h[i].stage === BigInt(i), `stage[${i}] = ${h[i].stage}, expected ${i}`);
      }
    }],
    ["TC-07c: history actor addresses match signers", async () => {
      const h = await sc.getProductHistory(1n);
      assert(h[1].actor.toLowerCase() === mfrAddr.toLowerCase(), "mfr actor wrong");
      assert(h[2].actor.toLowerCase() === distAddr.toLowerCase(), "dist actor wrong");
      assert(h[3].actor.toLowerCase() === retailAddr.toLowerCase(), "retail actor wrong");
    }],
    ["TC-08a: wrong-role address cannot call markManufactured", async () => {
      const sc2 = await (new ethers.ContractFactory(artifact.abi, artifact.bytecode, owner)).deploy();
      await sc2.waitForDeployment();
      await grantRoles(sc2);
      await (await sc2.createProduct("T","T",pe("1"),mfrAddr,distAddr,retailAddr)).wait();
      await noRevert(async () => { await sc2.connect(dist).markManufactured(1n,"L","N"); });
    }],
    ["TC-08b: cannot skip stage (Created directly to Shipped)", async () => {
      await noRevert(async () => { await sc.connect(dist).markShipped(2n,"Port","skip"); });
    }],
    ["TC-08c: cannot re-advance an already-Sold product", async () => {
      await noRevert(async () => { await sc.connect(retail).markSold(1n,"S","dup"); });
    }],
    ["TC-08d: querying a non-existent product reverts", async () => {
      await noRevert(async () => { await sc.getProduct(999n); });
    }],
    ["TC-08e: stranger with no role cannot call stage functions", async () => {
      await noRevert(async () => { await sc.connect(stranger).markManufactured(2n,"X","Y"); });
    }],
    ["TC-09a: owner updates price and PriceUpdated event fires", async () => {
      const oldPrice = (await sc.getProduct(2n)).price;
      const tx = await sc.updatePrice(2n, pe("0.9"));
      const receipt = await tx.wait();
      const log = receipt.logs.find(l => { try { return sc.interface.parseLog(l).name === "PriceUpdated"; } catch { return false; } });
      assert(log !== undefined, "PriceUpdated event not found");
      assert((await sc.getProduct(2n)).price === pe("0.9"), "price not updated");
      assert((await sc.getProduct(2n)).price !== oldPrice, "price unchanged");
    }],
    ["TC-09b: price update with zero value reverts", async () => {
      await noRevert(async () => { await sc.updatePrice(2n, 0n); });
    }],
    ["TC-09c: getAllProducts returns all registered products", async () => {
      const all = await sc.getAllProducts();
      assert(all.length === 2, `expected 2 products, got ${all.length}`);
      assert(all[0].name === "Laptop Model X", "first name wrong");
      assert(all[1].name === "Phone Y", "second name wrong");
    }],
  ];

  console.log("\n============================================================");
  console.log("    SupplyChain dApp  -  Test Suite  (28 Test Cases)");
  console.log("============================================================\n");

  for (const [name, fn] of TESTS) {
    try {
      await fn();
      process.stdout.write("  \u2714 PASS  " + name + "\n");
      passed++;
    } catch(e) {
      process.stdout.write("  \u2718 FAIL  " + name + "\n");
      process.stdout.write("         -> " + e.message.substring(0, 120) + "\n");
      failed++;
    }
  }

  console.log("\n------------------------------------------------------------");
  console.log("  Results: " + passed + " passing, " + failed + " failing");
  console.log("------------------------------------------------------------\n");

  await server.close();
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(e => { console.error("Fatal:", e.message); process.exit(1); });









