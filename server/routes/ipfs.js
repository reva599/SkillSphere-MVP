const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const { validateProjectMetadata } = require('../utils/validation');
const { uploadProjectMetadata } = require('../controllers/ipfsController');

router.post('/project-metadata', requireAuth, validateProjectMetadata, uploadProjectMetadata);

module.exports = router;
