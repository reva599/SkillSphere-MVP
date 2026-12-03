const Project = require('../repositories/projectRepository');
const { getDatabaseStatus } = require('../config/db');
const { validationResult } = require('express-validator');
const { getIO } = require('../config/socket');
const { createProjectHash, mintProjectNFT } = require('../services/blockchainService');

const normalizeTechnologies = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Fall through to comma-separated text handling.
    }

    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }

  return [];
};

/* =====================================================
   CREATE PROJECT WITH FILE UPLOAD
   POST /api/projects
===================================================== */
exports.createProject = async (req, res) => {
  try {
    console.log('[PROJECT] Raw req.body:', req.body);
    console.log('[PROJECT] Raw req.files:', req.files?.map((file) => ({
      field: file.fieldname,
      name: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    })) || []);

    if (!getDatabaseStatus().connected) {
      console.error('[PROJECT] PostgreSQL database unavailable.');
      return res.status(503).json({
        success: false,
        message: 'Database unavailable. Please check PostgreSQL connection and try again.',
      });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      console.warn('[PROJECT] Validation failed:', {
        body: req.body,
        files: req.files?.map((file) => ({
          name: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
        })) || [],
        errors: errors.array(),
      });

      return res.status(400).json({
        success: false,
        message: errors.array()[0]?.msg || 'Invalid project payload',
        errors: errors.array()
      });
    }

    const {
      title,
      description,
      category,
      technologies,
      techStack,
      fileUrl,
      ownershipWallet,
      ownerWallet: ownerWalletAlias,
      owner,
    } = req.body;

    const parsedTechnologies = normalizeTechnologies(technologies || techStack);
    const ownerWallet = ownershipWallet || ownerWalletAlias || owner;

    console.log('[PROJECT] Create payload:', {
      title,
      descriptionLength: String(description || '').length,
      category,
      fileUrl,
      ownerWallet,
      technologies: parsedTechnologies,
      fileCount: req.files?.length || 0,
      userId: req.user?.id,
    });

    if (!title || !description || !category || !fileUrl || !ownerWallet || parsedTechnologies.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Missing required project fields. Include title, description, category, fileUrl, technologies, and ownerWallet.',
      });
    }

    // Log uploaded files
    if (req.files && req.files.length > 0) {
      console.log(`[PROJECT] Received ${req.files.length} file(s):`);
      req.files.forEach((file) => {
        console.log(`  - ${file.originalname} (${file.size} bytes, MIME: ${file.mimetype})`);
      });
    }

    const projectHash = createProjectHash({
      title,
      description,
      category,
      technologies: parsedTechnologies,
      owner: ownerWallet,
      fileUrl,
      createdBy: req.user.id,
    });
    const metadataUri = `skillsphere://${projectHash}`;
    const aiSummary = `${title} combines ${parsedTechnologies.slice(0, 4).join(', ')} to solve a ${category} problem.`;

    let mintResult = {
      skipped: true,
      txHash: null,
      nftHash: null,
      nftStatus: 'Skipped',
      reason: 'NFT minting was not attempted',
    };
    let nftHash = null;
    let status = 'pending';

    try {
      mintResult = await mintProjectNFT({
        ownerWallet,
        metadataUri,
      });
      nftHash = mintResult.txHash || null;
      mintResult.nftHash = nftHash;
      mintResult.nftStatus = nftHash ? 'Minted' : 'Skipped';
      status = mintResult.skipped ? 'verified' : 'minted';
    } catch (mintError) {
      status = 'mint_failed';
      nftHash = null;
      mintResult = {
        skipped: true,
        txHash: null,
        nftHash: null,
        nftStatus: 'Skipped',
        reason: mintError?.reason || mintError?.shortMessage || mintError?.message || 'NFT mint failed',
      };
      console.error('[BLOCKCHAIN] NFT mint failed:', mintResult.reason);
    }

    const project = await Project.create({
      title,
      description,
      category,
      techStack: parsedTechnologies,
      githubLink: fileUrl,
      ownershipWallet: ownerWallet,
      projectHash,
      txHash: nftHash,
      nftHash,
      status,
      owner: req.user.id,
      workflow: {
        uploadCompletedAt: new Date(),
        aiSummary,
        stage: 'review',
      },
      ipfsMetadata: {
        cid: projectHash,
        metadataUri,
        storageProvider: 'ipfs-ready',
      },
      // Store file metadata
      uploadedFiles: req.files 
        ? req.files.map(file => ({
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            uploadedAt: new Date(),
          }))
        : [],
    });

    getIO()?.emit('projectAdded', project);

    res.status(201).json({
      success: true,
      message: 'Project created',
      project,
      filesUploaded: req.files ? req.files.length : 0,
      nftStatus: nftHash ? 'Minted' : 'Skipped',
      blockchain: mintResult,
    });
  } catch (error) {
    console.error('Create Project Error:', error);
    if (error?.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors || {})[0]?.message || 'Project validation failed',
        error: error.message,
      });
    }

    res.status(500).json({
      success: false,
      message: error?.message || 'Failed to create project',
      error: error.message,
    });
  }
};

