# SkillSphere Deployment

## Local Ganache Setup

Your selected network is Ganache Local:

- RPC: `http://127.0.0.1:7545`
- Chain ID: `1337`

Start Ganache and keep it running. From `smart-contracts/`, compile and deploy:

```powershell
npm ci
npx hardhat compile
npm run deploy:ganache
```

The deployment script updates contract addresses in `client/src/contracts/` and the local `server/.env`. Start the app from the project root in separate terminals:

```powershell
npm run dev:server
npm run dev
```

The Vite frontend runs locally and uses Ganache. Resetting or replacing the Ganache workspace clears its contracts; redeploy them afterward. Never put a wallet key in a Vite variable or commit `.env` files.

## Optional Public Hosting

Ganache on `127.0.0.1` is reachable only from your own computer. A hosted Render backend cannot reach your local Ganache. For a public hosted app, first choose and deploy to a public test network such as Sepolia. The sample value below is a placeholder, not a working URL:

```env
SEPOLIA_RPC_URL=https://your-sepolia-rpc-endpoint
PRIVATE_KEY=your-dedicated-sepolia-deployer-private-key
```

For that optional Sepolia deployment, fund the deployer with Sepolia test ETH and run `npm run deploy:sepolia` from `smart-contracts/`. Set the backend `CHAIN_ID=11155111`, `BLOCKCHAIN_NETWORK=Sepolia`, `RPC_URL`, and the generated contract addresses. Set the Vercel `VITE_CHAIN_ID=11155111`, `VITE_RPC_URL`, and `VITE_API_URL` values. Vite `VITE_*` variables are public in the browser bundle; never put secrets in them.

## Hosting Targets

For a public frontend, use Vercel with root directory `client`, build command `npm run build`, and output directory `dist`. `client/vercel.json` provides the SPA route rewrite.

For a public API, use a Render Web Service with root directory `server`, build command `npm ci`, start command `npm start`, and health check `/`. Set `DATABASE_URL`, rotated `JWT_SECRET`, exact frontend domain in `CLIENT_URL` and `CLIENT_URLS`, and the selected public-chain settings in Render's environment. Run `npm run db:migrate` once against the production database before serving traffic. Render supplies `PORT`.

Before public deployment, rotate credentials that appeared in the repository's earlier public commit, including wallet keys, JWT/admin secrets, database credentials, and provider/API keys. Do not deploy these unaudited contracts to mainnet.
