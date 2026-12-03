# SkillSphere Smart Contracts

This workspace is configured for Ganache as the local blockchain network.

## Ganache Setup

1. Start Ganache on `http://127.0.0.1:7545`
2. Optional: set `GANACHE_RPC_URL` if you use a different RPC URL
3. Optional: set `GANACHE_CHAIN_ID` if your Ganache workspace does not use `1337`
4. Optional: set `GANACHE_USE_PRIVATE_KEY=true` and `PRIVATE_KEY` to deploy from a specific funded account. By default, Hardhat uses Ganache's unlocked accounts.

The Hardhat config targets the `paris` EVM for Ganache compatibility. Newer
targets such as `cancun` can produce bytecode that older Ganache versions reject
with `invalid opcode`.

## Common Commands

- `npm run compile`
- `npm run deploy:ganache`

After deployment, the script updates the client contract address files automatically.
