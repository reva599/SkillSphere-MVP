const Project = require("../repositories/projectRepository");
const User = require("../repositories/userRepository");
const Funding = require("../repositories/fundingRepository");
const CertificateSql = require("../repositories/certificateRepository");
const { pool } = require("../config/db");
const { getIO } = require("../config/socket");
const { PLATFORM_ROLES, getEffectiveRole, getRoleForWallet, isAdminWallet, normalizeWallet } = require("../config/admin");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { storeCertificateOnChain } = require("../services/certificateBlockchainService");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const JWT_EXPIRE = process.env.JWT_EXPIRE || "7d";
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || "";
const ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY || "";
const ADMIN_SECRET_KEY_HASH = process.env.ADMIN_SECRET_KEY_HASH || "";

let runtimeAdminSecretHashPromise = null;
let runtimeAdminPasswordHashPromise = null;

const getRuntimeAdminPasswordHash = () => {
  if (!runtimeAdminPasswordHashPromise) {
    runtimeAdminPasswordHashPromise = bcrypt.hash(ADMIN_PASSWORD, 12);
  }
  return runtimeAdminPasswordHashPromise;
};

const getRuntimeAdminSecretHash = () => {
  if (!runtimeAdminSecretHashPromise) {
    runtimeAdminSecretHashPromise = bcrypt.hash(ADMIN_SECRET_KEY, 12);
  }
  return runtimeAdminSecretHashPromise;
};

const verifyAdminSecret = async (secretKey) => {
  if (!secretKey || (!ADMIN_SECRET_KEY && !ADMIN_SECRET_KEY_HASH)) return false;

  if (ADMIN_SECRET_KEY_HASH) {
    return bcrypt.compare(String(secretKey), ADMIN_SECRET_KEY_HASH);
  }

  const runtimeHash = await getRuntimeAdminSecretHash();
  return bcrypt.compare(String(secretKey), runtimeHash);
};

const verifyAdminPassword = async (password) => {
  if (!password || (!ADMIN_PASSWORD && !ADMIN_PASSWORD_HASH)) return false;

  if (ADMIN_PASSWORD_HASH) {
    return bcrypt.compare(String(password), ADMIN_PASSWORD_HASH);
  }

  const runtimeHash = await getRuntimeAdminPasswordHash();
  return bcrypt.compare(String(password), runtimeHash);
};

const buildAdminSession = (user) => {
  const token = jwt.sign(
    { id: user._id, role: "ADMIN", admin: true, walletAddress: user.walletAddress },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRE }
  );

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: "ADMIN",
      walletAddress: user.walletAddress,
    },
  };
};

