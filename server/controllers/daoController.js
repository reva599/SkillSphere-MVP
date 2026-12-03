const { validationResult } = require('express-validator');
const { getIO } = require('../config/socket');
const { pool } = require('../config/db');

const emitDaoUpdate = (type, payload = {}) => {
  const event = { type, ...payload, emittedAt: new Date().toISOString() };
  getIO()?.emit('dao:update', event);
  if (payload.proposal) getIO()?.emit('daoUpdated', payload.proposal);
};

const mapProposal = (row) => row && ({
  _id: row.id,
  proposalId: row.proposal_id,
  title: row.title,
  description: row.description,
  proposalType: row.proposal_type,
  duration: row.duration,
  deadline: row.deadline,
  quorum: row.quorum,
  chainProposalId: row.chain_proposal_id,
  chainTxHash: row.chain_tx_hash,
  approvalWorkflow: row.approval_workflow || {},
  votes: row.votes,
  votesFor: row.votes_for,
  votesAgainst: row.votes_against,
  voteRecords: row.vote_records || [],
  createdBy: row.creator_id ? { _id: row.creator_id, name: row.creator_name, email: row.creator_email } : null,
  creatorWallet: row.creator_wallet,
  executed: row.executed,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const proposalSelect = `SELECT p.*, u.id AS creator_id, u.name AS creator_name, u.email AS creator_email
  FROM proposals p LEFT JOIN users u ON u.id = p.created_by`;

exports.createProposal = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { title, description, proposalType, duration } = req.body;
    const votingDays = Number(duration || 7);
    const result = await pool.query(
      `INSERT INTO proposals (title, description, proposal_type, duration, deadline, created_by, creator_wallet)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [title, description, proposalType || 'governance', votingDays,
        new Date(Date.now() + votingDays * 86400000), req.user.id, req.user.walletAddress || null]
    );
    const proposal = mapProposal(result.rows[0]);
    emitDaoUpdate('NEW_PROPOSAL', { id: proposal._id, proposal, creator: req.user.id });
    return res.status(201).json({ success: true, proposal });
  } catch (error) {
    console.error('Create proposal error:', error);
    return res.status(error.code === '23503' ? 401 : 500).json({ success: false, message: 'Failed to create proposal' });
  }
};

exports.getAllProposals = async (req, res) => {
  try {
    const result = await pool.query(`${proposalSelect} ORDER BY p.created_at DESC`);
    const proposals = result.rows.map(mapProposal);
    return res.json({ success: true, count: proposals.length, proposals });
  } catch (error) {
    console.error('Get proposals error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch proposals' });
  }
};

exports.voteOnProposal = async (req, res) => {
  const client = await pool.connect();
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const vote = String(req.body.vote || '').toLowerCase();
    if (!['yes', 'no'].includes(vote)) return res.status(400).json({ success: false, message: 'Vote must be yes or no' });
    const voterWallet = String(req.user.walletAddress || '').toLowerCase();
    if (!voterWallet) return res.status(400).json({ success: false, message: 'Connect and sign in with MetaMask before voting' });

    await client.query('BEGIN');
    const found = await client.query('SELECT * FROM proposals WHERE id = $1 FOR UPDATE', [String(req.params.id)]);
    const row = found.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Proposal not found' });
    }
    if (row.deadline && new Date(row.deadline) <= new Date()) {
      if (row.status !== 'approved') await client.query("UPDATE proposals SET status='expired', updated_at=now() WHERE id=$1", [row.id]);
      await client.query('COMMIT');
      return res.status(400).json({ success: false, message: 'Voting deadline has passed' });
    }
    if (row.executed || ['rejected', 'executed', 'expired'].includes(row.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Proposal is no longer active' });
    }

    const existing = await client.query(
      'SELECT 1 FROM proposal_votes WHERE proposal_id=$1 AND (voter_id=$2 OR lower(wallet)=$3) LIMIT 1',
      [row.id, String(req.user.id), voterWallet]
    );
    if (existing.rowCount) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'You have already voted on this proposal' });
    }

    await client.query(
      'INSERT INTO proposal_votes(proposal_id,voter_id,wallet,vote) VALUES($1,$2,$3,$4)',
      [row.id, String(req.user.id), req.user.walletAddress, vote]
    );
    const votesFor = Number(row.votes_for) + (vote === 'yes' ? 1 : 0);
    const votesAgainst = Number(row.votes_against) + (vote === 'no' ? 1 : 0);
    const votes = votesFor + votesAgainst;
    const status = votes >= Number(row.quorum) && votesFor > votesAgainst ? 'approved' : row.status;
    const updated = await client.query(
      `UPDATE proposals SET votes=$1,votes_for=$2,votes_against=$3,status=$4,
       vote_records=vote_records || $5::jsonb,updated_at=now() WHERE id=$6 RETURNING *`,
      [votes, votesFor, votesAgainst, status,
        JSON.stringify([{ voter: req.user.id, wallet: req.user.walletAddress, vote, timestamp: new Date().toISOString() }]), row.id]
    );
    await client.query('COMMIT');

    const full = await pool.query(`${proposalSelect} WHERE p.id=$1`, [row.id]);
    const proposal = mapProposal(full.rows[0] || updated.rows[0]);
    emitDaoUpdate('NEW_VOTE', { proposalId: proposal._id, proposal, voter: req.user.id, voteType: vote, votesFor, votesAgainst, votes });
    return res.json({ success: true, proposal });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Vote on proposal error:', error);
    const duplicate = error.code === '23505';
    return res.status(duplicate ? 400 : 500).json({
      success: false,
      message: duplicate ? 'You have already voted on this proposal' : 'Failed to vote on proposal',
    });
  } finally {
    client.release();
  }
};
