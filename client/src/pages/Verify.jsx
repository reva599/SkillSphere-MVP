import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  HiBadgeCheck,
  HiCalendar,
  HiCheckCircle,
  HiFingerPrint,
  HiGlobeAlt,
  HiSearch,
  HiShieldCheck,
  HiXCircle,
} from "react-icons/hi";
import { verifyCertificate } from "../services/certificateService";

const truncateMiddle = (value, start = 16, end = 12) => {
  const text = String(value || "");
  if (!text) return "Not recorded";
  if (text.length <= start + end + 4) return text;
  return `${text.slice(0, start)}...${text.slice(-end)}`;
};

const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
};

function Verify() {
  const { certificateId } = useParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(Boolean(certificateId));
  const [value, setValue] = useState(certificateId || "");

  const runVerification = async (input = value) => {
    if (!input.trim()) return;
    setLoading(true);
    try {
      const data = await verifyCertificate(input.trim());
      setResult(data);
    } catch {
      setResult({ verified: false, message: "Certificate not found or revoked" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (certificateId) runVerification(certificateId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [certificateId]);

  const certificate = result?.certificate;
  const verified = Boolean(result?.verified && certificate);
  const details = useMemo(() => {
    if (!certificate) return null;
    return {
      owner: certificate.userName || certificate.recipientName || certificate.user?.name || "Unknown",
      project: certificate.projectTitle || certificate.skillName || certificate.project?.title || "Independent Project",
      issued: certificate.issuedAt || certificate.issueDate || certificate.approvedAt || certificate.createdAt,
      wallet: certificate.walletAddress || certificate.user?.walletAddress || "Not recorded",
      id: certificate.certificateId || "Not recorded",
      hash: certificate.verificationHash || certificate.hash || certificate.ipfsHash || "Pending hash",
      txHash: certificate.txHash || certificate.blockchainTx || "Pending on-chain proof",
      tokenId: certificate.tokenId || "Pending token",
      network: certificate.blockchainNetwork || "SkillSphere Chain",
      blockNumber: certificate.blockNumber || "Pending block",
    };
  }, [certificate]);

  return (
    <section className="verify-public-shell">
      <div className="verify-hero">
        <div>
          <p className="eyebrow">SkillSphere Verification</p>
          <h1>Certificate Verification</h1>
          <p>Search by certificate ID or blockchain hash to validate ownership, completion details, and credential integrity.</p>
        </div>
        <div className="verify-hero-seal">
          <HiShieldCheck />
          <span>Blockchain Verified</span>
        </div>
      </div>

      <article className="glass-card verify-search-card">
        <label>
          Certificate ID or Hash
          <div className="verify-search-row">
            <HiSearch />
            <input value={value} onChange={(event) => setValue(event.target.value)} placeholder="SKL-... or SHA-256 hash" />
            <button type="button" className="gradient-btn" onClick={() => runVerification()} disabled={loading}>
              {loading ? "Verifying..." : "Verify"}
            </button>
          </div>
        </label>
      </article>

      {result && (
        <article className={`glass-card verify-result-card ${verified ? "valid" : "invalid"}`}>
          <div className="verify-status-header">
            <div className="verify-status-icon">
              {verified ? <HiCheckCircle /> : <HiXCircle />}
            </div>
            <div>
              <p className="eyebrow">{verified ? "Valid Credential" : "Invalid Credential"}</p>
              <h2>{verified ? "Certificate Verified" : "Certificate Not Verified"}</h2>
              <p>{verified ? "This credential is active and matches SkillSphere records." : result.message || "No active certificate was found for this value."}</p>
            </div>
          </div>

          {details && (
            <>
              <div className="verify-certificate-summary">
                <div className="verify-mini-seal"><HiBadgeCheck /></div>
                <div>
                  <span>Recipient</span>
                  <strong>{details.owner}</strong>
                </div>
                <div>
                  <span>Project</span>
                  <strong>{details.project}</strong>
                </div>
              </div>

              <div className="verify-proof-grid">
                <div><HiCalendar /><span>Completion Date</span><strong>{formatDate(details.issued)}</strong></div>
                <div><HiFingerPrint /><span>Certificate ID</span><strong>{details.id}</strong></div>
                <div><HiGlobeAlt /><span>Network</span><strong>{details.network}</strong></div>
                <div><HiBadgeCheck /><span>Token ID</span><strong>{details.tokenId}</strong></div>
                <div><HiShieldCheck /><span>Block Number</span><strong>{details.blockNumber}</strong></div>
              </div>

              <div className="verify-hash-panel">
                <span>Wallet Address</span>
                <strong>{truncateMiddle(details.wallet, 22, 16)}</strong>
                <span>Verification Hash</span>
                <strong>{truncateMiddle(details.hash, 34, 24)}</strong>
                <span>Blockchain Transaction</span>
                <strong>{truncateMiddle(details.txHash, 28, 18)}</strong>
              </div>
            </>
          )}
        </article>
      )}
    </section>
  );
}

export default Verify;