const createCertificateId = () => `SKL-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

const createCertificateHash = (payload) => crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");

const getCertificateBlockchainProof = async ({ hash, walletAddress, tokenURI, fallbackTokenId }) => {
  const proof = await storeCertificateOnChain({
    verificationHash: hash,
    recipientWallet: walletAddress,
    tokenURI,
  });

  return {
    txHash: proof.txHash,
    blockNumber: proof.blockNumber,
    verificationHash: proof.verificationHash,
    tokenId: proof.tokenId || fallbackTokenId,
  };
};

const getCertificateApprovalErrorResponse = (error) => {
  const code = error?.code || "BLOCKCHAIN_TRANSACTION_FAILED";
  const messageByCode = {
    INSUFFICIENT_FUNDS: "Admin wallet has insufficient ETH for gas fees.",
    NETWORK_ERROR: "Blockchain RPC is unavailable. Check the configured network.",
    TIMEOUT: "Blockchain transaction timed out. Check the network and try again.",
    CHAIN_ID_MISMATCH: error?.message || "Backend and wallet chain IDs do not match.",
    CERTIFICATE_CONTRACT_NOT_DEPLOYED: "Certificate contract is not deployed on the configured network.",
    SIGNER_NOT_CONFIGURED: "Admin minting wallet is not configured with a funded account on the configured network.",
    CERTIFICATE_CONTRACT_NOT_CONFIGURED: "Certificate contract address is not configured.",
  };

  return {
    status: code === "INSUFFICIENT_FUNDS" ? 402 : 502,
    body: {
      success: false,
      message: messageByCode[code] || error?.message || "Certificate blockchain transaction failed",
      code,
      blockchain: {
        expectedChainId: Number(process.env.CHAIN_ID || process.env.GANACHE_CHAIN_ID || 1337),
        network: process.env.BLOCKCHAIN_NETWORK || "configured blockchain network",
        walletAddress: error?.walletAddress,
        balanceEth: error?.balanceEth,
        requiredEth: error?.requiredEth,
      },
    },
  };
};

const getRequestChainId = (req) => {
  const value = String(req.headers["x-wallet-chain-id"] || "").trim();
  if (!value) return null;
  if (value.startsWith("0x")) return Number.parseInt(value, 16);
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
};

const validateAdminWalletChain = (req) => {
  const connectedChainId = getRequestChainId(req);
  const expectedChainId = Number(process.env.CHAIN_ID || process.env.GANACHE_CHAIN_ID || 1337);

  if (connectedChainId && expectedChainId && connectedChainId !== expectedChainId) {
    const networkName = process.env.BLOCKCHAIN_NETWORK || `chain ${expectedChainId}`;
    const error = new Error(`MetaMask is connected to chain ${connectedChainId}, but ${networkName} (${expectedChainId}) is required.`);
    error.code = "CHAIN_ID_MISMATCH";
    error.actualChainId = connectedChainId;
    error.expectedChainId = expectedChainId;
    return error;
  }

  return null;
};

const ensureEnvAdminUser = async () => {
  if (!ADMIN_EMAIL) return null;

  const existing = await User.findByEmail(ADMIN_EMAIL, { includePassword: true });
  if (existing) {
    const update = {};
    if (existing.role !== "ADMIN") update.role = "ADMIN";
    if (existing.isBlocked) update.isBlocked = false;
    if (ADMIN_PASSWORD && !existing.password) update.password = await bcrypt.hash(ADMIN_PASSWORD, 12);

    if (Object.keys(update).length) {
      return User.updateById(existing._id, update);
    }

    return existing;
  }

  const passwordHash = ADMIN_PASSWORD ? await bcrypt.hash(ADMIN_PASSWORD, 12) : undefined;
  return User.insert({
    name: "SkillSphere Admin",
    email: ADMIN_EMAIL,
    password: passwordHash,
    role: "ADMIN",
    isBlocked: false,
  });
};

const emitAdminAction = async (req, action, targetType, targetId, details = {}) => {
  const log = await pool.query(`INSERT INTO admin_logs(admin_id,action,target_type,target_id,details)
    VALUES($1,$2,$3,$4,$5::jsonb) RETURNING created_at`,
    [String(req.user.id),action,targetType,String(targetId || ""),JSON.stringify(details)]);

  getIO()?.emit("adminAction", {
    action,
    targetType,
    targetId,
    details,
    createdAt: log.rows[0].created_at,
  });
};

exports.adminLogin = async (req, res) => {
  try {
    const email = String(req.body.email || ADMIN_EMAIL || "").trim().toLowerCase();
    const { password, secretKey } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: "Admin email is required" });
    }

    let user = await User.findByEmail(email, { includePassword: true });
    const envPasswordMatches = await verifyAdminPassword(password);
    const dbPasswordMatches = Boolean(user?.password && password)
      ? await bcrypt.compare(String(password), user.password)
      : false;
    const passwordMatches = envPasswordMatches || dbPasswordMatches;
    const secretMatches = await verifyAdminSecret(secretKey);

    if (!user && email === ADMIN_EMAIL && (envPasswordMatches || secretMatches)) {
      user = await ensureEnvAdminUser();
    }

    if (!passwordMatches && !secretMatches) {
      return res.status(401).json({ success: false, message: "Invalid admin credentials" });
    }

    if (!user) {
      return res.status(401).json({ success: false, message: "Admin account not found" });
    }

    if (String(user.role || "").toUpperCase() !== "ADMIN") {
      user = await User.updateById(user._id, { role: "ADMIN", isBlocked: false });
    }

    if (user.isBlocked) {
      return res.status(403).json({ success: false, message: "Admin account is blocked" });
    }

    await emitAdminAction({ user: { id: user._id } }, "ADMIN_LOGIN", "admin", user._id, { email: user.email });

    return res.json({
      success: true,
      ...buildAdminSession(user),
    });
  } catch (error) {
    console.error("Admin login error:", error);
    return res.status(500).json({ success: false, message: "Admin login failed" });
  }
};

exports.adminRegister = async (req, res) => {
  const walletAddress = normalizeWallet(req.body.walletAddress || req.body.wallet);
  const { secretKey } = req.body;

  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    return res.status(400).json({ success: false, message: "Valid wallet address is required" });
  }

  if (!isAdminWallet(walletAddress)) {
    return res.status(403).json({ success: false, message: "Wallet is not allowed to become admin" });
  }

  const secretMatches = await verifyAdminSecret(secretKey);
  if (!secretMatches) {
    return res.status(403).json({ success: false, message: "Invalid admin key" });
  }

  const existingAdmin = await User.findAdminExceptWallet(walletAddress);
  if (existingAdmin && String(process.env.ALLOW_MULTIPLE_ADMINS || "false").toLowerCase() !== "true") {
    return res.status(409).json({ success: false, message: "An admin account already exists" });
  }

  const existingUser = await User.findByWallet(walletAddress);
  const fallbackEmail = `admin-${walletAddress.slice(2, 12)}@skillsphere.local`;
  const user = existingUser
    ? await User.updateById(existingUser._id, {
        name: existingUser?.name || "SkillSphere Admin",
        email: existingUser?.email || fallbackEmail,
        walletAddress,
        role: "ADMIN",
        isBlocked: false,
      })
    : await User.insert({ name: "SkillSphere Admin", email: fallbackEmail, walletAddress, role: "ADMIN", isBlocked: false });

  return res.status(201).json({
    success: true,
    message: "Admin wallet registered successfully. Sign the wallet message to enter the admin area.",
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: getEffectiveRole(user),
      walletAddress: user.walletAddress,
    },
  });
};

exports.getAdminStats = async (req, res) => {
  const [statsResult, logsResult] = await Promise.all([
    pool.query(`SELECT
      (SELECT count(*)::int FROM projects) AS projects,
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM funding) AS campaigns,
      (SELECT count(*)::int FROM proposals) AS proposals,
      (SELECT count(*)::int FROM certificates) AS certificates,
      (SELECT count(*)::int FROM proposals WHERE status <> 'rejected' AND executed=false) AS active_votes,
      (SELECT COALESCE(sum(raised_amount),0)::numeric FROM funding) AS raised,
      (SELECT count(*)::int FROM projects WHERE nft_token_id IS NOT NULL AND nft_token_id <> '') AS nfts,
      (SELECT count(*)::int FROM funding WHERE status='active') AS active_funding,
      (SELECT count(*)::int FROM users WHERE is_blocked=true) AS blocked,
      (SELECT count(*)::int FROM projects WHERE status='pending') AS pending_projects`),
    pool.query(`SELECT l.*,u.name AS admin_name,u.email AS admin_email FROM admin_logs l
      LEFT JOIN users u ON u.id=l.admin_id ORDER BY l.created_at DESC LIMIT 20`),
  ]);
  const s = statsResult.rows[0];
  const totalProjects=s.projects,totalUsers=s.users,totalCampaigns=s.campaigns,totalDaoProposals=s.proposals,
    totalCertificates=s.certificates,activeDaoVotes=s.active_votes,totalNFTs=s.nfts,activeFunding=s.active_funding,
    blockedUsers=s.blocked,pendingProjects=s.pending_projects;
  const logs = logsResult.rows.map((row) => ({ _id:row.id,admin:{_id:row.admin_id,name:row.admin_name,email:row.admin_email},
    action:row.action,targetType:row.target_type,targetId:row.target_id,details:row.details,createdAt:row.created_at }));

  res.json({
    success: true,
    stats: {
      totalProjects,
      totalUsers,
      totalCampaigns,
      totalDaoProposals,
      totalCertificates,
      totalNFTs,
      totalFunds: s.raised,
      totalFundingRaised: s.raised,
      activeDaoVotes,
      activeFunding,
      blockedUsers,
      pendingProjects,
    },
    logs,
  });
};

exports.listProjects = async (req, res) => {
  const projects = await Project.findAll();
  res.json({ success: true, projects });
};

exports.updateProjectStatus = async (req, res) => {
  const { status } = req.body;
  const allowed = ["pending", "verified", "minted", "mint_failed", "approved", "rejected", "featured", "frozen"];
  if (!allowed.includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid project status" });
  }

  const updated = await pool.query(`UPDATE projects SET status=$1,
    featured=CASE WHEN $1='featured' THEN true ELSE featured END,
    is_frozen=CASE WHEN $1='frozen' THEN true ELSE is_frozen END,updated_at=now()
    WHERE id=$2 RETURNING id`,[status,String(req.params.id)]);
  const project = updated.rowCount ? await Project.findById(req.params.id) : null;
  if (!project) return res.status(404).json({ success: false, message: "Project not found" });

  getIO()?.emit("projectUpdated", project);
  await emitAdminAction(req, `PROJECT_${status.toUpperCase()}`, "project", project._id, { status });

  res.json({ success: true, project });
};

exports.deleteProjectAdmin = async (req, res) => {
  const result = await pool.query("DELETE FROM projects WHERE id=$1 RETURNING id",[String(req.params.id)]);
  if (!result.rowCount) return res.status(404).json({ success: false, message: "Project not found" });

  getIO()?.emit("projectDeleted", { projectId: req.params.id });
  await emitAdminAction(req, "PROJECT_DELETED", "project", req.params.id);

  res.json({ success: true, message: "Project deleted" });
};

exports.listUsers = async (req, res) => {
  const users = await User.listAll();
  res.json({ success: true, users });
};

exports.updateUserAdmin = async (req, res) => {
  const { role, isBlocked } = req.body;
  const update = {};
  const targetUser = await User.findById(req.params.id);
  if (!targetUser) return res.status(404).json({ success: false, message: "User not found" });
  const targetWalletRole = getRoleForWallet(targetUser.walletAddress);

  if (role) {
    const nextRole = String(role).toUpperCase();
    if (!PLATFORM_ROLES.includes(nextRole)) {
      return res.status(400).json({ success: false, message: "Invalid role" });
    }
    if (String(req.params.id) === String(req.user.id) && nextRole !== "ADMIN") {
      return res.status(400).json({ success: false, message: "You cannot remove your own admin role" });
    }
    if (nextRole === "USER" && targetWalletRole === "ADMIN") {
      return res.status(400).json({ success: false, message: "Configured admin wallet cannot be demoted" });
    }
    update.role = nextRole;
  }

  if (typeof isBlocked === "boolean") {
    if (String(req.params.id) === String(req.user.id) && isBlocked) {
      return res.status(400).json({ success: false, message: "You cannot block your own admin account" });
    }
    update.isBlocked = isBlocked;
  }

  const user = await User.updateById(req.params.id, update);
  if (!user) return res.status(404).json({ success: false, message: "User not found" });

  getIO()?.emit("userUpdated", user);
  await emitAdminAction(req, "USER_UPDATED", "user", user._id, update);

  res.json({ success: true, user });
};

exports.deleteUserAdmin = async (req, res) => {
  if (String(req.params.id) === String(req.user.id)) {
    return res.status(400).json({ success: false, message: "You cannot delete your own admin account" });
  }

  const user = await User.findById(req.params.id, { includePassword: true });
  if (!user) return res.status(404).json({ success: false, message: "User not found" });
  if (getEffectiveRole(user) === "ADMIN") {
    return res.status(400).json({ success: false, message: "Admin users cannot be deleted from this panel" });
  }

  await User.deleteById(req.params.id);
  getIO()?.emit("userDeleted", { userId: req.params.id });
  await emitAdminAction(req, "USER_DELETED", "user", req.params.id, { email: user.email });

  res.json({ success: true, message: "User deleted" });
};

exports.listDao = async (req, res) => {
  const result = await pool.query(`SELECT p.*,u.name AS creator_name,u.email AS creator_email FROM proposals p
    LEFT JOIN users u ON u.id=p.created_by ORDER BY p.created_at DESC`);
  const proposals = result.rows.map((row) => ({_id:row.id,proposalId:row.proposal_id,title:row.title,
    description:row.description,proposalType:row.proposal_type,duration:row.duration,deadline:row.deadline,
    quorum:row.quorum,chainProposalId:row.chain_proposal_id,chainTxHash:row.chain_tx_hash,
    approvalWorkflow:row.approval_workflow,votes:row.votes,votesFor:row.votes_for,votesAgainst:row.votes_against,
    voteRecords:row.vote_records,createdBy:row.created_by?{_id:row.created_by,name:row.creator_name,email:row.creator_email}:null,
    creatorWallet:row.creator_wallet,executed:row.executed,status:row.status,createdAt:row.created_at,updatedAt:row.updated_at}));
  res.json({ success: true, proposals });
};

exports.updateDaoProposal = async (req, res) => {
  const allowed = {};
  if (typeof req.body.executed === "boolean") allowed.executed = req.body.executed;
  if (req.body.status) {
    const status = String(req.body.status).toLowerCase();
    if (!["pending", "approved", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid DAO status" });
    }
    allowed.status = status;
  }

  const updated = await pool.query(`UPDATE proposals SET status=COALESCE($1,status),executed=COALESCE($2,executed),updated_at=now()
    WHERE id=$3 RETURNING id`,[allowed.status ?? null,allowed.executed ?? null,String(req.params.id)]);
  if (!updated.rowCount) return res.status(404).json({ success: false, message: "Proposal not found" });
  const proposalResult=await pool.query(`SELECT p.*,u.name AS creator_name,u.email AS creator_email FROM proposals p LEFT JOIN users u ON u.id=p.created_by WHERE p.id=$1`,[String(req.params.id)]);
  const pr=proposalResult.rows[0];
  const proposal={_id:pr.id,title:pr.title,description:pr.description,proposalType:pr.proposal_type,votes:pr.votes,
    votesFor:pr.votes_for,votesAgainst:pr.votes_against,voteRecords:pr.vote_records,status:pr.status,executed:pr.executed,
    createdBy:pr.created_by?{_id:pr.created_by,name:pr.creator_name,email:pr.creator_email}:null};

  getIO()?.emit("daoUpdated", proposal);
  getIO()?.emit("dao:update", {
    type: "PROPOSAL_STATUS_CHANGED",
    proposalId: proposal._id,
    proposal,
    status: proposal.status,
    emittedAt: new Date().toISOString(),
  });
  await emitAdminAction(req, "DAO_UPDATED", "proposal", proposal._id, allowed);

  res.json({ success: true, proposal });
};

exports.listFunding = async (req, res) => {
  const funding = await Funding.list();
  res.json({ success: true, funding });
};

exports.updateFunding = async (req, res) => {
  const allowed = {};

  if (typeof req.body.milestoneApproved === "boolean") {
    allowed.milestoneApproved = req.body.milestoneApproved;
  }

  if (req.body.status) {
    const status = String(req.body.status).toLowerCase();
    if (!["pending_approval", "active", "stopped", "completed", "funded", "rejected", "frozen"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid funding status" });
    }
    allowed.status = status === "frozen" ? "stopped" : status;
    if (status === "frozen") allowed.stoppedReason = "Frozen by admin review";
  }

  if (typeof req.body.stoppedReason === "string") {
    allowed.stoppedReason = req.body.stoppedReason.trim().slice(0, 240);
  }

  const funding = await Funding.updateAdmin(req.params.id, allowed);
  if (!funding) return res.status(404).json({ success: false, message: "Funding record not found" });

  getIO()?.emit("fundingUpdated", funding);
  await emitAdminAction(req, "FUNDING_UPDATED", "funding", funding._id, allowed);

  res.json({ success: true, funding });
};

exports.listCertificates = async (req, res) => {
  const certificates = await CertificateSql.listAll();
  res.json({ success: true, certificates });
};

exports.updateCertificate = async (req, res) => {
  const allowed = {};
  if (req.body.status) {
    const status = String(req.body.status).toLowerCase();
    if (!["pending", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid certificate status" });
    }
    if (status === "pending") {
      return res.status(400).json({
        success: false,
        message: "Approved certificates cannot be moved back to pending. Create a new request instead.",
      });
    }
    allowed.status = status;
  }
  if (typeof req.body.rejectionReason === "string") {
    allowed.rejectionReason = req.body.rejectionReason.trim().slice(0, 240);
  }

  const current = await CertificateSql.findById(req.params.id);
  if (current?.status === "approved") {
    return res.status(400).json({ success: false, message: "Approved certificates cannot be changed by this operation." });
  }
  const certificate = await CertificateSql.updateAdmin(req.params.id, {
    status: allowed.status || current?.status || "pending",
    rejectionReason: allowed.rejectionReason || current?.rejectionReason,
  });
  if (!certificate) return res.status(404).json({ success: false, message: "Certificate not found" });

  getIO()?.emit("certificateUpdated", certificate);
  await emitAdminAction(req, "CERTIFICATE_UPDATED", "certificate", certificate._id, allowed);

  res.json({ success: true, certificate });
};

exports.approveCertificateRequest = async (req, res) => {
  const chainError = validateAdminWalletChain(req);
  if (chainError) {
    const response = getCertificateApprovalErrorResponse(chainError);
    return res.status(400).json(response.body);
  }

  const certificate = await CertificateSql.findById(req.params.id);
  if (!certificate) {
    return res.status(404).json({ success: false, message: "Certificate request not found" });
  }

  if (certificate.status !== "pending") {
    return res.status(400).json({ success: false, message: "Only pending certificate requests can be approved" });
  }

  if (certificate.txHash || certificate.tokenId || certificate.hash) {
    return res.status(409).json({
      success: false,
      message: "This request already has generated certificate proof and cannot be approved again.",
    });
  }

  const project = certificate.project || certificate.projectId;
  const user = certificate.user || certificate.userId;
  if (!project || !user) {
    return res.status(400).json({
      success: false,
      message: "Certificate request must reference a valid user and project before approval.",
    });
  }

  const projectOwnerId = String(project.owner?._id || project.owner || "");
  const requestUserId = String(user._id || user || "");
  if (projectOwnerId && projectOwnerId !== requestUserId) {
    return res.status(400).json({
      success: false,
      message: "Certificate request user does not match the project owner.",
    });
  }

  const issueDate = new Date();
  const certificateId = createCertificateId();
  const payload = {
    certificateId,
    userName: certificate.userName || user?.name,
    projectTitle: certificate.projectTitle || project?.title,
    walletAddress: certificate.walletAddress || user?.walletAddress || project?.ownershipWallet,
    issuedAt: issueDate.toISOString(),
    requestId: certificate._id,
  };
  const hash = createCertificateHash(payload);
  const tokenId = `SS-${certificateId.replace(/[^A-Z0-9]/gi, "").slice(-10)}`;
  const verificationUrl = `${process.env.CLIENT_URL || "https://skillsphere.com"}/verify/${encodeURIComponent(certificateId)}`;
  const tokenURI = `ipfs://certificate/${hash}`;

  let blockchainProof;
  try {
    blockchainProof = await getCertificateBlockchainProof({
      hash,
      walletAddress: payload.walletAddress,
      tokenURI,
      fallbackTokenId: tokenId,
    });
  } catch (error) {
    console.error("Certificate blockchain approval failed:", error?.message || error);
    const response = getCertificateApprovalErrorResponse(error);
    return res.status(response.status).json(response.body);
  }

  const userName = payload.userName || "SkillSphere User";
  const projectTitle = payload.projectTitle || "SkillSphere Project";
  const metadata = {
      name: `SkillSphere Certificate - ${projectTitle}`,
      description: `Blockchain-verifiable SkillSphere credential issued to ${userName}.`,
      image: `ipfs://certificate/${hash}/image.png`,
      ipfsReady: true,
      attributes: [
        { trait_type: "Project", value: projectTitle },
        { trait_type: "Recipient", value: userName },
        { trait_type: "Wallet", value: payload.walletAddress || "" },
        { trait_type: "Approval", value: "Admin Approved" },
      ],
    };
  const populated = await CertificateSql.finalizeApproval(certificate._id, {
    certificateId, userName, recipientEmail: certificate.recipientEmail || user?.email,
    projectTitle, description: certificate.description || project?.description,
    walletAddress: payload.walletAddress || "", issuedAt: issueDate, adminId: req.user.id,
    hash, verificationHash: blockchainProof.verificationHash || `0x${hash}`, tokenURI,
    metadata, tokenId: blockchainProof.tokenId || tokenId, txHash: blockchainProof.txHash,
    blockNumber: blockchainProof.blockNumber, blockchainNetwork: process.env.BLOCKCHAIN_NETWORK || "SkillSphere Chain",
    verificationUrl,
  });
  if (!populated) return res.status(409).json({ success: false, message: "Certificate request is no longer pending." });
  getIO()?.emit("certificateApproved", populated);
  getIO()?.emit("certificateIssued", populated);
  getIO()?.emit("certificateUpdated", populated);
  await emitAdminAction(req, "CERTIFICATE_APPROVED", "certificate", certificate._id, {
    certificateId,
    txHash: populated.txHash,
    blockNumber: populated.blockNumber,
    user: populated.user?.email || populated.recipientEmail,
  });

  res.json({ success: true, certificate: populated, txHash: populated.txHash });
};

exports.rejectCertificateRequest = async (req, res) => {
  const certificate = await CertificateSql.findById(req.params.id);
  if (!certificate) {
    return res.status(404).json({ success: false, message: "Certificate request not found" });
  }

  if (certificate.status !== "pending") {
    return res.status(400).json({ success: false, message: "Only pending certificate requests can be rejected" });
  }

  const rejectionReason = String(req.body.reason || "Rejected by admin review").slice(0, 240);
  const populated = await CertificateSql.rejectRequest(req.params.id, req.user.id, rejectionReason);
  if (!populated) return res.status(409).json({ success: false, message: "Certificate request is no longer pending." });
  getIO()?.emit("certificateRejected", populated);
  getIO()?.emit("certificateUpdated", populated);
  await emitAdminAction(req, "CERTIFICATE_REJECTED", "certificate", certificate._id, {
    reason: rejectionReason,
  });

  res.json({ success: true, certificate: populated });
};

exports.issueCertificateAdmin = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: "Direct admin certificate issuance is disabled. Use POST /api/admin/certificates/approve/:id for a pending request.",
  });
};
