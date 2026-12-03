const Funding = require('../repositories/fundingRepository');
const Project = require('../repositories/projectRepository');
const { ethers } = require('ethers');
const { validationResult } = require('express-validator');
const { getIO } = require('../config/socket');

const MAX_CONTRIBUTION_ETH = 10;
const logCrowdfunding = (event, details = {}) => {
  console.log(`[CROWDFUNDING] ${event}`, details);
};

const normalizeWallet = (wallet) => String(wallet || '').trim().toLowerCase();

const getConnectedWallet = (req) => normalizeWallet(req.headers['x-wallet-address'] || req.body?.connectedWallet);

const walletsMatch = (left, right) => normalizeWallet(left) === normalizeWallet(right);

const buildCrowdfundingCampaign = (campaign) => {
  const plain = typeof campaign.toObject === 'function' ? campaign.toObject() : campaign;
  const investors = plain.investors || [];
  const contributors = plain.contributors?.length
    ? plain.contributors
    : [...new Set(investors.map((item) => item.wallet).filter(Boolean))];

  return {
    ...plain,
    contributors,
    contributionsCount: plain.contributionsCount || investors.length || 0,
  };
};

const createCampaignOnChain = async ({ ownerWallet, goalAmount }) => {
  return {
    chainReady: false,
    ownerWallet,
    goalAmount,
    reason: 'Server-side crowdfunding writes are disabled. Campaign funding must be signed from each user wallet.',
  };
};

const getPopulatedCampaigns = () => Funding.list();

const emitFundingUpdate = async (campaign) => {
  const io = getIO();
  if (!io) return;

  const payloadCampaign = buildCrowdfundingCampaign(campaign);
  io.emit('fundUpdated', {
    campaign: payloadCampaign,
    campaignId: payloadCampaign._id,
    projectId: payloadCampaign.project?._id || payloadCampaign.project,
    totalFunds: payloadCampaign.raisedAmount,
    raisedAmount: payloadCampaign.raisedAmount,
    goalAmount: payloadCampaign.goalAmount,
    status: payloadCampaign.status,
    backers: payloadCampaign.contributors?.length || 0,
    emittedAt: new Date().toISOString(),
  });
  io.emit('campaignUpdated', { campaign: payloadCampaign });
};

const applyContribution = async ({ campaignId, chainCampaignId, amount, wallet, txHash, userId }) => {
  logCrowdfunding('Contribution update requested', { campaignId, chainCampaignId, amount, wallet, txHash });
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0.01 || numericAmount > MAX_CONTRIBUTION_ETH) {
    const error = new Error(`Contribution amount must be between 0.01 and ${MAX_CONTRIBUTION_ETH} ETH`);
    error.statusCode = 400;
    throw error;
  }
  if (!wallet || !ethers.isAddress(wallet)) {
    const error = new Error('A valid contributor wallet is required');
    error.statusCode = 400;
    throw error;
  }

  const result = await Funding.addContribution({ campaignId, chainCampaignId, amount: numericAmount, wallet, txHash, userId });
  if (result.missing) {
    const error = new Error('Campaign not found');
    error.statusCode = 404;
    throw error;
  }
  if (result.inactive) {
    const error = new Error('Campaign is no longer active');
    error.statusCode = 400;
    throw error;
  }
  const campaign = result.campaign;
  if (result.duplicate) logCrowdfunding('Duplicate contribution ignored', { campaignId: campaign._id, txHash });
  else {
    logCrowdfunding('PostgreSQL contribution saved', { campaignId: campaign._id, raisedAmount: campaign.raisedAmount, txHash });
    await emitFundingUpdate(campaign);
  }
  return { campaign, duplicate: result.duplicate };
};

