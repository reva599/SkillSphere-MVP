const express = require('express');
const router = express.Router();
const { requireAuth, requireDAO } = require('../middleware/authMiddleware');
const {
  validateProposalCreation,
  validateProposalId,
  validateVote,
} = require('../utils/validation');
const {
  createProposal,
  getAllProposals,
  voteOnProposal,
} = require('../controllers/daoController');

router.get('/', getAllProposals);

router.post('/', requireDAO, validateProposalCreation, createProposal);

router.post('/:id/vote', requireAuth, validateProposalId, validateVote, voteOnProposal);

module.exports = router;
