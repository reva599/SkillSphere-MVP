const { ethers } = require('ethers');
const { validationResult } = require('express-validator');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../repositories/userRepository');
const { getDatabaseStatus } = require('../config/db');
const { getEffectiveRole, normalizeWallet } = require('../config/admin');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const JWT_EXPIRE = process.env.JWT_EXPIRE || '7d';

const buildSession = (user) => {
  const effectiveRole = getEffectiveRole(user);
  const token = jwt.sign(
    { id: user._id, role: effectiveRole, walletAddress: user.walletAddress },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRE }
  );

  return {
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: effectiveRole,
      walletAddress: user.walletAddress,
    },
  };
};

const ensureDbConnection = (res) => {
  if (!getDatabaseStatus().connected) {
    res.status(503).json({
      success: false,
      message: 'Database unavailable. Please try again shortly.',
    });
    return false;
  }
  return true;
};

exports.register = async (req, res) => {
  try {
    if (!ensureDbConnection(res)) return;

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { email, name, password, walletAddress } = req.body;
    const normalizedWallet = normalizeWallet(walletAddress);
    if (normalizedWallet && !ethers.isAddress(normalizedWallet || '')) {
      return res.status(400).json({
        success: false,
        message: 'Wallet address must be valid or left empty'
      });
    }

    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User already exists'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await User.insert({
      name,
      email: email.toLowerCase(),
      password: passwordHash,
      role: getEffectiveRole({ walletAddress: normalizedWallet }),
      walletAddress: normalizedWallet || undefined,
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully. Please login.',
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

exports.login = async (req, res) => {
  try {
    if (!ensureDbConnection(res)) return;

    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    const user = await User.findByEmail(email, { includePassword: true });
    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been blocked by an administrator',
      });
    }

    return res.status(200).json({
      success: true,
      ...buildSession(user),
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

exports.getProfile = async (req, res) => {
  try {
    if (!ensureDbConnection(res)) return;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const effectiveRole = getEffectiveRole(user);

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        isBlocked: user.isBlocked,
        walletAddress: user.walletAddress,
        verifiedContributor: user.verifiedContributor,
        reputation: user.reputation,
        headline: user.headline,
        phone: user.phone,
        location: user.location,
        organization: user.organization,
        website: user.website,
        github: user.github,
        linkedin: user.linkedin,
        bio: user.bio,
        skills: user.skills,
        interests: user.interests,
        avatarUrl: user.avatarUrl,
        verifiedContributor: user.verifiedContributor,
        reputation: user.reputation,
      },
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    if (!ensureDbConnection(res)) return;

    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const { name, profile, walletAddress } = req.body;

    const updateFields = {};
    if (name) updateFields.name = name;
    if (walletAddress) {
      const normalizedWallet = normalizeWallet(walletAddress);
      if (normalizedWallet !== normalizeWallet(req.user.walletAddress)) {
        return res.status(403).json({
          success: false,
          message: 'Wallet address changes are not allowed from this request',
        });
      }
    }
    if (profile) {
      if (profile.bio) updateFields.bio = profile.bio;
      if (profile.website) updateFields.website = profile.website;
      if (profile.github) updateFields.github = profile.github;
      if (profile.linkedin) updateFields.linkedin = profile.linkedin;
      if (profile.headline) updateFields.headline = profile.headline;
      if (profile.phone) updateFields.phone = profile.phone;
      if (profile.location) updateFields.location = profile.location;
      if (profile.organization) updateFields.organization = profile.organization;
      if (profile.skills) updateFields.skills = profile.skills;
      if (profile.interests) updateFields.interests = profile.interests;
      if (profile.avatarUrl) updateFields.avatarUrl = profile.avatarUrl;
    }

    const user = await User.updateById(req.user.id, updateFields);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const effectiveRole = getEffectiveRole(user);

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        isBlocked: user.isBlocked,
        walletAddress: user.walletAddress,
        headline: user.headline,
        phone: user.phone,
        location: user.location,
        organization: user.organization,
        website: user.website,
        github: user.github,
        linkedin: user.linkedin,
        bio: user.bio,
        skills: user.skills,
        interests: user.interests,
        avatarUrl: user.avatarUrl,
        verifiedContributor: user.verifiedContributor,
        reputation: user.reputation,
      },
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

exports.verifyWallet = async (req, res) => {
  try {
    if (!ensureDbConnection(res)) return;

    const { walletAddress, signature, message, chainId } = req.body || {};
    const normalizedWallet = normalizeWallet(walletAddress);

    if (!ethers.isAddress(normalizedWallet || '')) {
      return res.status(400).json({ success: false, message: 'Valid walletAddress is required' });
    }

    if (!signature || !message) {
      return res.status(400).json({ success: false, message: 'Wallet signature and message are required' });
    }

    const recovered = normalizeWallet(ethers.verifyMessage(String(message), signature));
    if (recovered !== normalizedWallet) {
      return res.status(403).json({ success: false, message: 'Wallet signature verification failed' });
    }

    const signatureHash = crypto.createHash('sha256').update(String(signature)).digest('hex');
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const identity = {
      address: normalizedWallet,
      chainId: chainId ? String(chainId) : undefined,
      provider: 'MetaMask',
      verified: true,
      signatureHash,
      verifiedAt: new Date(),
      lastUsedAt: new Date(),
    };

    const identities = user.walletIdentities || [];
    const existingIndex = identities.findIndex((item) => normalizeWallet(item.address) === normalizedWallet);
    if (existingIndex >= 0) identities[existingIndex] = { ...identities[existingIndex], ...identity };
    else identities.push(identity);
    const updatedUser = await User.updateById(req.user.id, {
      walletIdentities: identities,
      walletAddress: normalizedWallet,
      role: getEffectiveRole({ ...user, walletAddress: normalizedWallet }),
    });

    res.json({
      success: true,
      message: 'Wallet verified',
      ...buildSession(updatedUser),
    });
  } catch (error) {
    console.error('Wallet verification error:', error);
    res.status(500).json({ success: false, message: 'Wallet verification failed' });
  }
};
