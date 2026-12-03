const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const { validateFundingAmount } = require('../utils/validation');
const { contribute } = require('../controllers/fundingController');

router.post('/', requireAuth, validateFundingAmount, contribute);

module.exports = router;
