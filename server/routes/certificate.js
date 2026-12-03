const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const {
  validateCertificateHash,
} = require('../utils/validation');
const {
  requestCertificate,
  getUserCertificates,
  downloadCertificate,
  verifyCertificate,
} = require('../controllers/certificateController');

router.post('/', requireAuth, (req, res) => {
  res.status(403).json({
    success: false,
    message: 'Direct certificate generation is disabled. Submit /api/certificates/request and wait for admin approval.',
  });
});
router.post('/request', requireAuth, requestCertificate);

router.get('/user', requireAuth, getUserCertificates);
router.get('/user/:userId', requireAuth, getUserCertificates);

router.get('/download/:id', downloadCertificate);

router.get('/verify/id/:certificateId', verifyCertificate);

router.get('/verify/:hash', validateCertificateHash, verifyCertificate);

module.exports = router;
