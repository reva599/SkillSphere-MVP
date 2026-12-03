const { authenticate } = require("./authMiddleware");

const verifyAdminRole = (req, res, next) => {
  if (String(req.user?.role || "").toUpperCase() !== "ADMIN") {
    return res.status(403).json({
      success: false,
      message: "403 Unauthorized: Admin access required",
    });
  }

  return next();
};

const verifyAdminToken = authenticate;
const adminAuth = [verifyAdminToken, verifyAdminRole];

module.exports = {
  verifyAdminToken,
  verifyAdminRole,
  adminAuth,
};
