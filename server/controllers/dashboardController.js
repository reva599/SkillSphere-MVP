const { pool } = require("../config/db");

exports.getDashboardStats = async (req, res) => {
  try {
    const result = await pool.query(`SELECT count(*)::int AS total_projects,
      COALESCE(sum(views),0)::int AS total_views
      FROM projects WHERE owner_id=$1`, [String(req.user.id)]);
    res.json({
      totalProjects: result.rows[0].total_projects,
      totalViews: result.rows[0].total_views,
      totalLikes: 0,
      averageRating: 0,
      daoMemberships: 0,
    });
  } catch (error) {
    console.error("Dashboard stats query error:", error);
    res.status(500).json({ message: "Server error" });
  }
};
