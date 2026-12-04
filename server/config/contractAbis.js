const DAO_ABI = [
  "event ProposalCreated(uint256 indexed proposalId, address indexed proposer, string description)",
  "event VoteCast(uint256 indexed proposalId, address indexed voter, uint256 voteType, uint256 weight)",
  "event ProposalExecuted(uint256 indexed proposalId)",
];

const SKILL_TOKEN_ABI = [
  "function balanceOf(address account) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
];

const CERTIFICATE_ABI = [
  "event CertificateStored(bytes32 indexed hash, address indexed issuer, uint256 timestamp)",
  "event CertificateRevoked(bytes32 indexed hash, address indexed revoker)",
  "function storeCertificate(bytes32 hash)",
  "function verifyCertificate(bytes32 hash) view returns (bool)",
  "function getCertificateInfo(bytes32 hash) view returns (bool exists, address issuer, uint256 timestamp)",
  "function revokeCertificate(bytes32 hash)",
  "function pause()",
  "function unpause()",
];

module.exports = {
  DAO_ABI,
  SKILL_TOKEN_ABI,
  CERTIFICATE_ABI,
};