exports.createFundingCampaign = async (req, res) => {
  try {
    logCrowdfunding('Create campaign request', {
      userId: req.user?.id,
      projectId: req.body?.projectId,
      goalAmount: req.body?.goalAmount,
      hasOwnerWallet: Boolean(req.body?.ownerWallet),
    });

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { title, description, goalAmount, deadline, projectId, ownerWallet: requestedOwnerWallet } = req.body;

    let project = null;
    if (projectId) {
      project = await Project.findById(projectId);
      if (!project) {
        return res.status(404).json({
          success: false,
          message: 'Project not found'
        });
      }

      if (String(project.owner?._id || project.owner) !== String(req.user.id)) {
        return res.status(403).json({
          success: false,
          message: 'You can only create funding campaigns for your own projects'
        });
      }
    }

    const nextChainCampaignId = await Funding.count() + 1;
    const connectedWallet = getConnectedWallet(req);
    const ownerWallet = requestedOwnerWallet || connectedWallet || project?.ownershipWallet;
    if (!/^0x[a-fA-F0-9]{40}$/.test(ownerWallet || '')) {
      return res.status(400).json({
        success: false,
        message: 'A valid ownerWallet is required to create a crowdfunding campaign',
      });
    }
    if (connectedWallet && !walletsMatch(ownerWallet, connectedWallet)) {
      return res.status(403).json({
        success: false,
        message: 'Campaign owner wallet must equal the currently connected MetaMask wallet',
      });
    }

    let chainResult = { chainReady: false };
    try {
      chainResult = await createCampaignOnChain({ ownerWallet, goalAmount });
    } catch (error) {
      console.error('Crowdfunding contract campaign creation failed:', error?.shortMessage || error?.message);
      chainResult = {
        chainReady: false,
        reason: error?.shortMessage || error?.message || 'Contract campaign creation failed',
      };
    }

    const campaign = await Funding.create({
      title: title || project?.title || 'SkillSphere Campaign',
      description: description || project?.description || 'Community-backed SkillSphere crowdfunding campaign.',
      goalAmount,
      deadline,
      project: projectId || undefined,
      projectId: projectId || undefined,
      ownerWallet,
      chainCampaignId: chainResult.chainCampaignId || nextChainCampaignId,
      chainReady: chainResult.chainReady,
      chainTxHash: chainResult.chainTxHash,
      createdBy: req.user.id,
      status: String(process.env.CAMPAIGN_REQUIRES_APPROVAL || 'false').toLowerCase() === 'true'
        ? 'pending_approval'
        : 'active'
    });

    logCrowdfunding('PostgreSQL campaign created', {
      campaignId: campaign._id,
      chainReady: campaign.chainReady,
      chainCampaignId: campaign.chainCampaignId,
    });
    await emitFundingUpdate(campaign);

    res.status(201).json({
      success: true,
      campaign: buildCrowdfundingCampaign(campaign)
    });
  } catch (err) {
    console.error('Create funding campaign error:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to create funding campaign'
    });
  }
};

exports.getCampaigns = async (req, res) => {
  try {
    logCrowdfunding('List campaigns request', { userId: req.user?.id });
    const campaigns = await getPopulatedCampaigns();

    res.json({
      success: true,
      count: campaigns.length,
      campaigns: campaigns.map(buildCrowdfundingCampaign)
    });
  } catch (err) {
    console.error('Get campaigns error:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch campaigns'
    });
  }
};

exports.fundProject = async (req, res) => {
  try {
    logCrowdfunding('Fund campaign API request', {
      campaignId: req.params.id,
      amount: req.body?.amount,
      txHash: req.body?.txHash,
      userId: req.user?.id,
    });

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { amount, wallet, txHash } = req.body;
    const connectedWallet = getConnectedWallet(req);
    const contributorWallet = wallet;
    if (connectedWallet && !walletsMatch(contributorWallet, connectedWallet)) {
      return res.status(403).json({
        success: false,
        message: 'Funding wallet must equal the currently connected MetaMask wallet',
      });
    }
    const { campaign } = await applyContribution({
      campaignId: req.params.id,
      amount,
      wallet: contributorWallet,
      txHash,
      userId: req.user.id,
    });

    res.json({
      success: true,
      campaign: buildCrowdfundingCampaign(campaign)
    });
  } catch (err) {
    console.error('Fund project error:', err);
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fund project'
    });
  }
};

exports.contribute = async (req, res) => {
  try {
    logCrowdfunding('Contribution API request', {
      campaignId: req.body?.campaignId,
      chainCampaignId: req.body?.chainCampaignId,
      amount: req.body?.amount,
      txHash: req.body?.txHash,
      userId: req.user?.id,
    });

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array(),
      });
    }

    const { campaignId, chainCampaignId, amount, wallet, txHash } = req.body;
    const connectedWallet = getConnectedWallet(req);
    const contributorWallet = wallet;
    if (connectedWallet && !walletsMatch(contributorWallet, connectedWallet)) {
      return res.status(403).json({
        success: false,
        message: 'Funding wallet must equal the currently connected MetaMask wallet',
      });
    }
    const { campaign, duplicate } = await applyContribution({
      campaignId,
      chainCampaignId,
      amount,
      wallet: contributorWallet,
      txHash,
      userId: req.user?.id,
    });

    res.json({ success: true, duplicate, campaign: buildCrowdfundingCampaign(campaign) });
  } catch (err) {
    console.error('Contribution update error:', err);
    res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update contribution',
    });
  }
};

exports.applyContribution = applyContribution;
