const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const {
  validateFundingCampaign,
  validateFundingId,
  validateFundingAmount,
} = require('../utils/validation');
const {
  createFundingCampaign,
  contribute,
  fundProject,
  getCampaigns,
} = require('../controllers/fundingController');

router.get('/', getCampaigns);

router.post('/', requireAuth, validateFundingCampaign, createFundingCampaign);

router.post('/create', requireAuth, validateFundingCampaign, createFundingCampaign);

router.post('/:id/fund', requireAuth, validateFundingId, validateFundingAmount, fundProject);

router.post('/contribute', requireAuth, validateFundingAmount, contribute);

module.exports = router;
