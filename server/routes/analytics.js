const express = require("express");
const router = express.Router();
const { requireAuth } = require("../middleware/authMiddleware");
const {
  getLeaderboard,
  getMyReputation,
  getPlatformAnalytics,
} = require("../controllers/analyticsController");

router.get("/", requireAuth, getPlatformAnalytics);
router.get("/me/reputation", requireAuth, getMyReputation);
router.get("/leaderboard", requireAuth, getLeaderboard);

module.exports = router;
