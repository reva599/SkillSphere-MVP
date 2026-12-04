# SkillSphere Smart Contracts

The configured public test network is Sepolia (chain ID `11155111`). Keep `SEPOLIA_RPC_URL` and `PRIVATE_KEY` in the ignored `.env` file. Use a dedicated Sepolia test wallet funded with test ETH; never use a mainnet key.

## Deploy SkillSphere to Sepolia

From this directory:

```powershell
npm ci
npx hardhat compile
npm run deploy:sepolia
```

On success, the deploy script updates client address files and the local `server/.env`. Copy the generated addresses and signer configuration into the hosted backend's environment before deploying the web app.

## Optional Local Ganache

Ganache remains available for local-only testing on `http://127.0.0.1:7545`, chain ID `1337`:

```powershell
npm run compile
npm run deploy:ganache
```

The compiler targets the `paris` EVM for compatibility with older Ganache versions.
