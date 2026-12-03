CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  name text,
  email text NOT NULL UNIQUE,
  password text,
  wallet_address text UNIQUE,
  wallet_identities jsonb NOT NULL DEFAULT '[]'::jsonb,
  role text NOT NULL DEFAULT 'USER',
  is_blocked boolean NOT NULL DEFAULT false,
  verified_contributor boolean NOT NULL DEFAULT false,
  reputation jsonb NOT NULL DEFAULT '{"innovationScore":0,"daoParticipationScore":0,"contributionScore":0,"totalScore":0,"badges":[]}'::jsonb,
  headline text, phone text, location text, organization text, website text,
  github text, linkedin text, bio text,
  skills jsonb NOT NULL DEFAULT '[]'::jsonb,
  interests jsonb NOT NULL DEFAULT '[]'::jsonb,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_role_created_idx ON users(role, created_at DESC);
CREATE INDEX IF NOT EXISTS users_reputation_idx ON users(((reputation->>'totalScore')::numeric) DESC);

CREATE TABLE IF NOT EXISTS user_wallet_identities (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  address text NOT NULL,
  chain_id text,
  provider text NOT NULL DEFAULT 'MetaMask',
  verified boolean NOT NULL DEFAULT false,
  signature_hash text,
  verified_at timestamptz,
  last_used_at timestamptz,
  UNIQUE(user_id, address)
);
CREATE INDEX IF NOT EXISTS wallet_identity_address_idx ON user_wallet_identities(address);

CREATE TABLE IF NOT EXISTS user_badges (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code text NOT NULL,
  label text NOT NULL,
  token_id text,
  tx_hash text,
  issued_at timestamptz,
  UNIQUE(user_id, code)
);

