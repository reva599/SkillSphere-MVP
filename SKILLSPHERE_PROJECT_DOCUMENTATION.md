# SkillSphere Project Documentation

## 1. Project Overview

SkillSphere is a Web3-enabled innovation and collaboration platform. Users can create accounts, upload projects, explore DAO proposals and crowdfunding, use AI collaboration tools, connect a wallet, and request certificates for completed work. Administrators review certificate requests before the backend attempts an NFT mint and records certificate information.

The repository contains three main applications:

| Area | Technology | Location |
|---|---|---|
| Web client | React 18, Vite, React Router, Tailwind/CSS, ethers.js | `client/` |
| API server | Node.js, Express, PostgreSQL (`pg`), JWT, Socket.IO | `server/` |
| Smart contracts | Solidity 0.8.24, Hardhat, OpenZeppelin, Ganache | `smart-contracts/` |

## 2. Main User Workflows

### Account and access

The client provides landing, login, and signup pages. The server exposes authentication routes and signs JWTs. The client has an auth context, session utilities, protected routes, and admin route protection. The server also has authentication and admin middleware. Never use the sample development credentials or secrets in production.

### Projects

Users create and manage project submissions through the project pages and project API. Project data is stored in PostgreSQL; SQL persistence is in `server/repositories/projectRepository.js` and schema migrations are in `server/migrations/`.

### Certificates

The intended certificate state flow is:

```text
Project owner requests certificate -> pending
Admin reviews request -> approved or rejected
Approved request -> blockchain mint -> save transaction/token metadata -> certificate available
```

Request creation must not mint an NFT or expose a downloadable certificate. The admin approval operation is the point where blockchain minting and certificate finalization occur. If the mint fails, the request must not be represented as a successfully issued certificate. Relevant implementation is in `server/controllers/certificateController.js`, `server/controllers/adminController.js`, `server/services/certificateBlockchainService.js`, and the certificate model. Client views include `client/src/pages/Certificate.jsx`, `client/src/pages/AdminDashboard.jsx`, and `client/src/pages/Verify.jsx`.

The certificate transaction requires a reachable blockchain, a deployed certificate contract address, and a funded signing wallet. A transaction hash and token data can only exist after a successful chain transaction. PDF rendering and decentralized storage behavior depend on the configured code path and services; do not treat a database record alone as proof of on-chain issuance.

### DAO and crowdfunding

DAO proposal and voting functionality is represented by `server/routes/dao.js`, `server/controllers/daoController.js`, `server/models/Proposal.js`, and `smart-contracts/contracts/DAO.sol`. Crowdfunding APIs and data are in the funding routes/controller/model, with Solidity contracts in `Crowdfunding.sol`, `Escrow.sol`, and `EscrowFactory.sol`.

The client includes `DAO.jsx` and `Crowdfunding.jsx`. The API server starts Socket.IO and blockchain event bridge services for DAO and crowdfunding updates. These event-driven features require the corresponding contracts and RPC endpoint to be available.

### AI, IPFS, analytics, and admin

AI endpoints are organized under `server/routes/aiRoutes.js` and `server/controllers/aiController.js`; an AI provider key may be required by the selected provider integration. IPFS support is implemented through the IPFS routes, controller, and `server/utils/ipfs.js`, and requires provider credentials/configuration where applicable. Analytics endpoints live in `server/routes/analytics.js` and `server/controllers/analyticsController.js`. Admin operations are in `server/routes/admin.js` and `server/controllers/adminController.js`.

## 3. Repository Layout

```text
client/
  src/pages/          Landing, authentication, dashboard, project, DAO, funding,
                      certificate, verification, AI collaboration, admin pages
  src/components/     Navigation, protected/admin routes, wallet connection
  src/contexts/       Authentication, wallet, and Web3 state
  src/services/       API wrappers for auth, projects, DAO, funding, certificates,
                      IPFS, admin, analytics, and sockets
  src/contracts/      Contract ABI/address files consumed by the browser
server/
  config/             PostgreSQL pool, blockchain, admin, and Socket.IO setup
  routes/             REST API route definitions
  controllers/        Request handlers and application workflows
  repositories/       Parameterized PostgreSQL data access
  migrations/         Versioned PostgreSQL schema migrations
  middleware/         Authentication, admin, database, validation/security handling
  services/           Blockchain minting, provider, and contract event bridges
  scripts/            Admin creation and certificate request maintenance utilities
smart-contracts/
  contracts/          Solidity contracts
  scripts/deploy.js   Hardhat deployment and client address update
```

## 4. Local Requirements

- Node.js and npm compatible with the dependency lockfiles
- PostgreSQL 14 or newer running locally, or a hosted PostgreSQL database
- Ganache running on `http://127.0.0.1:7545` for the configured local chain
- MetaMask configured for the same Ganache RPC and chain ID when using browser wallet actions

Configure `DATABASE_URL` in `server/.env` before starting the backend. Install the schema with `npm --prefix server run db:migrate`. The server reports database unavailability when PostgreSQL cannot be reached.

## 5. Environment Configuration

Copy `server/.env.example` to `server/.env` and fill in values for your local environment. Important variables include:

