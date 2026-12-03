const { ethers } = require("ethers");
const { getIO } = require("../config/socket");
const { GANACHE_RPC_URL, getGanacheProvider, resetGanacheProvider, withRpcRetry } = require("./ganacheProvider");

const DAO = require("../../smart-contracts/artifacts/contracts/DAO.sol/DAO.json");

let initialized = false;
let pollingTimer = null;
let lastScannedBlock = 0;
let pollInFlight = false;
const seenLogs = new Set();

const DAO_POLL_INTERVAL_MS = 4000;
const STARTUP_LOOKBACK_BLOCKS = 200;
const MAX_QUERY_BLOCK_RANGE = Number(process.env.RPC_LOG_BLOCK_RANGE) || 10;

const toStringValue = (value) => {
  if (typeof value === "bigint") return value.toString();
  if (value && typeof value.toString === "function") return value.toString();
  return value;
};

const getEventKey = (event) => `${event.transactionHash}:${event.index ?? event.logIndex ?? 0}`;

const emitDaoUpdate = (payload) => {
  getIO()?.emit("dao:update", {
    ...payload,
    emittedAt: new Date().toISOString(),
  });
};

const handleDaoEvent = async (event) => {
  const eventName = event.fragment?.name;
  const txHash = event.transactionHash;

  if (eventName === "ProposalCreated") {
    const [proposalId, proposer, description] = event.args || [];
    emitDaoUpdate({
      type: "NEW_PROPOSAL",
      source: "blockchain",
      id: toStringValue(proposalId),
      creator: proposer,
      description,
      txHash,
    });
    return;
  }

  if (eventName === "VoteCast") {
    const [proposalId, voter, voteType, weight] = event.args || [];
    emitDaoUpdate({
      type: "NEW_VOTE",
      source: "blockchain",
      proposalId: toStringValue(proposalId),
      voter,
      voteType: Number(voteType) === 1 ? "yes" : "no",
      weight: toStringValue(weight),
      txHash,
    });
    return;
  }

  if (eventName === "ProposalExecuted") {
    const [proposalId] = event.args || [];
    emitDaoUpdate({
      type: "PROPOSAL_EXECUTED",
      source: "blockchain",
      id: toStringValue(proposalId),
      txHash,
    });
  }
};

const pollDaoEvents = async (address) => {
  if (pollInFlight) return;
  pollInFlight = true;

  try {
    await withRpcRetry(async (provider) => {
      const contract = new ethers.Contract(address, DAO.abi, provider);
      contract.removeAllListeners?.();

      let latestBlock;
      try {
        latestBlock = await provider.getBlockNumber();
      } catch (error) {
        console.error("[DAO_EVENTS] getBlockNumber failed:", error?.message || error);
        throw error;
      }

      const fromBlock = lastScannedBlock ? lastScannedBlock + 1 : Math.max(0, latestBlock - STARTUP_LOOKBACK_BLOCKS);
      if (fromBlock > latestBlock) return;

      const filters = [
        contract.filters.ProposalCreated(),
        contract.filters.VoteCast(),
        contract.filters.ProposalExecuted(),
      ];

      const events = [];
      for (let startBlock = fromBlock; startBlock <= latestBlock; startBlock += MAX_QUERY_BLOCK_RANGE) {
        const endBlock = Math.min(latestBlock, startBlock + MAX_QUERY_BLOCK_RANGE - 1);

        for (const filter of filters) {
          try {
            events.push(...await contract.queryFilter(filter, startBlock, endBlock));
          } catch (error) {
            console.error("[DAO_EVENTS] queryFilter failed:", {
              fromBlock: startBlock,
              toBlock: endBlock,
              message: error?.message || error,
            });
            throw error;
          }
        }
      }

      events.sort((a, b) => (a.blockNumber - b.blockNumber) || ((a.index ?? 0) - (b.index ?? 0)));
      lastScannedBlock = latestBlock;

      for (const event of events) {
        const key = getEventKey(event);
        if (seenLogs.has(key)) continue;
        seenLogs.add(key);

        try {
          await handleDaoEvent(event);
        } catch (error) {
          console.error("[DAO_EVENTS] Event sync failed:", error?.message || error);
        }
      }

      console.log("[DAO_EVENTS] Sync complete:", {
        fromBlock,
        latestBlock,
        events: events.length,
      });
    }, { label: "DAO event sync" });
  } catch (error) {
    console.error("[DAO_EVENTS] Poll failed:", error?.message || error);
    resetGanacheProvider();
  } finally {
    pollInFlight = false;
  }
};

const initDaoEventBridge = () => {
  if (initialized) return;
  initialized = true;

  const address = process.env.DAO_ADDRESS;
  if (!address || !ethers.isAddress(address)) {
    console.warn("[DAO_EVENTS] DAO_ADDRESS is not configured. DAO blockchain sync disabled.");
    return;
  }

  const provider = getGanacheProvider();
  console.log("[DAO_EVENTS] Polling DAO contract events:", {
    rpcUrl: GANACHE_RPC_URL,
    address,
    intervalMs: provider.pollingInterval || DAO_POLL_INTERVAL_MS,
  });

  pollingTimer = setInterval(() => {
    pollDaoEvents(address).catch((error) => {
      console.error("[DAO_EVENTS] Unhandled poll error:", error?.message || error);
    });
  }, DAO_POLL_INTERVAL_MS);

  pollDaoEvents(address).catch((error) => {
    console.error("[DAO_EVENTS] Initial sync failed:", error?.message || error);
  });
};

const stopDaoEventBridge = () => {
  if (pollingTimer) clearInterval(pollingTimer);
  pollingTimer = null;
  initialized = false;
  pollInFlight = false;
};

module.exports = {
  initDaoEventBridge,
  stopDaoEventBridge,
};
