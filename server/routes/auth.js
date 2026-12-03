const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const {
  validateRegistration,
  validateProfileUpdate,
} = require('../utils/validation');
const {
  register,
  login,
  getProfile,
  updateProfile,
  verifyWallet,
} = require('../controllers/authController');

router.post('/register', validateRegistration, register);
router.post('/login', login);
router.get('/me', requireAuth, getProfile);
router.put('/me', requireAuth, validateProfileUpdate, updateProfile);
router.post('/wallet/verify', requireAuth, verifyWallet);

module.exports = router;