| Variable | Purpose |
|---|---|
| `PORT` | Express server port, normally `5000` |
| `CLIENT_URL` / `CLIENT_URLS` | Allowed browser origins for CORS |
| `DATABASE_URL` | PostgreSQL connection string |
| `PGSSL` | Set `true` when the hosted database requires TLS |
| `PGPOOL_MAX` | Maximum PostgreSQL pool size |
| `JWT_SECRET`, `JWT_EXPIRE` | JWT signing secret and expiry |
| `GANACHE_RPC_URL`, `GANACHE_CHAIN_ID` | Backend connection to Ganache (default RPC `7545`, chain ID `1337`) |
| `PRIVATE_KEY` | Funded local account used by backend transactions; keep private |
| `CERTIFICATE_ADDRESS`, `DAO_ADDRESS`, `CROWDFUNDING_ADDRESS`, `TOKEN_ADDRESS` | Deployed contract addresses |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial local admin setup values; change before use |
| AI/IPFS provider variables | Credentials required by the configured integrations |

The Hardhat network is configured in `smart-contracts/hardhat.config.js`. It uses chain ID `1337` and RPC `http://127.0.0.1:7545` by default. Ganache Desktop or CLI must match those values. Never commit `.env` files or share private keys.

## 6. Install and Run Locally

Run each command in a separate terminal from the repository root unless noted.

### Install dependencies

```powershell
npm install
npm --prefix client install
npm --prefix server install
npm --prefix smart-contracts install
```

### Configure PostgreSQL

Create a PostgreSQL database named `skillsphere`, set its connection string in `server/.env` as `DATABASE_URL`, then apply the schema:

```powershell
npm --prefix server run db:migrate
```

### Start Ganache and deploy contracts

Start Ganache at `http://127.0.0.1:7545`, then use another terminal:

```powershell
cd smart-contracts
npm run compile
npm run deploy:ganache
```

The deployment script is intended to write the deployed addresses into the client contract address files. Copy the matching addresses into the server environment file as well, then restart the server.

### Start the API server

```powershell
npm run dev:server
```

The API normally listens on `http://localhost:5000`. It may choose the next port if that port is already occupied. Check the startup output.

### Start the web client

```powershell
npm run dev
```

Open the Vite URL shown in the terminal, normally `http://localhost:5173`.

## 7. API Areas

The server mounts route groups under `/api`:

| API prefix | Function |
|---|---|
| `/api/auth` | Registration, login, and account authentication |
| `/api/project`, `/api/projects`, `/api/submitProject` | Project operations and compatibility aliases |
| `/api/certificates` | Certificate requests and user certificate records |
| `/api/admin` | Admin review and management operations, including approval workflows |
| `/api/dao` | Proposals, votes, and governance operations |
| `/api/funding`, `/api/crowdfunding`, `/api/contribute` | Campaign and contribution operations |
| `/api/ipfs` | Upload/storage integration |
| `/api/ai` | AI collaboration endpoints |
| `/api/analytics` | Platform analytics |

Routes are protected according to their middleware and controller definitions. Consult the route files for exact HTTP methods, request bodies, and authorization requirements before integrating another client.

## 8. Blockchain and Wallet Notes

MetaMask uses the browser provider for user wallet actions. Backend minting uses the backend RPC configuration and signing key. These are separate actors: a connected user wallet does not automatically fund or authorize backend minting. For local development, use a funded Ganache account and keep its private key only in the server environment. Verify the browser and server chain IDs match the deployed contract network.

Contract sources include `Certificate.sol`, `SkillNFT.sol`, `SkillToken.sol`, `DAO.sol`, `Crowdfunding.sol`, and escrow contracts. Solidity is configured at version `0.8.24`, optimizer enabled, EVM target `paris` for Ganache compatibility.

## 9. Security and Production Readiness

- Replace all example secrets and admin credentials; use a strong, unique JWT secret.
- Keep `.env` files and wallet private keys out of source control and client bundles.
- Use HTTPS, managed PostgreSQL access controls, backups, and restricted database users in deployment.
- Deploy and verify contracts on the intended network before setting production addresses.
- Do not treat Ganache as a production network. Use a supported testnet for testing and complete contract/security review before mainnet use.
- Configure production CORS origins, API rate limits, upload limits, logging, and monitoring for the deployment environment.
- Confirm AI and IPFS provider configuration and operational limits independently.

## 10. Troubleshooting

### “Database unavailable”

The backend requires a valid `DATABASE_URL` in `server/.env`. Confirm PostgreSQL is running, the target database exists, credentials are valid, and hosted databases have `PGSSL=true` when required.

### Contract calls fail or addresses are missing

Ensure Ganache is running on the configured RPC, compile and deploy contracts, populate the addresses in both server and client configuration, and verify the chain IDs match.

### NFT mint fails for insufficient funds

The server-side signing wallet must be funded with the local chain's native test currency. Confirm the private key belongs to an unlocked/funded Ganache account and that the backend RPC points to the same Ganache instance.

### Login or admin access fails

Check PostgreSQL connectivity, JWT environment variables, and user role data. Use the admin creation script only after configuring the server environment:

```powershell
npm --prefix server run create-admin
```

## 11. Useful Commands

```powershell
npm run dev                 # Vite frontend
npm run dev:server           # Express API with nodemon
npm run start:server         # Express API
npm --prefix client run build
npm --prefix smart-contracts run compile
npm --prefix smart-contracts run deploy:ganache
npm --prefix server run create-admin
npm --prefix server run cleanup:certificates
```

## 12. Source of Truth

This guide describes the repository layout and configuration present when it was written. For exact behavior, the implementation in `client/src`, `server/routes`, `server/controllers`, `server/repositories`, `server/migrations`, and `smart-contracts/contracts` is authoritative. Features that require external credentials, a running PostgreSQL instance, deployed contracts, funded wallets, or provider services will not work until those dependencies are configured.
