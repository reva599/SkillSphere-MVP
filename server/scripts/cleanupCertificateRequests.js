require("dotenv").config();

const { pool } = require("../config/db");

const run = async () => {
  const result = await pool.query(`UPDATE certificates SET
    certificate_id=NULL,hash=NULL,ipfs_hash=NULL,ipfs_url=NULL,token_uri=NULL,token_id=NULL,
    tx_hash=NULL,blockchain_tx=NULL,block_number=NULL,verification_hash=NULL,verification_url=NULL,
    metadata='{"ipfsReady":true}'::jsonb,issued_at=NULL,issue_date=NULL,approved_by=NULL,approved_at=NULL,
    issued_by=NULL,updated_at=now()
    WHERE status IN ('pending','rejected') AND (
      certificate_id LIKE 'REQ-%' OR hash IS NOT NULL OR tx_hash IS NOT NULL OR token_id IS NOT NULL
    )`);
  console.log(`Cleaned pending/rejected certificate proof fields: ${result.rowCount}`);
};

run()
  .catch((error) => {
    console.error("Certificate request cleanup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
