const { pool } = require("../config/db");

const selectCertificates = `SELECT c.*,
  p.title AS project_title_join,p.description AS project_description_join,p.category AS project_category,
  p.ownership_wallet AS project_wallet,p.owner_id AS project_owner,
  u.name AS user_name_join,u.email AS user_email,u.wallet_address AS user_wallet,
  i.name AS issuer_name_join,i.email AS issuer_email,
  a.name AS approver_name,a.email AS approver_email,
  r.name AS rejector_name,r.email AS rejector_email
  FROM certificates c
  LEFT JOIN projects p ON p.id=c.project_id
  LEFT JOIN users u ON u.id=c.user_id
  LEFT JOIN users i ON i.id=c.issued_by
  LEFT JOIN users a ON a.id=c.approved_by
  LEFT JOIN users r ON r.id=c.rejected_by`;

const map = (r) => r && ({
  _id:r.id,user:r.user_id?{_id:r.user_id,name:r.user_name_join,email:r.user_email,walletAddress:r.user_wallet}:null,
  userId:r.user_id,project:r.project_id?{_id:r.project_id,title:r.project_title_join,description:r.project_description_join,category:r.project_category,ownershipWallet:r.project_wallet,owner:r.project_owner}:null,
  projectId:r.project_id,certificateId:r.certificate_id,userName:r.user_name,projectTitle:r.project_title,
  description:r.description,walletAddress:r.wallet_address,issueDate:r.issue_date,issuedAt:r.issued_at,
  ipfsHash:r.ipfs_hash,ipfsUrl:r.ipfs_url,tokenURI:r.token_uri,metadata:r.metadata||{ipfsReady:true},
  tokenId:r.token_id,txHash:r.tx_hash,blockchainTx:r.blockchain_tx,blockNumber:r.block_number,
  verificationHash:r.verification_hash,blockchainNetwork:r.blockchain_network,verificationUrl:r.verification_url,
  recipientName:r.recipient_name,recipientEmail:r.recipient_email,skillName:r.skill_name,issuerName:r.issuer_name,
  issuedBy:r.issued_by?{_id:r.issued_by,name:r.issuer_name_join,email:r.issuer_email}:null,
  approvedBy:r.approved_by?{_id:r.approved_by,name:r.approver_name,email:r.approver_email}:null,
  approvedAt:r.approved_at,rejectedBy:r.rejected_by?{_id:r.rejected_by,name:r.rejector_name,email:r.rejector_email}:null,
  rejectedAt:r.rejected_at,rejectionReason:r.rejection_reason,requestedAt:r.requested_at,status:r.status,
  hash:r.hash,trigger:r.trigger,createdAt:r.created_at,updatedAt:r.updated_at,
});

const createRequest = async (data) => {
  const result = await pool.query(`INSERT INTO certificates
    (user_id,project_id,user_name,project_title,description,wallet_address,recipient_name,recipient_email,skill_name,requested_at,status,trigger)
    VALUES($1,$2,$3,$4,$5,$6,$3,$7,$4,$8,'pending','USER_REQUEST') RETURNING id`,
    [String(data.user),String(data.project),data.userName,data.projectTitle,data.description,data.walletAddress,data.recipientEmail,data.requestedAt]);
  return findById(result.rows[0].id);
};
const findById = async (id) => {
  const result = await pool.query(`${selectCertificates} WHERE c.id=$1`,[String(id)]);
  return map(result.rows[0]);
};
const findExistingRequest = async (userId,projectId) => {
  const result = await pool.query(`${selectCertificates} WHERE c.user_id=$1 AND c.project_id=$2 AND c.status IN ('pending','approved') ORDER BY c.created_at DESC LIMIT 1`,[String(userId),String(projectId)]);
  return map(result.rows[0]);
};
const listForUser = async ({ userId,email }) => {
  const result = await pool.query(`${selectCertificates} WHERE c.user_id=$1 OR c.issued_by=$1 OR ($2::text IS NOT NULL AND c.recipient_email=$2) ORDER BY c.created_at DESC`,[String(userId),email||null]);
  return result.rows.map(map);
};
const verify = async (value) => {
  const result = await pool.query(`${selectCertificates} WHERE c.hash=$1 OR c.certificate_id=$1 OR c.ipfs_hash=$1 LIMIT 1`,[String(value)]);
  return map(result.rows[0]);
};

const listAll = async () => {
  const result = await pool.query(`${selectCertificates} ORDER BY c.created_at DESC`);
  return result.rows.map(map);
};

const updateAdmin = async (id, { status, rejectionReason }) => {
  const result = await pool.query(`UPDATE certificates SET status=$1,rejection_reason=$2,updated_at=now()
    WHERE id=$3 RETURNING id`,[status,rejectionReason || null,String(id)]);
  return result.rowCount ? findById(id) : null;
};

const finalizeApproval = async (id, fields) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT status FROM certificates WHERE id=$1 FOR UPDATE',[String(id)]);
    if (!locked.rowCount || locked.rows[0].status !== 'pending') {
      await client.query('ROLLBACK');
      return null;
    }
    const result = await client.query(`UPDATE certificates SET
      certificate_id=$1,user_name=$2,recipient_name=$3,recipient_email=$4,project_title=$5,skill_name=$6,
      description=$7,wallet_address=$8,issue_date=$9,issued_at=$9,issued_by=$10,approved_by=$10,approved_at=$9,
      rejected_by=NULL,rejected_at=NULL,rejection_reason='',status='approved',hash=$11,ipfs_hash=$11,
      verification_hash=$12,ipfs_url=$13,token_uri=$13,metadata=$14::jsonb,token_id=$15,tx_hash=$16,
      blockchain_tx=$16,block_number=$17,blockchain_network=$18,verification_url=$19,trigger='ADMIN_APPROVED',updated_at=now()
      WHERE id=$20 AND status='pending' RETURNING id`,[
      fields.certificateId,fields.userName,fields.userName,fields.recipientEmail,fields.projectTitle,fields.projectTitle,
      fields.description,fields.walletAddress,fields.issuedAt,String(fields.adminId),fields.hash,fields.verificationHash,
      fields.tokenURI,JSON.stringify(fields.metadata),fields.tokenId,fields.txHash,fields.blockNumber,
      fields.blockchainNetwork,fields.verificationUrl,String(id)
    ]);
    if (!result.rowCount) { await client.query('ROLLBACK'); return null; }
    await client.query(`UPDATE projects SET status='minted',nft_token_id=$1,tx_hash=$2,
      workflow=jsonb_set(jsonb_set(workflow,'{certificateId}',to_jsonb($3::text),true),'{stage}','"completed"'::jsonb,true),updated_at=now()
      WHERE id=(SELECT project_id FROM certificates WHERE id=$4)`,[fields.tokenId,fields.txHash,String(id),String(id)]);
    await client.query('COMMIT');
    return findById(id);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
};

const rejectRequest = async (id, adminId, reason) => {
  const result = await pool.query(`UPDATE certificates SET status='rejected',rejected_by=$1,rejected_at=now(),
    rejection_reason=$2,updated_at=now() WHERE id=$3 AND status='pending' RETURNING id`,
    [String(adminId),reason,String(id)]);
  return result.rowCount ? findById(id) : null;
};

module.exports = { createRequest, findById, findExistingRequest, listForUser, verify, listAll, updateAdmin, finalizeApproval, rejectRequest, map };
