const { pool } = require("../config/db");

const userView = (row) => ({
  _id: row.id, name: row.name, email: row.email, walletAddress: row.wallet_address,
  role: row.role, reputation: row.reputation || {}, verifiedContributor: row.verified_contributor,
});

const calculateUserReputation = async (userId) => {
  const [projectsResult, proposalsResult, certificatesResult, fundingResult] = await Promise.all([
    pool.query(`SELECT status,nft_token_id,views,jsonb_array_length(COALESCE(likes,'[]'::jsonb)) AS like_count
      FROM projects WHERE owner_id=$1`, [String(userId)]),
    pool.query(`SELECT votes,jsonb_array_length(COALESCE(vote_records,'[]'::jsonb)) AS vote_count
      FROM proposals WHERE created_by=$1`, [String(userId)]),
    pool.query(`SELECT count(*)::int AS count FROM certificates WHERE user_id=$1 AND status='approved'`, [String(userId)]),
    pool.query(`SELECT COALESCE(sum(amount),0)::numeric AS total,count(*)::int AS count
      FROM funding_investors WHERE user_id=$1`, [String(userId)]),
  ]);
  const projects = projectsResult.rows;
  const proposals = proposalsResult.rows;
  const certificates = certificatesResult.rows[0].count;
  const fundedTotal = Number(fundingResult.rows[0].total || 0);
  const innovationScore = projects.reduce((score, project) => score
    + (["approved", "verified", "minted", "featured"].includes(project.status) ? 25 : 5)
    + Number(project.views || 0) * 0.2
    + Number(project.like_count || 0) * 3
    + (project.nft_token_id ? 20 : 0), certificates * 18);
  const daoParticipationScore = proposals.reduce((score, proposal) => score
    + 12 + Number(proposal.votes || 0) * 2 + Number(proposal.vote_count || 0), 0);
  const contributionScore = fundedTotal * 20 + Number(fundingResult.rows[0].count || 0) * 8;
  const totalScore = Math.round(innovationScore + daoParticipationScore + contributionScore);
  const badges = [];
  if (projects.length) badges.push({ code: "BUILDER", label: "Verified Builder" });
  if (certificates) badges.push({ code: "NFT_CREDENTIAL", label: "NFT Credential Holder" });
  if (daoParticipationScore >= 20) badges.push({ code: "DAO_VOICE", label: "DAO Voice" });
  if (contributionScore >= 20) badges.push({ code: "BACKER", label: "Ecosystem Backer" });
  if (totalScore >= 100) badges.push({ code: "TOP_INNOVATOR", label: "Top Innovator" });
  return {
    innovationScore: Math.round(innovationScore), daoParticipationScore: Math.round(daoParticipationScore),
    contributionScore: Math.round(contributionScore), totalScore, badges,
    verifiedContributor: totalScore >= 75 || certificates > 0,
  };
};

exports.getPlatformAnalytics = async (req, res) => {
  try {
    const [counts, funding, topUsers] = await Promise.all([
      pool.query(`SELECT
        (SELECT count(*)::int FROM projects) AS projects,
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM certificates) AS certificates,
        (SELECT count(*)::int FROM certificates WHERE token_id IS NOT NULL AND token_id <> '') AS nfts,
        (SELECT count(*)::int FROM proposals) AS proposals,
        (SELECT count(*)::int FROM proposals WHERE executed=false AND status IN ('pending','approved')) AS active_proposals,
        (SELECT count(*)::int FROM funding) AS campaigns,
        (SELECT count(*)::int FROM users WHERE wallet_address IS NOT NULL AND wallet_address <> '') AS wallet_users`),
      pool.query("SELECT COALESCE(sum(raised_amount),0)::numeric AS total,COALESCE(sum(contributions_count),0)::int AS contributions FROM funding"),
      pool.query(`SELECT id,name,email,wallet_address,role,reputation,verified_contributor FROM users
        ORDER BY COALESCE((reputation->>'totalScore')::numeric,0) DESC,created_at ASC LIMIT 8`),
    ]);
    const stats = counts.rows[0];
    const funds = funding.rows[0];
    res.json({ success: true, analytics: {
      totalProjects: stats.projects, totalUsers: stats.users, totalCertificates: stats.certificates,
      nftCertificates: stats.nfts, totalProposals: stats.proposals, activeProposals: stats.active_proposals,
      totalCampaigns: stats.campaigns, totalFundsRaised: Number(funds.total), totalContributions: funds.contributions,
      walletUsers: stats.wallet_users,
      walletAdoptionRate: stats.users ? Math.round(stats.wallet_users / stats.users * 100) : 0,
      topInnovators: topUsers.rows.map(userView),
    } });
  } catch (error) {
    console.error("Platform analytics error:", error);
    res.status(500).json({ success: false, message: "Failed to load platform analytics" });
  }
};

exports.getMyReputation = async (req, res) => {
  try {
    const reputation = await calculateUserReputation(req.user.id);
    const result = await pool.query(`UPDATE users SET reputation=$1::jsonb,verified_contributor=$2,updated_at=now()
      WHERE id=$3 RETURNING id,name,email,wallet_address,role,reputation,verified_contributor`,
      [JSON.stringify(reputation), reputation.verifiedContributor, String(req.user.id)]);
    if (!result.rowCount) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, reputation, user: userView(result.rows[0]) });
  } catch (error) {
    console.error("Reputation query error:", error);
    return res.status(500).json({ success: false, message: "Failed to calculate reputation" });
  }
};

exports.getLeaderboard = async (req, res) => {
  try {
    const result = await pool.query(`SELECT id,name,wallet_address,role,reputation,verified_contributor FROM users
      WHERE COALESCE((reputation->>'totalScore')::numeric,0)>0
      ORDER BY (reputation->>'totalScore')::numeric DESC,created_at ASC LIMIT 25`);
    return res.json({ success: true, users: result.rows.map(userView) });
  } catch (error) {
    console.error("Leaderboard query error:", error);
    return res.status(500).json({ success: false, message: "Failed to load leaderboard" });
  }
};
