const { getDatabaseStatus } = require("../config/db");

const requireDatabase = (req, res, next) => {
  const databaseStatus = getDatabaseStatus();
  if (databaseStatus.connected) return next();

  return res.status(503).json({
    success: false,
    message: "Database unavailable. Start PostgreSQL or set DATABASE_URL in server/.env.",
    database: databaseStatus,
  });
};

module.exports = {
  requireDatabase,
};
