import { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { toast } from "react-toastify";
import { createCampaign, fundProject, getCampaigns } from "../services/fundingService";
import { handleApiError } from "../services/api";
import socket from "../services/socket";
import CrowdfundingContract from "../contracts/Crowdfunding.json";
import { CONTRACT_ADDRESSES } from "../contracts/addresses";
import { useWallet } from "../contexts/WalletContext";
import { getGanacheProvider, resetGanacheProvider, withRpcRetry } from "../utils/ganacheProvider";

const formatEth = (value) => `${Number(value || 0).toFixed(4)} ETH`;
const MAX_CONTRIBUTION_ETH = 10;
const TX_CONFIRMATION_TIMEOUT_MS = 90000;

const getRecipientWallet = (campaign) =>
  campaign?.project?.ownershipWallet ||
  campaign?.createdBy?.walletAddress ||
  campaign?.walletAddress ||
  campaign?.ownerWallet ||
  "";

const CROWDFUNDING_ABI = CrowdfundingContract.abi;

const getCrowdfundingAddress = () =>
  import.meta.env.VITE_CROWDFUNDING_ADDRESS ||
  CONTRACT_ADDRESSES.Crowdfunding ||
  "";

const shortenWallet = (wallet) =>
  wallet ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}` : "";

const validateEthAmount = (value, { max = MAX_CONTRIBUTION_ETH } = {}) => {
  const raw = String(value || "").trim();
  if (!raw || !/^(?:\d+|\d*\.\d+)$/.test(raw)) {
    return "Enter a valid ETH amount like 0.01, 0.05, or 0.1.";
  }

  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0.01) {
    return "Minimum funding amount is 0.01 ETH.";
  }

  if (amount > max) {
    return `Maximum funding amount is ${max} ETH per transaction.`;
  }

  return "";
};

const waitForConfirmation = (tx) =>
  Promise.race([
    tx.wait(1),
    new Promise((_, reject) => {
      window.setTimeout(() => {
        reject(new Error("Transaction is still pending. Check MetaMask or Ganache for the latest status."));
      }, TX_CONFIRMATION_TIMEOUT_MS);
    }),
  ]);

const getCurrentMetaMaskWallet = async () => {
  if (!window.ethereum) return "";
  const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
  return accounts?.[0] || "";
};

function Crowdfunding() {
  const {
    walletAddress,
    chainId,
    isConnected,
    isConnecting,
    connectWallet,
    getActiveSigner,
  } = useWallet();
  const [campaigns, setCampaigns] = useState([]);
  const [amountByCampaign, setAmountByCampaign] = useState({});
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    goalAmount: "",
    ownerWallet: "",
  });
  const [loading, setLoading] = useState(true);
  const [fundingState, setFundingState] = useState({});
  const [creating, setCreating] = useState(false);

  const fetchFundingData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const rows = await getCampaigns();
      setCampaigns(Array.isArray(rows) ? rows : []);
    } catch (error) {
      if (!silent) toast.error(handleApiError(error, "Failed to load campaigns"));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFundingData();

    const handleFundingUpdate = (data) => {
      if (data?.campaign) {
        setCampaigns((prev) => {
          const exists = prev.some((item) => item._id === data.campaign._id);
          return exists
            ? prev.map((item) => (item._id === data.campaign._id ? data.campaign : item))
            : [data.campaign, ...prev];
        });
      } else {
        fetchFundingData({ silent: true });
      }
    };

    const handleCrowdfundingUpdate = (data) => {
      if (Array.isArray(data)) {
        setCampaigns(data);
        return;
      }

      if (data?.campaign) {
        handleFundingUpdate(data);
      }
    };

    socket.on("fundUpdated", handleFundingUpdate);
    socket.on("crowdfundingUpdate", handleCrowdfundingUpdate);
    socket.on("campaignUpdated", handleCrowdfundingUpdate);

    const pollingId = window.setInterval(() => {
      if (!socket.connected) fetchFundingData({ silent: true });
    }, 3000);

    return () => {
      socket.off("fundUpdated", handleFundingUpdate);
      socket.off("crowdfundingUpdate", handleCrowdfundingUpdate);
      socket.off("campaignUpdated", handleCrowdfundingUpdate);
      window.clearInterval(pollingId);
    };
  }, [fetchFundingData]);

  useEffect(() => {
    updateFormField("ownerWallet", walletAddress || "");
  }, [walletAddress]);

  useEffect(() => {
    const crowdfundingAddress = getCrowdfundingAddress();
    if (!ethers.isAddress(crowdfundingAddress)) return undefined;

    let cancelled = false;
    let lastScannedBlock = 0;
    const seenLogs = new Set();

    const pollContributionEvents = async () => {
      if (cancelled) return;

      try {
        await withRpcRetry(async (provider) => {
          const contract = new ethers.Contract(crowdfundingAddress, CROWDFUNDING_ABI, provider);
          contract.removeAllListeners?.();
          const latestBlock = await provider.getBlockNumber();
          const fromBlock = lastScannedBlock ? lastScannedBlock + 1 : Math.max(0, latestBlock - 150);
          if (fromBlock > latestBlock) return;

          const events = await contract.queryFilter(contract.filters.ContributionMade(), fromBlock, latestBlock);
          lastScannedBlock = latestBlock;

          if (events.some((event) => {
            const key = `${event.transactionHash}:${event.index ?? event.logIndex ?? 0}`;
            if (seenLogs.has(key)) return false;
            seenLogs.add(key);
            return true;
          })) {
            fetchFundingData({ silent: true });
          }
        });
      } catch (error) {
        console.warn("[CROWDFUNDING_UI] Event poll failed:", error?.message || error);
        resetGanacheProvider();
      }
    };

    const interval = window.setInterval(pollContributionEvents, 4000);
    pollContributionEvents();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [fetchFundingData]);

  const stats = useMemo(() => {
    const totalRaised = campaigns.reduce((sum, item) => sum + Number(item.raisedAmount || 0), 0);
    const active = campaigns.filter((item) => item.status === "active").length;
    const uniqueBackers = new Set();
    campaigns.forEach((item) => {
      const contributors = item.contributors?.length
        ? item.contributors
        : item.investors?.map((investor) => investor.wallet) || [];
      contributors.filter(Boolean).forEach((wallet) => uniqueBackers.add(String(wallet).toLowerCase()));
    });
    const contributions = campaigns.reduce(
      (sum, item) => sum + Number(item.contributionsCount || item.investors?.length || 0),
      0
    );

    return [
      { label: "Total Raised", value: formatEth(totalRaised) },
      { label: "Active Campaigns", value: active },
      { label: "Backers", value: uniqueBackers.size },
      { label: "Contributions", value: contributions },
    ];
  }, [campaigns]);

  const updateFormField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateCampaign = async (event) => {
    event.preventDefault();

    const goalError = validateEthAmount(formData.goalAmount, { max: 100 });
    if (goalError) {
      toast.error(goalError.replace("funding amount", "goal amount"));
      return;
    }

    setCreating(true);
    try {
      let wallet = await getCurrentMetaMaskWallet();

      if (!wallet) {
        wallet = await connectWallet();
      }

      if (!wallet) {
        const activeSigner = await getActiveSigner();
        wallet = await activeSigner.getAddress();
      }

      if (!ethers.isAddress(wallet)) {
        toast.error("Connect MetaMask to create a campaign.");
        return;
      }

      updateFormField("ownerWallet", wallet);
      const campaign = await createCampaign({
        ...formData,
        ownerWallet: wallet,
        goalAmount: Number(formData.goalAmount),
      });

      setCampaigns((prev) => [campaign, ...prev.filter((item) => item._id !== campaign._id)]);
      setFormData({ title: "", description: "", goalAmount: "", ownerWallet: wallet });
      toast.success(campaign.chainReady
        ? "Campaign created and registered on Ganache."
        : "Campaign created. Contract registration will use direct wallet fallback until configured.");
    } catch (error) {
      const code = error?.code || error?.info?.error?.code;
      const message = String(error?.shortMessage || error?.reason || error?.message || "");

      if (code === 4001 || message.toLowerCase().includes("user rejected")) {
        toast.error("MetaMask connection was rejected.");
      } else {
        toast.error(handleApiError(error, "Failed to create campaign"));
      }
    } finally {
      setCreating(false);
    }
  };

  const contribute = async (campaign) => {
    const amount = amountByCampaign[campaign._id];
    const recipient = getRecipientWallet(campaign);
    const amountError = validateEthAmount(amount);

    if (amountError) {
      toast.error(amountError);
      return;
    }

    if (!recipient || !ethers.isAddress(recipient)) {
      toast.error("This campaign does not have a valid recipient wallet.");
      return;
    }

    if (fundingState[campaign._id]?.busy) return;

    setFundingState((prev) => ({
      ...prev,
      [campaign._id]: { busy: true, label: "Waiting for MetaMask", txHash: "", status: "pending" },
    }));

    try {
      const activeSigner = await getActiveSigner();
      const activeProvider = activeSigner.provider || getGanacheProvider();
      const wallet = await activeSigner.getAddress();
      updateFormField("ownerWallet", wallet);
      const crowdfundingAddress = getCrowdfundingAddress();
      const value = ethers.parseEther(String(amount));
      let tx;

      if (crowdfundingAddress && campaign.chainReady && campaign.chainCampaignId) {
        if (!ethers.isAddress(crowdfundingAddress)) {
          throw new Error("Invalid crowdfunding contract address.");
        }

        const deployedCode = await activeProvider.getCode(crowdfundingAddress);
        if (!deployedCode || deployedCode === "0x") {
          throw new Error("Crowdfunding contract is not deployed on the connected Ganache network.");
        }

        const contract = new ethers.Contract(crowdfundingAddress, CROWDFUNDING_ABI, activeSigner);
        const gasLimit = await contract.contribute.estimateGas(Number(campaign.chainCampaignId), { value });
        tx = await contract.contribute(Number(campaign.chainCampaignId), { value, gasLimit });
      } else {
        const request = { to: recipient, value };
        const gasLimit = await activeSigner.estimateGas(request);
        tx = await activeSigner.sendTransaction({ ...request, gasLimit });
      }

      setFundingState((prev) => ({
        ...prev,
        [campaign._id]: { busy: true, label: "Transaction Pending", txHash: tx.hash, status: "pending" },
      }));
      toast.info(`Transaction pending: ${tx.hash.slice(0, 10)}...${tx.hash.slice(-6)}`);

      const receipt = await waitForConfirmation(tx);

      const updated = await fundProject(campaign._id, {
        amount: Number(amount),
        wallet,
        txHash: receipt.hash,
        chainCampaignId: campaign.chainCampaignId,
      });

      setCampaigns((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
      fetchFundingData({ silent: true });
      setAmountByCampaign((prev) => ({ ...prev, [campaign._id]: "" }));
      setFundingState((prev) => ({
        ...prev,
        [campaign._id]: { busy: false, label: "Funding Successful", txHash: receipt.hash, status: "success" },
      }));
      toast.success(`Funding successful. Tx: ${receipt.hash.slice(0, 10)}...${receipt.hash.slice(-6)}`);
    } catch (error) {
      const code = error?.code || error?.info?.error?.code;
      const message = String(error?.shortMessage || error?.reason || error?.message || "");

      if (code === 4001 || message.toLowerCase().includes("user rejected")) {
        toast.error("Transaction rejected in MetaMask.");
      } else if (code === 4902 || message.toLowerCase().includes("chain")) {
        toast.error("Switch MetaMask to the configured blockchain network and try again.");
      } else if (message.toLowerCase().includes("insufficient funds")) {
        toast.error("Insufficient funds for this contribution and gas.");
      } else if (message.toLowerCase().includes("estimate")) {
        toast.error("Gas estimation failed. Check Ganache, contract address, and campaign status.");
      } else if (message.toLowerCase().includes("not deployed") || message.toLowerCase().includes("invalid crowdfunding")) {
        toast.error(message);
      } else {
        toast.error(handleApiError(error, "Funding transaction failed. Try again after some time."));
      }

      setFundingState((prev) => ({
        ...prev,
        [campaign._id]: {
          ...(prev[campaign._id] || {}),
          busy: false,
          label: code === 4001 || message.toLowerCase().includes("user rejected") ? "" : "Funding failed",
          status: "error",
        },
      }));
    } finally {
      setFundingState((prev) => ({
        ...prev,
        [campaign._id]: { ...(prev[campaign._id] || {}), busy: false },
      }));
    }
  };

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>Crowdfunding</h1>
        <p>Fund promising builders with MetaMask and watch campaign progress update live.</p>
        {walletAddress && <p className="muted">Connected wallet: {shortenWallet(walletAddress)} on chain {chainId || "unknown"}</p>}
      </div>

      <div className="stats-grid">
        {stats.map((item) => (
          <article key={item.label} className="glass-card stat-card">
            <h3>{item.value}</h3>
            <p>{item.label}</p>
          </article>
        ))}
      </div>

      <form className="glass-card section-card crowdfunding-create-form" onSubmit={handleCreateCampaign}>
        <div className="project-card-head">
          <div>
            <h3>Create Campaign</h3>
            <p className="muted">Launch a campaign with a wallet recipient and ETH goal.</p>
          </div>
          <span className="status-badge funding">Ganache + PostgreSQL</span>
        </div>
        <div className="form-grid">
          <label>
            Campaign Title
            <input
              value={formData.title}
              onChange={(event) => updateFormField("title", event.target.value)}
              placeholder="AI Study Mentor"
              minLength={5}
            />
          </label>
          <label>
            Goal Amount (ETH)
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={formData.goalAmount}
              onChange={(event) => updateFormField("goalAmount", event.target.value)}
              placeholder="2.5"
              required
            />
          </label>
          <label className="full-width">
            Owner Wallet
            <input
              value={formData.ownerWallet}
              readOnly
              placeholder="Connect MetaMask to auto-fill"
            />
          </label>
          <label className="full-width">
            Description
            <textarea
              rows="3"
              value={formData.description}
              onChange={(event) => updateFormField("description", event.target.value)}
              placeholder="What will this funding help build?"
              minLength={20}
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="gradient-btn" disabled={creating}>
            {creating ? "Creating..." : "Create Campaign"}
          </button>
        </div>
      </form>

      {loading && <p className="muted">Loading campaigns...</p>}

      <div className="campaign-grid">
        {campaigns.map((campaign) => {
          const raised = Number(campaign.raisedAmount || 0);
          const goal = Number(campaign.goalAmount || 0);
          const progress = goal ? Math.min(100, Math.round((raised / goal) * 100)) : 0;
          const localFundingState = fundingState[campaign._id] || {};
          const txHash = localFundingState.txHash || campaign.investors?.[campaign.investors.length - 1]?.txHash;

          return (
            <article key={campaign._id} className="glass-card campaign-card">
              <div className="project-card-head">
                <h3>{campaign.title || campaign.project?.title || "Funding Campaign"}</h3>
                <span className="status-badge funding">{campaign.status || "active"}</span>
              </div>
              <p className="campaign-description">{campaign.description || campaign.project?.description}</p>
              <p className="muted wallet-line">Owner wallet: {campaign.ownerWallet || getRecipientWallet(campaign)}</p>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
              <div className="campaign-meta">
                <span>{formatEth(raised)} / {formatEth(goal)}</span>
                <span>{progress}% funded</span>
              </div>
              <p className="muted">
                {campaign.contributors?.length || campaign.investors?.length || 0} backers - {campaign.contributionsCount || campaign.investors?.length || 0} contributions
              </p>
              <p className="muted">
                {campaign.chainReady ? `Contract campaign #${campaign.chainCampaignId}` : "Direct wallet funding fallback"}
              </p>
              {txHash && <p className="muted">Latest tx: {txHash.slice(0, 10)}...{txHash.slice(-6)}</p>}
              <label>
                ETH Amount
                <input
                  inputMode="decimal"
                  value={amountByCampaign[campaign._id] || ""}
                  onChange={(event) => setAmountByCampaign((prev) => ({ ...prev, [campaign._id]: event.target.value }))}
                  placeholder="0.05"
                  disabled={localFundingState.busy || isConnecting}
                />
              </label>
              {localFundingState.label && (
                <p className={`muted tx-state ${localFundingState.status || (localFundingState.busy ? "pending" : "success")}`}>
                  {localFundingState.busy && <span className="inline-spinner" aria-hidden="true" />}
                  {localFundingState.label}
                </p>
              )}
              <button
                type="button"
                className="gradient-btn"
                onClick={() => contribute(campaign)}
                disabled={localFundingState.busy || isConnecting || campaign.status !== "active"}
              >
                {localFundingState.busy ? (
                  <>
                    <span className="inline-spinner" aria-hidden="true" />
                    {localFundingState.label || "Funding..."}
                  </>
                ) : (
                  isConnected ? "Fund Project" : "Connect & Fund"
                )}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default Crowdfunding;
