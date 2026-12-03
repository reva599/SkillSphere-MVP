const { body, param } = require('express-validator');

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

exports.validateRegistration = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Name can only contain letters and spaces'),
  body('walletAddress')
    .optional({ checkFalsy: true })
    .isEthereumAddress()
    .withMessage('Wallet address must be a valid Ethereum address'),
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters'),
  body('confirmPassword')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('Passwords do not match');
      }
      return true;
    }),
];

exports.validateProfileUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Name can only contain letters and spaces'),
  body('profile.bio')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters'),
  body('profile.website')
    .optional()
    .isURL()
    .withMessage('Website must be a valid URL'),
  body('profile.github')
    .optional()
    .matches(/^https?:\/\/(www\.)?github\.com\/[a-zA-Z0-9_-]+$/)
    .withMessage('GitHub must be a valid GitHub profile URL'),
  body('profile.linkedin')
    .optional()
    .matches(/^https?:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+$/)
    .withMessage('LinkedIn must be a valid LinkedIn profile URL'),
  body('walletAddress')
    .optional()
    .matches(/^0x[a-fA-F0-9]{40}$/)
    .withMessage('Wallet address must be a valid Ethereum address'),
];

exports.validateProjectCreation = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be between 10 and 2000 characters'),
  body('category')
    .isIn(['web-development', 'mobile-app', 'ai-ml', 'blockchain', 'data-science', 'design', 'iot', 'healthcare', 'energy', 'cloud-computing', 'cybersecurity', 'gaming', 'defi', 'nft', 'web3', 'social-impact', 'other'])
    .withMessage('Invalid category'),
  body('technologies')
    .custom((value, { req }) => {
      const technologies = normalizeTechnologies(value || req.body.techStack);

      if (technologies.length < 1 || technologies.length > 10) {
        throw new Error('Enter 1 to 10 technologies');
      }

      const invalidTechnology = technologies.find(
        (item) => item.length < 1 || item.length > 50
      );

      if (invalidTechnology) {
        throw new Error('Each technology must be a string between 1-50 characters');
      }

      return true;
    }),
  body('fileUrl')
    .optional({ checkFalsy: true })
    .isURL()
    .withMessage('File URL / repository must be valid'),
  body('ownershipWallet')
    .custom((value, { req }) => {
      const owner = value || req.body.ownerWallet || req.body.owner;
      if (!/^0x[a-fA-F0-9]{40}$/.test(owner || '')) {
        throw new Error('Owner wallet address must be a valid Ethereum address');
      }
      return true;
    }),
  body('githubUrl')
    .optional()
    .isURL()
    .withMessage('GitHub URL must be valid'),
  body('demoUrl')
    .optional()
    .isURL()
    .withMessage('Demo URL must be valid'),
];

exports.validateProjectId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid project ID'),
];

exports.validateProposalCreation = [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Title must be between 5 and 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 20, max: 5000 })
    .withMessage('Description must be between 20 and 5000 characters'),
  body('proposalType')
    .isIn(['funding', 'governance', 'technical', 'other'])
    .withMessage('Invalid proposal type'),
  body('duration')
    .isInt({ min: 1, max: 30 })
    .withMessage('Duration must be between 1 and 30 days'),
];

exports.validateProposalId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid proposal ID'),
];

exports.validateVote = [
  body('vote')
    .isIn(['yes', 'no'])
    .withMessage('Vote must be either "yes" or "no"'),
];

exports.validateCertificateIssuance = [
  body('recipientName')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Recipient name must be between 2 and 100 characters'),
  body('recipientEmail')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid recipient email'),
  body('skillName')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Skill name must be between 2 and 100 characters'),
  body('issuerName')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Issuer name must be between 2 and 100 characters'),
  body('issueDate')
    .isISO8601()
    .withMessage('Issue date must be a valid ISO date'),
];

exports.validateCertificateHash = [
  param('hash')
    .isLength({ min: 6, max: 128 })
    .matches(/^[a-zA-Z0-9-]+$/)
    .withMessage('Invalid certificate hash'),
];

exports.validateFundingCampaign = [
  body('title')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 5, max: 100 })
    .withMessage('Title must be between 5 and 100 characters'),
  body('description')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ min: 20, max: 2000 })
    .withMessage('Description must be between 20 and 2000 characters'),
  body('goalAmount')
    .isFloat({ min: 0.01, max: 100 })
    .withMessage('Goal amount must be between 0.01 and 100 ETH'),
  body('deadline')
    .optional({ checkFalsy: true })
    .isISO8601()
    .withMessage('Deadline must be a valid ISO date')
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error('Deadline must be in the future');
      }
      return true;
    }),
  body('projectId')
    .optional({ checkFalsy: true })
    .isMongoId()
    .withMessage('Project ID must be valid'),
  body('ownerWallet')
    .optional({ checkFalsy: true })
    .isEthereumAddress()
    .withMessage('Owner wallet must be valid'),
];

exports.validateFundingId = [
  param('id')
    .isMongoId()
    .withMessage('Invalid funding campaign ID'),
];

exports.validateFundingAmount = [
  body('amount')
    .isFloat({ min: 0.01, max: 10 })
    .withMessage('Amount must be between 0.01 and 10 ETH'),
  body('wallet')
    .optional()
    .isEthereumAddress()
    .withMessage('Wallet must be a valid Ethereum address'),
  body('txHash')
    .optional()
    .matches(/^0x[a-fA-F0-9]{64}$/)
    .withMessage('Transaction hash must be valid'),
  body('chainCampaignId')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Chain campaign ID must be valid'),
];

exports.validateProjectMetadata = [
  body('title')
    .trim()
    .isLength({ min: 3, max: 100 })
    .withMessage('Title must be between 3 and 100 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be between 10 and 2000 characters'),
  body('category')
    .isIn(['web-development', 'mobile-app', 'ai-ml', 'blockchain', 'data-science', 'design', 'other'])
    .withMessage('Invalid category'),
];
