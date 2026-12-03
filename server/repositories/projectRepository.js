const { pool } = require("../config/db");

const selectProject = `SELECT p.*, u.name AS owner_name, u.email AS owner_email
  FROM projects p LEFT JOIN users u ON u.id = p.owner_id`;

const fromRow = (row) => row && ({
  _id: row.id,
  title: row.title,
  description: row.description,
  category: row.category,
  techStack: row.tech_stack || [],
  githubLink: row.github_link,
  liveLink: row.live_link,
  ownershipWallet: row.ownership_wallet,
  projectHash: row.project_hash,
  txHash: row.tx_hash,
  status: row.status,
  featured: row.featured,
  isFrozen: row.is_frozen,
  uploadedFiles: row.uploaded_files || [],
  ipfsHash: row.ipfs_hash,
  ipfsMetadata: row.ipfs_metadata || {},
  nftHash: row.nft_hash,
  nftTokenId: row.nft_token_id,
  workflow: row.workflow || {},
  owner: row.owner_id ? { _id: row.owner_id, name: row.owner_name, email: row.owner_email } : null,
  views: row.views,
  likes: row.likes || [],
  votes: row.votes || { yes: 0, no: 0, total: 0 },
  voteRecords: row.vote_records || [],
  funds: Number(row.funds || 0),
  fundRecords: row.fund_records || [],
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const create = async (data) => {
  const result = await pool.query(
    `INSERT INTO projects
      (title,description,category,tech_stack,github_link,ownership_wallet,project_hash,tx_hash,nft_hash,status,owner_id,workflow,ipfs_metadata,uploaded_files)
     VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14::jsonb)
     RETURNING id`,
    [data.title, data.description, data.category, JSON.stringify(data.techStack || []), data.githubLink || null,
      data.ownershipWallet || null, data.projectHash || null, data.txHash || null, data.nftHash || null,
      data.status || "pending", String(data.owner), JSON.stringify(data.workflow || {}),
      JSON.stringify(data.ipfsMetadata || {}), JSON.stringify(data.uploadedFiles || [])]
  );
  return findById(result.rows[0].id);
};

const findById = async (id) => {
  const result = await pool.query(`${selectProject} WHERE p.id=$1`, [String(id)]);
  return fromRow(result.rows[0]);
};

const findAll = async () => {
  const result = await pool.query(`${selectProject} ORDER BY p.created_at DESC`);
  return result.rows.map(fromRow);
};

const findByOwner = async (ownerId, { limit } = {}) => {
  const params = [String(ownerId)];
  const limitSql = limit ? ` LIMIT $2` : "";
  if (limit) params.push(Number(limit));
  const result = await pool.query(`${selectProject} WHERE p.owner_id=$1 ORDER BY p.updated_at DESC${limitSql}`, params);
  return result.rows.map(fromRow);
};

const incrementViews = async (id) => {
  await pool.query("UPDATE projects SET views=views+1, updated_at=now() WHERE id=$1", [String(id)]);
  return findById(id);
};

const deleteOwned = async (id, ownerId) => {
  const result = await pool.query("DELETE FROM projects WHERE id=$1 AND owner_id=$2 RETURNING id", [String(id), String(ownerId)]);
  return result.rowCount > 0;
};

const like = async (projectId, userId) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const exists = await client.query("SELECT 1 FROM projects WHERE id=$1 FOR UPDATE", [String(projectId)]);
    if (!exists.rowCount) { await client.query("ROLLBACK"); return null; }
    await client.query("INSERT INTO project_likes(project_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", [String(projectId), String(userId)]);
    await client.query(`UPDATE projects SET likes=(SELECT COALESCE(jsonb_agg(user_id), '[]'::jsonb) FROM project_likes WHERE project_id=$1), updated_at=now() WHERE id=$1`, [String(projectId)]);
    const result = await client.query("SELECT count(*)::int AS count FROM project_likes WHERE project_id=$1", [String(projectId)]);
    await client.query("COMMIT");
    return result.rows[0].count;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
};

const vote = async (projectId, userId, wallet, choice) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const project = await client.query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [String(projectId)]);
    if (!project.rowCount) { await client.query("ROLLBACK"); return { missing: true }; }
    const duplicate = await client.query("SELECT 1 FROM project_votes WHERE project_id=$1 AND (user_id=$2 OR lower(wallet)=lower($3))", [String(projectId), String(userId), wallet || ""]);
    if (duplicate.rowCount) { await client.query("ROLLBACK"); return { duplicate: true }; }
    await client.query("INSERT INTO project_votes(project_id,user_id,wallet,vote) VALUES($1,$2,$3,$4)", [String(projectId), String(userId), wallet || null, choice]);
    const counts = await client.query(`SELECT count(*) FILTER(WHERE vote='yes')::int AS yes,count(*) FILTER(WHERE vote='no')::int AS no FROM project_votes WHERE project_id=$1`, [String(projectId)]);
    const votes = { yes: counts.rows[0].yes, no: counts.rows[0].no, total: counts.rows[0].yes + counts.rows[0].no };
    await client.query("UPDATE projects SET votes=$1::jsonb,vote_records=(SELECT COALESCE(jsonb_agg(jsonb_build_object('user',user_id,'wallet',wallet,'vote',vote)), '[]'::jsonb) FROM project_votes WHERE project_id=$2),updated_at=now() WHERE id=$2", [JSON.stringify(votes), String(projectId)]);
    await client.query("COMMIT");
    return { votes };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
};

const addFunding = async (projectId, userId, wallet, amount, txHash) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT id FROM projects WHERE id=$1 FOR UPDATE", [String(projectId)]);
    if (!result.rowCount) { await client.query("ROLLBACK"); return null; }
    await client.query("INSERT INTO project_fund_records(project_id,user_id,wallet,amount,tx_hash) VALUES($1,$2,$3,$4,$5)", [String(projectId), String(userId), wallet || null, amount, txHash || null]);
    const updated = await client.query(`UPDATE projects SET funds=(SELECT COALESCE(sum(amount),0) FROM project_fund_records WHERE project_id=$1), fund_records=(SELECT COALESCE(jsonb_agg(jsonb_build_object('user',user_id,'wallet',wallet,'amount',amount,'txHash',tx_hash,'fundedAt',funded_at)), '[]'::jsonb) FROM project_fund_records WHERE project_id=$1),updated_at=now() WHERE id=$1 RETURNING funds`, [String(projectId)]);
    await client.query("COMMIT");
    return Number(updated.rows[0].funds);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
};

module.exports = { create, findById, findAll, findByOwner, incrementViews, deleteOwned, like, vote, addFunding, fromRow };
