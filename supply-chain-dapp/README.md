# ChainTrack — Decentralized Supply Chain Tracker dApp

> A full-stack blockchain application that tracks products through a supply chain using Ethereum smart contracts, React frontend, and MetaMask wallet integration.
> Built to production standards — ready to deploy on Sepolia testnet and showcase on your resume.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture — What is a dApp?](#2-architecture--what-is-a-dapp)
3. [Folder Structure](#3-folder-structure)
4. [Smart Contract Deep Dive](#4-smart-contract-deep-dive)
5. [Test Suite — 29 Test Cases](#5-test-suite--29-test-cases)
6. [Frontend Overview](#6-frontend-overview)
7. [Prerequisites](#7-prerequisites)
8. [Installation](#8-installation)
9. [Running the dApp Locally](#9-running-the-dapp-locally)
10. [Deploying to Sepolia Testnet](#10-deploying-to-sepolia-testnet)
11. [MetaMask Setup Guide](#11-metamask-setup-guide)
12. [How to Use the dApp](#12-how-to-use-the-dapp)
13. [Security Best Practices Used](#13-security-best-practices-used)
14. [Resume Talking Points](#14-resume-talking-points)
15. [Technologies Used](#15-technologies-used)

---

## 1. Project Overview

ChainTrack records a product's journey through four supply chain roles on the Ethereum blockchain:

```
Admin ─► Manufacturer ─► Distributor ─► Retailer ─► Consumer
         (Manufactured)   (Shipped)     (Delivered)  (Sold)
```

Every stage transition is:
- **Immutable** — once written to the blockchain, it cannot be changed or deleted
- **Transparent** — anyone can verify the full history of any product
- **Permissioned** — only the wallet assigned to each role can advance that stage
- **Auditable** — every event is timestamped with the actor's address and location

---

## 2. Architecture — What is a dApp?

A traditional app has three layers. A dApp replaces the backend with a smart contract:

| Layer | Traditional App | This dApp |
|---|---|---|
| **Frontend** | React.js website | `frontend/index.html` (React + Ethers.js) |
| **Backend** | Node.js server + database | `SupplyChain.sol` (Solidity smart contract) |
| **Storage** | PostgreSQL / MongoDB | Ethereum blockchain (permanent, decentralized) |
| **Wallet** | Username + Password | MetaMask (signs transactions with private key) |

### How a transaction flows:

```
User clicks "Mark Shipped"
       │
       ▼
React Frontend (index.html)
  └─ ethers.js formats the transaction
       │
       ▼
MetaMask popup (user signs with private key)
       │
       ▼
Ethereum Node (local Hardhat / Sepolia testnet)
       │
       ▼
SupplyChain.sol runs markShipped()
  └─ Validates role, stage, and actor
  └─ Updates product stage to Shipped
  └─ Records TrackingEvent in history
  └─ Emits StageUpdated event
       │
       ▼
Frontend reads new state and updates UI
```

### Code storage — GitHub
All code must be on GitHub. A recruiter's first action is to check your profile.
See [Resume Talking Points](#14-resume-talking-points) for how to present this project.

---

## 3. Folder Structure

```
supply-chain-dapp/
│
├── contracts/
│   └── SupplyChain.sol         # Main smart contract (Solidity 0.8.20)
│
├── scripts/
│   └── deploy.js               # Hardhat deploy script
│
├── test/
│   └── SupplyChain.test.js     # Mocha test suite (for Hardhat)
│
├── test_runner.js              # Standalone test runner (no solc download needed)
│
├── artifacts/
│   └── SupplyChain.json        # Compiled ABI + bytecode (auto-generated)
│
├── frontend/
│   └── index.html              # Complete React dApp (single file, no build needed)
│
├── hardhat.config.js           # Hardhat configuration
├── package.json                # Node.js dependencies
└── README.md                   # This file
```

---

## 4. Smart Contract Deep Dive

**File:** `contracts/SupplyChain.sol`

### Data Structures

```solidity
// The 5 stages of a product's life
enum Stage { Created, Manufactured, Shipped, Delivered, Sold }

// Complete product record stored on-chain
struct Product {
    uint256 id;
    string  name;
    string  description;
    uint256 price;          // in wei (1 ETH = 10^18 wei)
    address manufacturer;   // wallet that can mark Manufactured
    address distributor;    // wallet that can mark Shipped
    address retailer;       // wallet that can mark Delivered/Sold
    Stage   stage;
    uint256 createdAt;      // Unix timestamp
    uint256 updatedAt;
    bool    exists;         // used to detect non-existent IDs
}

// One entry in the audit trail (immutable history)
struct TrackingEvent {
    Stage   stage;
    address actor;          // who performed this action
    string  location;       // physical location string
    string  notes;          // any additional notes
    uint256 timestamp;
}
```

### Role System

There are four roles. Only wallets with the correct role can call the matching function:

| Role | Function | Who assigns it |
|---|---|---|
| Admin (owner) | `createProduct`, `updatePrice`, role management | Deployer wallet |
| Manufacturer | `markManufactured` | Admin |
| Distributor | `markShipped` | Admin |
| Retailer | `markDelivered`, `markSold` | Admin |

### Custom Errors (gas-efficient)

This contract uses Solidity custom errors instead of string reverts:
```solidity
error NotOwner();
error NotManufacturer();
error InvalidStageTransition(Stage current, Stage attempted);
error ProductNotFound(uint256 id);
// ... etc.
```
Custom errors cost ~50% less gas than `require("string message")`.

### Events

All state changes emit events. The frontend listens to these for real-time updates:
```solidity
event ProductCreated(uint256 indexed productId, string name, address indexed manufacturer, uint256 price, uint256 timestamp);
event StageUpdated(uint256 indexed productId, Stage oldStage, Stage newStage, address indexed actor, string location, uint256 timestamp);
event RoleGranted(address indexed account, string role);
event PriceUpdated(uint256 indexed productId, uint256 oldPrice, uint256 newPrice);
```

### Key Functions

| Function | Who can call | What it does |
|---|---|---|
| `createProduct(...)` | Admin | Registers a new product at stage 0 |
| `markManufactured(pid, loc, notes)` | Assigned Manufacturer | Stage 0 → 1 |
| `markShipped(pid, loc, notes)` | Assigned Distributor | Stage 1 → 2 |
| `markDelivered(pid, loc, notes)` | Assigned Retailer | Stage 2 → 3 |
| `markSold(pid, loc, notes)` | Assigned Retailer | Stage 3 → 4 |
| `getProduct(pid)` | Anyone | Returns full product struct |
| `getProductHistory(pid)` | Anyone | Returns full audit trail array |
| `getAllProducts()` | Anyone | Returns all products |
| `getRole(address)` | Anyone | Returns role flags for any address |
| `updatePrice(pid, price)` | Admin | Corrects product price |

---

## 5. Test Suite — 29 Test Cases

**File:** `test/SupplyChain.test.js` (Mocha format)
**Runner:** `test_runner.js` (standalone, no external compiler needed)

### Test Coverage Map

| Group | Cases | What is tested |
|---|---|---|
| **TC-01** Deployment | 2 | Deployer set as owner; starts with 0 products |
| **TC-02** Role Management (happy) | 2 | getRole flags correct; grant + revoke cycle |
| **TC-03** Role Management (access) | 2 | Non-owner cannot grant or revoke roles |
| **TC-04** Product Creation (happy) | 4 | Event emission; Created stage; stored data; counter increment |
| **TC-05** Product Creation (guard) | 4 | Empty name; zero price; unregistered mfr; non-owner attempt |
| **TC-06** Full Lifecycle | 4 | Each of the 4 stage transitions succeeds |
| **TC-07** Audit Trail | 3 | 5 entries; correct order; correct actors |
| **TC-08** Access Control | 5 | Wrong-role; skipped stage; re-advancing Sold; non-existent ID; no-role stranger |
| **TC-09** Admin Utilities | 3 | Price update + event; zero price guard; getAllProducts |

### Running the Tests

```bash
# Run all 29 tests (uses Ganache in-process — no external node needed)
node test_runner.js

# Expected output:
# ============================================================
#     SupplyChain dApp  -  Test Suite  (29 Test Cases)
# ============================================================
#
#   ✔ PASS  TC-01a: deployer is set as owner
#   ✔ PASS  TC-01b: starts with zero products
#   ... (29 tests)
#
# ------------------------------------------------------------
#   Results: 29 passing, 0 failing
# ------------------------------------------------------------
```

### Running with Hardhat (after local node is running)

```bash
# Terminal 1: Start local blockchain
npx hardhat node

# Terminal 2: Run tests
npx hardhat test
```

---

## 6. Frontend Overview

**File:** `frontend/index.html`

A single HTML file containing the complete React dApp. No build step needed.

### Features

- **MetaMask wallet connect** — detects your role automatically on connect
- **Role-based UI** — Admin sees Create Product + Manage Roles tabs; others see only Products
- **Product grid** — all products with visual stage tracker and action buttons
- **Stage advancement** — each role sees a "Mark [next stage]" button on their assigned products
- **History modal** — click History on any product to see the full audit timeline
- **Product search** — look up any product by ID
- **Live stats bar** — counts by stage at the top

### Tech stack in the frontend

| Tool | Purpose |
|---|---|
| React 18 | UI framework (via CDN — no Node.js needed in browser) |
| Ethers.js 6 | Communicate with smart contract; sign transactions |
| MetaMask | Wallet — holds private key; signs and broadcasts transactions |
| Vanilla CSS | Custom dark theme (no CSS framework dependency) |

---

## 7. Prerequisites

| Tool | Version | Install link |
|---|---|---|
| Node.js | 18+ | https://nodejs.org |
| npm | 8+ | Comes with Node.js |
| MetaMask | Latest | https://metamask.io |
| Git | Any | https://git-scm.com |

---

## 8. Installation

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/supply-chain-dapp.git
cd supply-chain-dapp

# 2. Install all dependencies
npm install

# 3. Verify the smart contract compiles
node -e "
  const solc = require('solc');
  const fs = require('fs');
  const src = fs.readFileSync('contracts/SupplyChain.sol','utf8');
  const out = JSON.parse(solc.compile(JSON.stringify({
    language:'Solidity',
    sources:{'SC.sol':{content:src}},
    settings:{outputSelection:{'*':{'*':['abi','evm.bytecode']}}}
  })));
  if (out.errors?.filter(e=>e.severity==='error').length)
    console.error('Compile errors!');
  else
    console.log('Contract compiled successfully.');
"

# 4. Run all 29 tests
node test_runner.js
```

---

## 9. Running the dApp Locally

### Step 1 — Start local blockchain

```bash
npx hardhat node
```

This starts a local Ethereum node at `http://127.0.0.1:8545` and prints 20 test accounts with their private keys. **Copy the private keys for accounts 0–3** — you'll need them for MetaMask.

### Step 2 — Deploy the contract

Open a second terminal:
```bash
npx hardhat run scripts/deploy.js --network localhost
```

Output:
```
Deploying with account: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
SupplyChain deployed to: 0x5FbDB2315678afecb367f032d93F642f64180aa3

Dev seed roles granted:
  Manufacturer: 0x70997970C51812dc3A010C7d01b50e0d17dc79C8
  Distributor : 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
  Retailer    : 0x90F79bf6EB2c4f870365E785982E1f101E93b906
```

### Step 3 — Update the contract address in frontend

Open `frontend/index.html` and update line:
```js
const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
// Replace with the address printed by the deploy script
```

### Step 4 — Open the frontend

```bash
# Option A: Simple HTTP server
npx http-server frontend -p 3000 -o

# Option B: Python (if installed)
python3 -m http.server 3000 --directory frontend

# Option C: Just open the file directly in Chrome
open frontend/index.html
```

### Step 5 — Connect MetaMask to localhost

See [MetaMask Setup Guide](#11-metamask-setup-guide) below.

---

## 10. Deploying to Sepolia Testnet

### Step 1 — Get Sepolia ETH

Visit https://sepoliafaucet.com and paste your MetaMask wallet address. You'll receive free test ETH.

### Step 2 — Get an RPC URL

Sign up at https://infura.io or https://alchemy.com and create a project. Copy the Sepolia RPC URL.

### Step 3 — Configure environment

```bash
# Create .env file (never commit this to GitHub!)
cat > .env << 'EOF'
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID
PRIVATE_KEY=your_metamask_private_key_here
ETHERSCAN_API_KEY=your_etherscan_api_key
EOF
```

### Step 4 — Update hardhat.config.js

Uncomment the Sepolia section:
```js
require("dotenv").config();

module.exports = {
  solidity: "0.8.20",
  networks: {
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL,
      accounts: [process.env.PRIVATE_KEY],
    },
  },
};
```

```bash
npm install dotenv
```

### Step 5 — Deploy

```bash
npx hardhat run scripts/deploy.js --network sepolia
```

Your contract is now **live on a public testnet**. Paste the address in `frontend/index.html` and the dApp will work for anyone with MetaMask.

> **Resume tip:** A live Sepolia deployment with a working frontend URL is extremely impressive for a fresher portfolio.

---

## 11. MetaMask Setup Guide

### Add Localhost Network

1. Open MetaMask → click network dropdown → "Add network"
2. Fill in:
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency Symbol: `ETH`

### Import Test Accounts

When you run `npx hardhat node`, it prints private keys for 20 accounts.
Import them into MetaMask:
1. MetaMask → top-right menu → "Import account"
2. Paste the private key
3. Repeat for accounts 0 (Admin), 1 (Manufacturer), 2 (Distributor), 3 (Retailer)

Now you can switch between accounts to test different roles.

---

## 12. How to Use the dApp

### As Admin (Account 0)

1. Connect wallet → role badge shows "Admin"
2. Go to **Manage Roles** tab → grant Manufacturer/Distributor/Retailer to other addresses
3. Go to **Create Product** tab → fill in product details + role addresses → submit
4. MetaMask will pop up → click Confirm
5. Product appears in the Products grid at "Created" stage

### As Manufacturer (Account 1)

1. Connect wallet → role badge shows "Manufacturer"
2. Find your assigned product in the Products grid
3. Click "Mark Manufactured" → enter factory location and notes → Confirm
4. Product advances to "Manufactured" stage

### As Distributor (Account 2)

1. Connect wallet → role badge shows "Distributor"
2. Click "Mark Shipped" on your assigned product → enter port/location → Confirm

### As Retailer (Account 3)

1. Connect wallet → role badge shows "Retailer"
2. Click "Mark Delivered" → then "Mark Sold" on your assigned product

### Viewing History (anyone)

1. Click "History" button on any product card
2. A modal shows the complete audit trail with timestamps, actors, and locations

---

## 13. Security Best Practices Used

| Practice | Where applied |
|---|---|
| Role-based access control | Modifiers on all state-changing functions |
| Assigned-actor checks | Each stage verifier checks `msg.sender == p.role_address` |
| Custom errors (gas-efficient) | All reverts use custom errors instead of string messages |
| Input validation | Empty name, zero price, unregistered addresses all checked |
| Event emission | Every state change emits an indexed event for off-chain tracking |
| No reentrancy risk | No ETH transfers in state-changing functions |
| Stage guard | `InvalidStageTransition` error prevents skipping or going backwards |
| `bool exists` flag | Prevents confusing default-value returns for non-existent products |

---

## 14. Resume Talking Points

### How to describe this project on your resume

```
Supply Chain Tracker dApp                                          [GitHub Link]
- Built a full-stack decentralized application tracking products through 5 supply
  chain stages using Solidity smart contracts deployed on Ethereum Sepolia testnet
- Implemented role-based access control (Admin/Manufacturer/Distributor/Retailer)
  with custom Solidity errors and complete on-chain audit trail
- Wrote 29 automated test cases using Mocha/Chai covering happy paths, access
  control, stage transitions, and event emissions
- Built React.js frontend with Ethers.js MetaMask wallet integration, supporting
  product creation, stage advancement, and immutable history viewing
- Tech: Solidity 0.8.20 | Hardhat | Ethers.js v6 | React 18 | MetaMask
```

### Interview questions you can now answer

- "What is a smart contract?" — You built one: explain SupplyChain.sol
- "How does MetaMask work?" — You integrated it: explain wallet connect + signing
- "What are Solidity events?" — You used them: explain ProductCreated and StageUpdated
- "What is gas?" — You dealt with it: explain why you added `{ gasLimit: 300000 }`
- "What is role-based access control?" — Explain your modifier pattern
- "How do you test smart contracts?" — Walk through your 29 test cases
- "What is a testnet?" — Explain Sepolia and why it exists

### GitHub README tip

Include a GIF demo of the dApp in your GitHub README. Tools:
- LICEcap (Windows/Mac) — free screen to GIF
- Screenshot of your MetaMask popup approving a transaction is also great

---

## 15. Technologies Used

| Technology | Version | Role |
|---|---|---|
| Solidity | 0.8.20 | Smart contract language |
| Hardhat | 2.x | Local blockchain + testing framework |
| Ethers.js | 6.x | JavaScript library for Ethereum |
| React | 18 | Frontend UI framework |
| Mocha | 10 | JavaScript test runner |
| Chai | 4 | Assertion library |
| Ganache | 7 | In-process Ethereum node for tests |
| MetaMask | Latest | Browser wallet |
| Solc | 0.8.20 (npm) | Solidity compiler |

---

## Quick Reference — Common Commands

```bash
# Compile contract
node compile.js

# Run all tests
node test_runner.js

# Start local blockchain
npx hardhat node

# Deploy to local
npx hardhat run scripts/deploy.js --network localhost

# Deploy to Sepolia
npx hardhat run scripts/deploy.js --network sepolia

# Serve frontend
npx http-server frontend -p 3000 -o
```

---

*Built for learning and portfolio purposes. Deploy on testnets only; conduct a professional audit before any mainnet deployment.*
