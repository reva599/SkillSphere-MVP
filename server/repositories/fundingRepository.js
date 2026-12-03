const { pool } = require("../config/db");

const selectCampaign = `SELECT f.*, p.id AS linked_project_id, p.title AS project_title,
  p.description AS project_description, p.category AS project_category, p.tech_stack AS project_tech_stack,
  p.ownership_wallet AS project_wallet, p.owner_id AS project_owner_id,
  u.name AS creator_name, u.email AS creator_email, u.wallet_address AS creator_wallet_address
  FROM funding f LEFT JOIN projects p ON p.id=f.project_id LEFT JOIN users u ON u.id=f.created_by`;

const mapCampaign = (r) => r && ({
  _id: r.id, title: r.title, description: r.description,
  project: r.linked_project_id ? { _id: r.linked_project_id, title: r.project_title, description: r.project_description,
    category: r.project_category, technologies: r.project_tech_stack || [], ownershipWallet: r.project_wallet,
    owner: r.project_owner_id } : r.project_ref || null,
  projectId: r.project_ref || r.project_id,
  chainCampaignId: r.chain_campaign_id, chainReady: r.chain_ready, chainTxHash: r.chain_tx_hash,
  ownerWallet: r.owner_wallet, createdBy: r.created_by ? { _id: r.created_by, name: r.creator_name,
    email: r.creator_email, walletAddress: r.creator_wallet_address } : null,
  goalAmount: Number(r.goal_amount), raisedAmount: Number(r.raised_amount),
  contributors: r.contributors || [], contributionsCount: r.contributions_count,
  deadline: r.deadline, escrow: r.escrow || {}, analytics: r.analytics || {},
  investors: r.investors || [], milestoneApproved: r.milestone_approved,
  status: r.status, stoppedReason: r.stopped_reason, completedAt: r.completed_at,
  createdAt: r.created_at, updatedAt: r.updated_at,
});

const create = async (data) => {
  const result = await pool.query(
    `INSERT INTO funding (title,description,project_id,project_ref,chain_campaign_id,chain_ready,chain_tx_hash,
      owner_wallet,created_by,goal_amount,deadline,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [data.title, data.description, data.projectId || null, data.projectId || null, data.chainCampaignId || null,
      Boolean(data.chainReady), data.chainTxHash || null, data.ownerWallet, String(data.createdBy),
      Number(data.goalAmount), data.deadline || null, data.status || "active"]
  );
  return findById(result.rows[0].id);
};

const findById = async (id) => {
  const result = await pool.query(`${selectCampaign} WHERE f.id=$1`, [String(id)]);
  return mapCampaign(result.rows[0]);
};

const findByChainId = async (id) => {
  const result = await pool.query(`${selectCampaign} WHERE f.chain_campaign_id=$1`, [Number(id)]);
  return mapCampaign(result.rows[0]);
};

const list = async () => {
  const result = await pool.query(`${selectCampaign} ORDER BY f.created_at DESC`);
  return result.rows.map(mapCampaign);
};

const count = async () => {
  const result = await pool.query("SELECT count(*)::int AS count FROM funding");
  return result.rows[0].count;
};

const updateAdmin = async (id, fields) => {
  const columnMap = { status: "status", stoppedReason: "stopped_reason", milestoneApproved: "milestone_approved" };
  const keys = Object.keys(fields).filter((key) => columnMap[key]);
  const params = keys.map((key) => fields[key]);
  const sets = keys.map((key, index) => `${columnMap[key]}=$${index + 1}`);
  if (!sets.length) return findById(id);
  params.push(String(id));
  const result = await pool.query(`UPDATE funding SET ${sets.join(",")},updated_at=now() WHERE id=$${params.length} RETURNING id`, params);
  return result.rowCount ? findById(id) : null;
};

const addContribution = async ({ campaignId, chainCampaignId, amount, wallet, txHash, userId }) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const findSql = campaignId
      ? "SELECT id FROM funding WHERE id=$1 FOR UPDATE"
      : "SELECT id FROM funding WHERE chain_campaign_id=$1 FOR UPDATE";
    const found = await client.query(findSql, [campaignId ? String(campaignId) : Number(chainCampaignId)]);
    if (!found.rowCount) { await client.query("ROLLBACK"); return { missing: true }; }
    const id = found.rows[0].id;
    if (txHash) {
      const dupe = await client.query("SELECT 1 FROM funding_investors WHERE funding_id=$1 AND tx_hash=$2", [id, txHash]);
      if (dupe.rowCount) {
        await client.query("COMMIT");
        return { campaign: await findById(id), duplicate: true };
      }
    }
    const row = await client.query("SELECT * FROM funding WHERE id=$1", [id]);
    const funding = row.rows[0];
    if (funding.status !== "active") { await client.query("ROLLBACK"); return { inactive: true }; }
    const nextRaised = Number((Number(funding.raised_amount) + Number(amount)).toFixed(8));
    const nextCount = Number(funding.contributions_count) + 1;
    const fundedAt = new Date();
    await client.query("INSERT INTO funding_investors(funding_id,user_id,wallet,amount,tx_hash,funded_at) VALUES($1,$2,$3,$4,$5,$6)",
      [id, userId ? String(userId) : null, wallet, amount, txHash || null, fundedAt]);
    const contributors = await client.query("SELECT COALESCE(jsonb_agg(DISTINCT wallet),'[]'::jsonb) AS values FROM funding_investors WHERE funding_id=$1", [id]);
    const investors = await client.query("SELECT COALESCE(jsonb_agg(jsonb_build_object('user',user_id,'wallet',wallet,'amount',amount,'txHash',tx_hash,'fundedAt',funded_at)),'[]'::jsonb) AS values FROM funding_investors WHERE funding_id=$1", [id]);
    const status = nextRaised >= Number(funding.goal_amount) ? "funded" : funding.status;
    const analytics = { ...(funding.analytics || {}), averageContribution: Number((nextRaised / nextCount).toFixed(8)),
      largestContribution: Math.max(Number(funding.analytics?.largestContribution || 0), Number(amount)), lastContributionAt: fundedAt };
    await client.query(`UPDATE funding SET raised_amount=$1,contributions_count=$2,contributors=$3::jsonb,
      investors=$4::jsonb,analytics=$5::jsonb,status=$6,completed_at=CASE WHEN $6='funded' THEN COALESCE(completed_at,now()) ELSE completed_at END,
      updated_at=now() WHERE id=$7`, [nextRaised,nextCount,JSON.stringify(contributors.rows[0].values),
      JSON.stringify(investors.rows[0].values),JSON.stringify(analytics),status,id]);
    await client.query("COMMIT");
    return { campaign: await findById(id), duplicate: false };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
};

module.exports = { create, findById, findByChainId, list, count, addContribution, updateAdmin, mapCampaign };
