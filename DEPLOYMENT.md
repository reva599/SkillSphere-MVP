# SkillSphere Sepolia Setup

The active target network is Sepolia (chain ID `11155111`). The configured public read RPC is `https://ethereum-sepolia-rpc.publicnode.com`. Ganache remains available only for local development.

## Deploy SkillSphere Contracts

Create `smart-contracts/.env` from `.env.example`. Keep the deployer's private key only in this ignored local file. Use a new Sepolia test wallet and fund it with Sepolia test ETH.

```env
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
PRIVATE_KEY=0x<your-new-sepolia-test-wallet-private-key>
```

From `smart-contracts/`, deploy the SkillSphere contract suite:

```powershell
npm ci
npx hardhat compile
npm run deploy:sepolia
```

The deploy script checks for chain ID `11155111`, then writes generated addresses to `client/src/contracts/` and the local `server/.env`. Commit and push the generated client address files. Copy the new contract addresses into your Render environment. Use the same Sepolia wallet for the backend `PRIVATE_KEY` if the certificate contract remains owned by the deployer; that signer needs enough Sepolia test ETH to pay transaction fees.

The simple demo contract is a separate project at `smart-contracts/my-first-contract/`; its own `.env.example` and `npm run deploy:sepolia` deploy only `MyFirstContract`.

## Deploy the API

Create a Render Web Service from this repository with root directory `server`, build command `npm ci`, start command `npm start`, and health-check path `/`.

Set `NODE_ENV=production`, Neon `DATABASE_URL`, `PGSSL=true`, a new `JWT_SECRET`, `CHAIN_ID=11155111`, `BLOCKCHAIN_NETWORK=Sepolia`, `RPC_URL`, `PRIVATE_KEY`, and the newly deployed contract addresses. Set `CLIENT_URL` and `CLIENT_URLS` to the exact Vercel domain. Configure `GEMINI_API_KEY` and Pinata credentials only if those features are enabled. Run `npm run db:migrate` once against the production database before sending traffic. Render supplies `PORT`.

## Deploy the Frontend

Import the GitHub repository into Vercel with root directory `client`, build command `npm run build`, and output directory `dist`. The SPA rewrite is in `client/vercel.json`.

Set these Vercel environment variables:

```env
VITE_API_URL=https://<your-render-service>.onrender.com/api
VITE_CHAIN_ID=11155111
VITE_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
VITE_ADMIN_WALLET=<public-admin-wallet-address>
```

`VITE_*` values are included in public browser code. Never put a private key, JWT secret, database URL, or provider secret there. After Vercel creates its production domain, ensure Render's `CLIENT_URL` and `CLIENT_URLS` include it, then redeploy the API.

## Ganache Local Development

Ganache uses chain ID `1337` and RPC `http://127.0.0.1:7545`. Select it by setting `VITE_CHAIN_ID=1337`, `CHAIN_ID=1337`, and `RPC_URL=http://127.0.0.1:7545`, then deploy with `npm run deploy:ganache` from `smart-contracts/`. Resetting Ganache clears its contracts; redeploy after a reset.

Before public deployment, rotate credentials that were present in the earlier public GitHub commit, including wallet keys, JWT/admin secrets, database credentials, and provider/API keys. These contracts are not audited; do not use mainnet.