/* =====================================================
   GET ALL PROJECTS
   GET /api/projects
===================================================== */
exports.getAllProjects = async (req, res) => {
  try {
    const projects = await Project.findAll();

    res.status(200).json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("Get All Projects Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch projects",
    });
  }
};

/* =====================================================
   GET USER PROJECTS
   GET /api/projects/user
===================================================== */
exports.getUserProjects = async (req, res) => {
  try {
    const projects = await Project.findByOwner(req.user.id);

    res.status(200).json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("User Projects Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch user projects",
    });
  }
};

/* =====================================================
   GET SINGLE PROJECT
   GET /api/projects/:id
===================================================== */
exports.getSingleProject = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const project = await Project.findById(req.params.id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    // Optional: Increment view count
    const viewedProject = await Project.incrementViews(project._id);

    res.status(200).json({
      success: true,
      project: viewedProject,
    });
  } catch (error) {
    console.error('Get Single Project Error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch project',
    });
  }
};

/* =====================================================
   PROJECT ACTIVITY (for Dashboard)
   GET /api/projects/activity
===================================================== */
exports.getProjectActivity = async (req, res) => {
  try {
    const projects = await Project.findByOwner(req.user.id, { limit: 10 });

    const activity = projects.map(project => ({
      id: project._id,
      title: project.title,
      updatedAt: project.updatedAt,
      views: project.views || 0,
      likes: project.likes?.length || 0,
    }));

    res.status(200).json({
      success: true,
      activity,
    });
  } catch (error) {
    console.error("Project Activity Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch activity",
    });
  }
};

/* =====================================================
   DELETE PROJECT
   DELETE /api/projects/:id
===================================================== */
exports.deleteProject = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found',
      });
    }

    if (String(project.owner?._id || project.owner) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'You can delete only your own projects',
      });
    }

    await Project.deleteOwned(project._id, req.user.id);

    res.status(200).json({
      success: true,
      message: 'Project removed successfully',
    });
  } catch (error) {
    console.error("Delete Project Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to remove project",
    });
  }
};

exports.likeProject = async (req, res) => {
  try {
    const userId = req.user.id;
    const likes = await Project.like(req.params.id, userId);
    if (likes === null) return res.status(404).json({ success: false, message: 'Project not found' });

    const payload = {
      projectId: req.params.id,
      likes,
      liked: true,
    };

    getIO()?.emit('likeUpdated', payload);

    res.status(200).json({ success: true, ...payload });
  } catch (error) {
    console.error('[PROJECT] Like error:', error);
    res.status(500).json({ success: false, message: 'Failed to like project' });
  }
};

exports.voteProject = async (req, res) => {
  try {
    const { vote } = req.body;

    if (!['yes', 'no'].includes(vote)) {
      return res.status(400).json({ success: false, message: 'Vote must be yes or no' });
    }

    const userId = req.user.id;
    const voterWallet = String(req.user.walletAddress || '').toLowerCase();
    const result = await Project.vote(req.params.id, userId, voterWallet, vote);
    if (result.missing) return res.status(404).json({ success: false, message: 'Project not found' });
    if (result.duplicate) {
      return res.status(409).json({ success: false, message: 'You already voted on this project' });
    }

    const payload = {
      projectId: req.params.id,
      votes: result.votes,
    };

    getIO()?.emit('voteUpdated', payload);

    res.status(200).json({ success: true, ...payload });
  } catch (error) {
    console.error('[PROJECT] Vote error:', error);
    res.status(500).json({ success: false, message: 'Failed to vote' });
  }
};

exports.fundProject = async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    const txHash = req.body.txHash;

    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Funding amount must be greater than 0' });
    }

    const totalAmount = await Project.addFunding(req.params.id, req.user.id, req.user.walletAddress, amount, txHash);
    if (totalAmount === null) return res.status(404).json({ success: false, message: 'Project not found' });

    const payload = {
      projectId: req.params.id,
      totalAmount,
      amount,
      txHash,
    };

    getIO()?.emit('fundUpdated', payload);

    res.status(200).json({ success: true, ...payload });
  } catch (error) {
    console.error('[PROJECT] Funding error:', error);
    res.status(500).json({ success: false, message: 'Failed to fund project' });
  }
};

exports.markCertificateMinted = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Client-side certificate mint marking is disabled. Certificates are minted only after admin approval.',
  });
};
