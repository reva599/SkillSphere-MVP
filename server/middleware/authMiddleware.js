const User = require("../repositories/userRepository");
const jwt = require("jsonwebtoken");
const { getEffectiveRole, getRoleForWallet, normalizeWallet } = require("../config/admin");
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

// Middleware to authenticate the normal email/password JWT session.
const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      const decoded = jwt.verify(authHeader.split(" ")[1], JWT_SECRET);
      const dbUser = await User.findById(decoded.id);
      if (!dbUser) {
        return res.status(401).json({
          success: false,
          message: "User not found",
        });
      }

      if (dbUser.isBlocked) {
        return res.status(403).json({
          success: false,
          message: "Your account has been blocked by an administrator",
        });
      }

      req.user = {
        id: dbUser._id,
        role: getEffectiveRole(dbUser),
        walletAddress: normalizeWallet(dbUser.walletAddress || decoded.walletAddress),
        wallet: normalizeWallet(dbUser.walletAddress || decoded.walletAddress),
        email: dbUser.email,
        name: dbUser.name,
        isBlocked: dbUser.isBlocked,
      };
      return next();
    } catch {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
    }
  }

  return res.status(401).json({
    success: false,
    message: "Login required",
  });
};

const resolveAuthenticatedUser = async (req) => {
  const dbUser = await User.findById(req.user.id);
  if (!dbUser) return null;

  const tokenWallet = normalizeWallet(req.user.walletAddress || req.user.wallet);
  const dbWallet = normalizeWallet(dbUser.walletAddress);
  const walletRole = getRoleForWallet(dbWallet || tokenWallet);
  const effectiveRole = getEffectiveRole(dbUser) === "ADMIN" || walletRole === "ADMIN" ? "ADMIN" : getEffectiveRole(dbUser);

  req.user.role = effectiveRole;
  req.user.walletAddress = dbWallet || tokenWallet;
  req.user.wallet = req.user.walletAddress;
  req.user.isBlocked = dbUser.isBlocked;

  return dbUser;
};

function isAdmin(req, res, next) {
  console.log("[AUTHZ] Admin check role:", req.user?.role, "wallet:", req.user?.walletAddress || req.user?.wallet);

  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({
      success: false,
      message: "Access Denied: Admin Only",
    });
  }

  return next();
}

const attachUser = async (req, res, next) => {
  try {
    const dbUser = await resolveAuthenticatedUser(req);
    if (!dbUser) {
      return res.status(401).json({
        success: false,
        message: "User not found",
      });
    }

    if (req.user.isBlocked) {
      return res.status(403).json({
        success: false,
        message: "Your account has been blocked by an administrator",
      });
    }

    req.user.email = dbUser.email;
    return next();
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Authentication check failed",
    });
  }
};

// Middleware to authorize based on roles
const authorize = (...roles) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const allowedRoles = roles.map((role) => String(role).toUpperCase());

    try {
      const dbUser = await resolveAuthenticatedUser(req);
      if (!dbUser) {
        return res.status(401).json({
          success: false,
          message: "User not found",
        });
      }

      if (req.user.isBlocked) {
        return res.status(403).json({
          success: false,
          message: "Your account has been blocked by an administrator",
        });
      }

    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Authorization check failed",
      });
    }

    console.log("[AUTHZ] Resolved role:", req.user.role, "allowed:", allowedRoles.join(","), "user:", req.user.id);

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access Denied: Admin Only"
      });
    }

    next();
  };
};

// Combined middleware for common use cases
const requireAuth = [authenticate, attachUser];
const requireAdmin = [authenticate, authorize("ADMIN"), isAdmin];
const requireDAO = [authenticate, authorize("ADMIN", "DAO_MEMBER", "REVIEWER", "MENTOR", "USER")];

module.exports = {
  authenticate,
  authorize,
  isAdmin,
  requireAuth,
  requireAdmin,
  requireDAO,
};
