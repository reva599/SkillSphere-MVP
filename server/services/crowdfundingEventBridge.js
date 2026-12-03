const { ethers } = require("ethers");
const { applyContribution } = require("../controllers/fundingController");
const { GANACHE_RPC_URL, getGanacheProvider, resetGanacheProvider, withRpcRetry } = require("./ganacheProvider");

let initialized = false;
let pollingTimer = null;
let lastScannedBlock = 0;
let pollInFlight = false;
const seenLogs = new Set();
const CROWDFUNDING_POLL_INTERVAL_MS = 4000;
const STARTUP_LOOKBACK_BLOCKS = 200;
const MAX_QUERY_BLOCK_RANGE = Number(process.env.RPC_LOG_BLOCK_RANGE) || 10;

const CROWDFUNDING_ABI = [
  "event ContributionMade(uint256 indexed campaignId, address indexed contributor, uint256 amount)",
];

const getEventKey = (event) => `${event.transactionHash}:${event.index ?? event.logIndex ?? 0}`;

const syncContributionEvent = async (event) => {
  const [campaignId, contributor, amount] = event.args || [];
  const txHash = event.transactionHash;

  await applyContribution({
    chainCampaignId: Number(campaignId),
    amount: Number(ethers.formatEther(amount)),
    wallet: contributor,
    txHash,
  });
};

const pollCrowdfundingEvents = async (address) => {
  if (pollInFlight) return;
  pollInFlight = true;

  try {
    await withRpcRetry(async (provider) => {
      const contract = new ethers.Contract(address, CROWDFUNDING_ABI, provider);
      contract.removeAllListeners?.();

      let latestBlock;
      try {
        latestBlock = await provider.getBlockNumber();
      } catch (error) {
        console.error("[CROWDFUNDING_EVENTS] getBlockNumber failed:", error?.message || error);
        throw error;
      }

      const fromBlock = lastScannedBlock ? lastScannedBlock + 1 : Math.max(0, latestBlock - STARTUP_LOOKBACK_BLOCKS);
      if (fromBlock > latestBlock) return;

      const events = [];
      const filter = contract.filters.ContributionMade();
      for (let startBlock = fromBlock; startBlock <= latestBlock; startBlock += MAX_QUERY_BLOCK_RANGE) {
        const endBlock = Math.min(latestBlock, startBlock + MAX_QUERY_BLOCK_RANGE - 1);

        try {
          events.push(...await contract.queryFilter(filter, startBlock, endBlock));
        } catch (error) {
          console.error("[CROWDFUNDING_EVENTS] queryFilter failed:", {
            fromBlock: startBlock,
            toBlock: endBlock,
            message: error?.message || error,
          });
          throw error;
        }
      }

      lastScannedBlock = latestBlock;

      for (const event of events) {
        const key = getEventKey(event);
        if (seenLogs.has(key)) continue;
        seenLogs.add(key);

        try {
          await syncContributionEvent(event);
        } catch (error) {
          console.error("[CROWDFUNDING_EVENTS] Contribution sync failed:", error?.message || error);
        }
      }

      console.log("[CROWDFUNDING_EVENTS] Sync complete:", {
        fromBlock,
        latestBlock,
        events: events.length,
      });
    }, { label: "Crowdfunding event sync" });
  } catch (error) {
    console.error("[CROWDFUNDING_EVENTS] Poll failed:", error?.message || error);
    resetGanacheProvider();
  } finally {
    pollInFlight = false;
  }
};

const initCrowdfundingEventBridge = () => {
  if (initialized) return;
  initialized = true;

  const address = process.env.CROWDFUNDING_ADDRESS;
  if (!address || !ethers.isAddress(address)) {
    console.warn("[CROWDFUNDING_EVENTS] CROWDFUNDING_ADDRESS is not configured. Contract event sync disabled.");
    return;
  }

  const provider = getGanacheProvider();
  console.log("[CROWDFUNDING_EVENTS] Polling crowdfunding contract events:", {
    rpcUrl: GANACHE_RPC_URL,
    address,
    intervalMs: provider.pollingInterval || CROWDFUNDING_POLL_INTERVAL_MS,
  });

  pollingTimer = setInterval(() => {
    pollCrowdfundingEvents(address).catch((error) => {
      console.error("[CROWDFUNDING_EVENTS] Unhandled poll error:", error?.message || error);
    });
  }, CROWDFUNDING_POLL_INTERVAL_MS);

  pollCrowdfundingEvents(address).catch((error) => {
    console.error("[CROWDFUNDING_EVENTS] Initial sync failed:", error?.message || error);
  });
};

const stopCrowdfundingEventBridge = () => {
  if (pollingTimer) clearInterval(pollingTimer);
  pollingTimer = null;
  initialized = false;
  pollInFlight = false;
};

module.exports = {
  initCrowdfundingEventBridge,
  stopCrowdfundingEventBridge,
};
