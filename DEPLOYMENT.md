# SkillSphere Deployment

Use Sepolia for a hosted test deployment. Ganache is local to one machine, so a hosted Render backend cannot reach a developer's `127.0.0.1` Ganache RPC. Do not deploy these unaudited contracts to mainnet.

## 1. Rotate Credentials

Before deploying, revoke or rotate the credentials that were present in the repository's earlier public commit: wallet private keys, JWT secret, database credentials, RPC provider key, Gemini key, and admin secret. Use only the new values in hosting dashboards; never put secrets in Vite variables or commit `.env` files.

## 2. Deploy Contracts to Sepolia

Create `smart-contracts/.env` from `.env.example`, then set:

```env
SEPOLIA_RPC_URL=https://your-sepolia-rpc-endpoint
PRIVATE_KEY=your-dedicated-sepolia-deployer-private-key
```

Fund that account with Sepolia test ETH. From `smart-contracts/` run:

```powershell
npm ci
npx hardhat compile
npm run deploy:sepolia
```

The deploy script writes addresses into `client/src/contracts/` and the local `server/.env`. The latter is ignored by Git. Copy `NFT_ADDRESS`, `TOKEN_ADDRESS`, `DAO_ADDRESS`, `CERTIFICATE_ADDRESS`, `CERT_ADDRESS`, and `CROWDFUNDING_ADDRESS` into the Render service environment. Commit and push the generated client address files so Vercel builds with the Sepolia addresses.

## 3. Deploy the API and Database

Create a Render **Web Service** for this repository with root directory `server`:

- Build command: `npm ci`
- Start command: `npm start`
- Health-check path: `/`

Run `npm run db:migrate` once against the production `DATABASE_URL` before serving traffic. On Render plans that support pre-deploy commands, configure it there; otherwise run it from a trusted machine with the production database URL supplied only in that shell.

Set these server environment values in Render. Use generated, rotated credentials, not the examples:

```env
NODE_ENV=production
DATABASE_URL=<Neon PostgreSQL connection string>
PGSSL=true
JWT_SECRET=<long random secret>
JWT_EXPIRE=7d
CLIENT_URL=https://<your-vercel-domain>
CLIENT_URLS=https://<your-vercel-domain>
RPC_URL=<Sepolia RPC URL>
CHAIN_ID=11155111
BLOCKCHAIN_NETWORK=Sepolia
PRIVATE_KEY=<dedicated signer authorized to issue certificates>
NFT_ADDRESS=<deployed address>
TOKEN_ADDRESS=<deployed address>
DAO_ADDRESS=<deployed address>
CERTIFICATE_ADDRESS=<deployed address>
CERT_ADDRESS=<same certificate address>
CROWDFUNDING_ADDRESS=<deployed address>
ADMIN_EMAIL=<admin email>
ADMIN_PASSWORD=<strong one-time password>
ADMIN_SECRET_KEY=<new random admin secret>
ADMIN_WALLET=<admin wallet address>
GEMINI_API_KEY=<optional AI key>
PINATA_JWT=<optional IPFS JWT>
```

Render supplies `PORT`; do not hardcode it. The backend's database migration is idempotent and should run before the service starts.

## 4. Deploy the Vite Frontend

Import the GitHub repository into Vercel and configure:

- Root directory: `client`
- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`

Set these Vercel environment variables for Production, Preview, and Development as needed:

```env
VITE_API_URL=https://<your-render-service>.onrender.com/api
VITE_CHAIN_ID=11155111
VITE_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
VITE_ADMIN_WALLET=<public admin wallet address>
```

`VITE_*` values are compiled into browser code and are public. Never put a private key, JWT secret, database URL, or provider secret in them. The generated address module supplies the crowdfunding address; only set `VITE_CROWDFUNDING_ADDRESS` if you intentionally want it to override that module.

After Vercel creates the production domain, add that exact domain to Render's `CLIENT_URL` and `CLIENT_URLS`, then redeploy the API. MetaMask must use Sepolia, and each testing wallet needs Sepolia test ETH.

## Local Ganache

For local development, keep `VITE_CHAIN_ID=1337`, `RPC_URL=http://127.0.0.1:7545`, and `CHAIN_ID=1337`. Deploy locally with `npm run deploy:ganache` from `smart-contracts/`. A hosted frontend/backend must not use these localhost values.