CREATE TABLE IF NOT EXISTS projects (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  title text NOT NULL, description text NOT NULL, category text,
  tech_stack jsonb NOT NULL DEFAULT '[]'::jsonb,
  github_link text, live_link text, ownership_wallet text,
  project_hash text, tx_hash text,
  status text NOT NULL DEFAULT 'pending', featured boolean NOT NULL DEFAULT false,
  is_frozen boolean NOT NULL DEFAULT false,
  uploaded_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  ipfs_hash text, ipfs_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  nft_hash text, nft_token_id text,
  workflow jsonb NOT NULL DEFAULT '{"stage":"uploaded"}'::jsonb,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  views integer NOT NULL DEFAULT 0,
  likes jsonb NOT NULL DEFAULT '[]'::jsonb,
  votes jsonb NOT NULL DEFAULT '{"yes":0,"no":0,"total":0}'::jsonb,
  vote_records jsonb NOT NULL DEFAULT '[]'::jsonb,
  funds numeric(24,8) NOT NULL DEFAULT 0,
  fund_records jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS projects_owner_created_idx ON projects(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS projects_status_idx ON projects(status);
CREATE INDEX IF NOT EXISTS projects_wallet_idx ON projects(ownership_wallet);
CREATE INDEX IF NOT EXISTS projects_hash_idx ON projects(project_hash);

CREATE TABLE IF NOT EXISTS project_likes (
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_id, user_id)
);
CREATE TABLE IF NOT EXISTS project_votes (
  id bigserial PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wallet text,
  vote text NOT NULL CHECK(vote IN ('yes','no')),
  UNIQUE(project_id, user_id)
);
CREATE TABLE IF NOT EXISTS project_fund_records (
  id bigserial PRIMARY KEY,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  wallet text,
  amount numeric(24,8) NOT NULL CHECK(amount >= 0),
  tx_hash text,
  funded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS proposals (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  proposal_id text, title text NOT NULL, description text NOT NULL,
  proposal_type text NOT NULL DEFAULT 'governance', duration integer NOT NULL DEFAULT 7,
  deadline timestamptz, quorum integer NOT NULL DEFAULT 1,
  chain_proposal_id text, chain_tx_hash text,
  approval_workflow jsonb NOT NULL DEFAULT '{}'::jsonb,
  votes integer NOT NULL DEFAULT 0, votes_for integer NOT NULL DEFAULT 0, votes_against integer NOT NULL DEFAULT 0,
  vote_records jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  creator_wallet text, executed boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS proposals_creator_idx ON proposals(created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS proposals_status_deadline_idx ON proposals(status, deadline);

CREATE TABLE IF NOT EXISTS proposal_votes (
  id bigserial PRIMARY KEY,
  proposal_id text NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  voter_id text REFERENCES users(id) ON DELETE SET NULL,
  wallet text,
  vote text NOT NULL CHECK(vote IN ('yes','no')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(proposal_id, voter_id)
);

CREATE TABLE IF NOT EXISTS funding (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  title text, description text,
  project_id text REFERENCES projects(id) ON DELETE SET NULL,
  project_ref text,
  chain_campaign_id bigint, chain_ready boolean NOT NULL DEFAULT false, chain_tx_hash text,
  owner_wallet text,
  created_by text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_amount numeric(24,8) NOT NULL CHECK (goal_amount >= 0),
  raised_amount numeric(24,8) NOT NULL DEFAULT 0 CHECK (raised_amount >= 0),
  contributors jsonb NOT NULL DEFAULT '[]'::jsonb,
  contributions_count integer NOT NULL DEFAULT 0 CHECK (contributions_count >= 0),
  deadline timestamptz,
  escrow jsonb NOT NULL DEFAULT '{}'::jsonb,
  analytics jsonb NOT NULL DEFAULT '{}'::jsonb,
  investors jsonb NOT NULL DEFAULT '[]'::jsonb,
  milestone_approved boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active', stopped_reason text, completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS funding_creator_idx ON funding(created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS funding_project_idx ON funding(project_id);
CREATE INDEX IF NOT EXISTS funding_status_idx ON funding(status);
CREATE INDEX IF NOT EXISTS funding_chain_campaign_idx ON funding(chain_campaign_id);

CREATE TABLE IF NOT EXISTS funding_investors (
  id bigserial PRIMARY KEY,
  funding_id text NOT NULL REFERENCES funding(id) ON DELETE CASCADE,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  wallet text,
  amount numeric(24,8) NOT NULL CHECK(amount >= 0),
  tx_hash text,
  funded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS certificates (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  project_id text REFERENCES projects(id) ON DELETE SET NULL,
  certificate_id text UNIQUE,
  user_name text, project_title text, description text, wallet_address text,
  issue_date timestamptz, issued_at timestamptz,
  ipfs_hash text, ipfs_url text, token_uri text,
  metadata jsonb NOT NULL DEFAULT '{"ipfsReady":true}'::jsonb,
  token_id text, tx_hash text, blockchain_tx text, block_number bigint,
  verification_hash text, blockchain_network text, verification_url text,
  recipient_name text, recipient_email text, skill_name text, issuer_name text,
  issued_by text REFERENCES users(id) ON DELETE SET NULL,
  approved_by text REFERENCES users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  rejected_by text REFERENCES users(id) ON DELETE SET NULL,
  rejected_at timestamptz, rejection_reason text, requested_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  hash text, trigger text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS certificates_user_created_idx ON certificates(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS certificates_project_idx ON certificates(project_id);
CREATE INDEX IF NOT EXISTS certificates_wallet_idx ON certificates(wallet_address);
CREATE INDEX IF NOT EXISTS certificates_status_created_idx ON certificates(status, created_at DESC);
CREATE INDEX IF NOT EXISTS certificates_verification_idx ON certificates(verification_hash, ipfs_hash, hash);
CREATE UNIQUE INDEX IF NOT EXISTS certificates_one_live_request_idx ON certificates(user_id, project_id)
  WHERE status IN ('pending','approved');

CREATE TABLE IF NOT EXISTS admin_logs (
  id text PRIMARY KEY DEFAULT encode(gen_random_bytes(12), 'hex'),
  admin_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action text NOT NULL, target_type text, target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_logs_created_idx ON admin_logs(created_at DESC);
