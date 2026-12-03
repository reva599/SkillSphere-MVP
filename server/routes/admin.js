const express = require("express");
const router = express.Router();
const { adminAuth } = require("../middleware/adminMiddleware");
const {
  adminRegister,
  adminLogin,
  getAdminStats,
  listProjects,
  updateProjectStatus,
  deleteProjectAdmin,
  listUsers,
  updateUserAdmin,
  deleteUserAdmin,
  listDao,
  updateDaoProposal,
  listFunding,
  updateFunding,
  listCertificates,
  updateCertificate,
  issueCertificateAdmin,
  approveCertificateRequest,
  rejectCertificateRequest,
} = require("../controllers/adminController");

const registerAttempts = new Map();
const ADMIN_REGISTER_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_REGISTER_MAX_ATTEMPTS = 5;

const adminRegisterRateLimit = (req, res, next) => {
  const wallet = String(req.body?.walletAddress || req.body?.wallet || "").toLowerCase();
  const key = `${req.ip}:${wallet}`;
  const now = Date.now();
  const record = registerAttempts.get(key) || { count: 0, resetAt: now + ADMIN_REGISTER_WINDOW_MS };

  if (record.resetAt <= now) {
    record.count = 0;
    record.resetAt = now + ADMIN_REGISTER_WINDOW_MS;
  }

  record.count += 1;
  registerAttempts.set(key, record);

  if (record.count > ADMIN_REGISTER_MAX_ATTEMPTS) {
    return res.status(429).json({
      success: false,
      message: "Too many admin registration attempts. Try again later.",
    });
  }

  return next();
};

router.post("/register", adminRegisterRateLimit, adminRegister);
router.post("/login", adminLogin);

router.use(adminAuth);

router.get("/dashboard", getAdminStats);
router.get("/stats", getAdminStats);

router.get("/projects", listProjects);
router.put("/project/:id/approve", (req, res, next) => {
  req.body.status = "approved";
  return updateProjectStatus(req, res, next);
});
router.put("/project/:id/reject", (req, res, next) => {
  req.body.status = "rejected";
  return updateProjectStatus(req, res, next);
});
router.put("/project/:id/feature", (req, res, next) => {
  req.body.status = "featured";
  return updateProjectStatus(req, res, next);
});
router.delete("/project/:id", deleteProjectAdmin);
router.put("/projects/:id/status", updateProjectStatus);
router.delete("/projects/:id", deleteProjectAdmin);

router.get("/users", listUsers);
router.put("/user/:id/promote", (req, res, next) => {
  req.body.role = "ADMIN";
  return updateUserAdmin(req, res, next);
});
router.put("/user/:id/block", (req, res, next) => {
  req.body.isBlocked = true;
  return updateUserAdmin(req, res, next);
});
router.put("/user/:id/unblock", (req, res, next) => {
  req.body.isBlocked = false;
  return updateUserAdmin(req, res, next);
});
router.put("/users/:id", updateUserAdmin);
router.delete("/users/:id", deleteUserAdmin);

router.get("/dao", listDao);
router.put("/dao/:id/approve", (req, res, next) => {
  req.body.status = "approved";
  return updateDaoProposal(req, res, next);
});
router.put("/dao/:id/reject", (req, res, next) => {
  req.body.status = "rejected";
  return updateDaoProposal(req, res, next);
});
router.put("/dao/:id", updateDaoProposal);

router.get("/funding", listFunding);
router.put("/funding/:id/stop", (req, res, next) => {
  req.body.status = "stopped";
  req.body.stoppedReason = req.body.stoppedReason || "Stopped by admin review";
  return updateFunding(req, res, next);
});
router.put("/funding/:id/freeze", (req, res, next) => {
  req.body.status = "frozen";
  return updateFunding(req, res, next);
});
router.put("/funding/:id/reactivate", (req, res, next) => {
  req.body.status = "active";
  return updateFunding(req, res, next);
});
router.put("/funding/:id", updateFunding);

router.get("/certificates", listCertificates);
router.post("/certificates", issueCertificateAdmin);
router.post("/certificates/approve/:id", approveCertificateRequest);
router.post("/certificates/reject/:id", rejectCertificateRequest);
router.put("/certificates/:id/revoke", (req, res) => {
  res.status(400).json({
    success: false,
    message: "Certificate revocation is disabled in the strict pending/approved/rejected workflow.",
  });
});
router.put("/certificates/:id/activate", (req, res) => {
  res.status(400).json({
    success: false,
    message: "Use POST /api/admin/certificates/approve/:id to approve and generate certificates.",
  });
});
router.put("/certificates/:id", updateCertificate);

module.exports = router;
