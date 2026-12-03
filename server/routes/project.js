const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const {
  validateProjectCreation,
  validateProjectId,
} = require('../utils/validation');
const {
  createProject,
  getAllProjects,
  getUserProjects,
  getSingleProject,
  getProjectActivity,
  deleteProject,
  likeProject,
  voteProject,
  fundProject,
  markCertificateMinted,
} = require('../controllers/projectController');

const handleProjectUpload = (req, res, next) => {
  upload.array('files', 100)(req, res, (error) => {
    if (!error) return next();

    console.error('[PROJECT UPLOAD] Multer error:', {
      message: error.message,
      code: error.code,
      field: error.field,
    });

    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || 'File upload failed',
      code: error.code,
    });
  });
};

/* =============================
   PROJECT ROUTES
============================= */

router.get('/', getAllProjects);

router.get('/user', requireAuth, getUserProjects);

router.get('/activity', requireAuth, getProjectActivity);

router.get('/:id', validateProjectId, getSingleProject);

// File upload route with multer middleware to handle multiple files
router.post('/', requireAuth, handleProjectUpload, validateProjectCreation, createProject);
router.post('/create', requireAuth, handleProjectUpload, validateProjectCreation, createProject);
router.post('/:id/like', requireAuth, likeProject);
router.post('/:id/vote', requireAuth, voteProject);
router.post('/:id/fund', requireAuth, fundProject);
router.post('/:id/certificate', requireAuth, markCertificateMinted);

router.delete('/:id', requireAuth, validateProjectId, deleteProject);

module.exports = router;
