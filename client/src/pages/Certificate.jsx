import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  HiBadgeCheck,
  HiCalendar,
  HiDownload,
  HiExternalLink,
  HiEye,
  HiFingerPrint,
  HiGlobeAlt,
  HiQrcode,
  HiShare,
  HiShieldCheck,
  HiSparkles,
} from "react-icons/hi";
import {
  getUserCertificates,
  requestCertificate,
} from "../services/certificateService";
import { getUserProjects } from "../services/projectService";
import { handleApiError } from "../services/api";
import socket from "../services/socket";
import { useAuth } from "../contexts/AuthContext";
import { useWallet } from "../contexts/WalletContext";

const isIssued = (status) => String(status || "").toLowerCase() === "approved";

const statusLabel = (status) => {
  const value = String(status || "pending").toLowerCase();
  if (value === "pending") return "Pending Approval";
  if (value === "approved") return "Approved";
  if (value === "rejected") return "Rejected";
  return value;
};

const truncateMiddle = (value, start = 12, end = 8) => {
  const text = String(value || "");
  if (!text) return "Not recorded";
  if (text.length <= start + end + 4) return text;
  return `${text.slice(0, start)}...${text.slice(-end)}`;
};

const formatDate = (value) => {
  if (!value) return "Pending Approval";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Pending Approval";
  return date.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
};

const getCertificateView = (item, user) => {
  const certificateId = item.certificateId || "Generated after approval";
  const projectTitle = item.projectTitle || item.skillName || item.project?.title || item.projectId?.title || "SkillSphere Project";
  const recipient = item.userName || item.recipientName || item.user?.name || user?.name || "SkillSphere Learner";
  const issueDate = item.issuedAt || item.issueDate || item.approvedAt || item.createdAt;
  const verifyPath = item.verificationUrl || `${window.location.origin}/verify/${encodeURIComponent(item.certificateId || item.hash || "")}`;
  return {
    certificateId,
    projectTitle,
    recipient,
    issueDate,
    verifyPath,
    description: item.description || item.project?.description || item.projectId?.description || "SkillSphere completion credential secured with blockchain verification.",
    wallet: item.walletAddress || item.user?.walletAddress || "Not recorded",
    hash: item.verificationHash || item.hash || item.ipfsHash || "Pending hash",
    txHash: item.txHash || item.blockchainTx || "Pending on-chain proof",
    tokenId: item.tokenId || `SS-${String(certificateId).replace(/[^a-z0-9]/gi, "").slice(-8) || "TOKEN"}`,
    network: item.blockchainNetwork || "SkillSphere Chain",
    blockNumber: item.blockNumber,
  };
};

const loadPdfExportLibraries = async () => {
  const [html2canvasModule, jsPdfModule] = await Promise.all([
    import(/* @vite-ignore */ "https://esm.sh/html2canvas@1.4.1"),
    import(/* @vite-ignore */ "https://esm.sh/jspdf@2.5.1"),
  ]);

  return {
    html2canvas: html2canvasModule.default || html2canvasModule,
    jsPDF: jsPdfModule.jsPDF || jsPdfModule.default,
  };
};

function CertificateArtwork({ item, user, compact = false, exportMode = false }) {
  const data = getCertificateView(item, user);
  const qrSize = exportMode ? 720 : 256;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${qrSize}x${qrSize}&margin=12&data=${encodeURIComponent(data.verifyPath)}`;

  return (
    <div className={`premium-certificate ${compact ? "compact" : ""} ${exportMode ? "pdf-export-mode" : ""}`}>
      <div className="certificate-watermark">SkillSphere</div>
      <div className="certificate-frame">
        <div className="certificate-logo-mark">
          <span>SS</span>
          <strong>SkillSphere</strong>
        </div>
        <div className="certificate-top-badges">
          <span><HiSparkles /> NFT Verified</span>
          <span><HiShieldCheck /> Blockchain Verified</span>
        </div>
        <div className="certificate-main-copy">
          <p className="certificate-overline">Certificate of Completion</p>
          <h2>Certificate of Completion</h2>
          <p className="certificate-subtitle">This certificate is proudly presented to</p>
          <h3>{data.recipient}</h3>
          <p className="certificate-project-line">for successfully completing</p>
          <h4>{data.projectTitle}</h4>
        </div>
        <div className="certificate-evidence-row">
          <span><HiCalendar /> {formatDate(data.issueDate)}</span>
          <span><HiFingerPrint /> {data.certificateId}</span>
          <span><HiGlobeAlt /> {data.network}</span>
        </div>
        <div className="certificate-proof-grid">
          <div>
            <strong>Wallet Address</strong>
            <span>{truncateMiddle(data.wallet, 18, 12)}</span>
          </div>
          <div>
            <strong>Verification Hash</strong>
            <span>{truncateMiddle(data.hash, 28, 18)}</span>
          </div>
          <div>
            <strong>Token ID</strong>
            <span>{data.tokenId}</span>
          </div>
          <div>
            <strong>Transaction Hash</strong>
            <span>{truncateMiddle(data.txHash, 20, 14)}</span>
          </div>
          <div>
            <strong>Block Number</strong>
            <span>{data.blockNumber || "Awaiting block"}</span>
          </div>
        </div>
        <div className="certificate-bottom-row">
          <div className="certificate-signature">
            <span>SkillSphere Admin</span>
            <strong>Admin Digital Signature</strong>
          </div>
          <div className="certificate-seal-premium">
            <HiBadgeCheck />
            <span>Verified</span>
          </div>
          <div className="certificate-qr-block">
            <img crossOrigin="anonymous" src={qrUrl} alt={`Verification QR for ${data.certificateId}`} />
            <span><HiQrcode /> Scan to verify</span>
          </div>
        </div>
        <p className="certificate-footer-copy">Verified and secured using blockchain technology</p>
      </div>
    </div>
  );
}

export default function Certificate() {
  const { user } = useAuth();
  const { walletAddress } = useWallet();
  const [certificates, setCertificates] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [preview, setPreview] = useState(null);
  const [exportItem, setExportItem] = useState(null);
  const [generatingId, setGeneratingId] = useState("");
  const [justApprovedId, setJustApprovedId] = useState("");
  const [form, setForm] = useState({ projectId: "", walletAddress: "" });
  const exportRef = useRef(null);

  const upsertCertificate = useCallback((certificate) => {
    if (!certificate?._id) return;
    setCertificates((prev) => {
      const exists = prev.some((item) => item._id === certificate._id);
      return exists
        ? prev.map((item) => (item._id === certificate._id ? certificate : item))
        : [certificate, ...prev];
    });
  }, []);

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const [certificateRows, projectRows] = await Promise.all([getUserCertificates(), getUserProjects()]);
      setCertificates(Array.isArray(certificateRows) ? certificateRows : []);
      setProjects(Array.isArray(projectRows) ? projectRows : []);
      setForm((prev) => ({
        ...prev,
        projectId: prev.projectId || projectRows?.[0]?._id || "",
        walletAddress: prev.walletAddress || walletAddress || projectRows?.[0]?.ownershipWallet || user?.walletAddress || "",
      }));
    } catch (error) {
      if (!silent) toast.error(handleApiError(error, "Failed to load certificates"));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.walletAddress, walletAddress]);

  useEffect(() => {
    fetchData();

    const handleCertificateUpdate = (certificate) => {
      const certificateUserId = certificate.user?._id || certificate.user || certificate.userId?._id || certificate.userId;
      const belongsToUser =
        String(certificateUserId || "") === String(user?.id || user?._id || "") ||
        certificate.recipientEmail === user?.email;

      if (!belongsToUser) return;

      upsertCertificate(certificate);
      if (isIssued(certificate.status)) {
        setJustApprovedId(certificate._id);
        setTimeout(() => setJustApprovedId(""), 2600);
        toast.success("Certificate approved and generated");
      }
      if (certificate.status === "rejected") toast.info("Certificate request was rejected");
    };

    socket.on("certificateIssued", handleCertificateUpdate);
    socket.on("certificateUpdated", handleCertificateUpdate);
    socket.on("certificateApproved", handleCertificateUpdate);
    socket.on("certificateRejected", handleCertificateUpdate);

    return () => {
      socket.off("certificateIssued", handleCertificateUpdate);
      socket.off("certificateUpdated", handleCertificateUpdate);
      socket.off("certificateApproved", handleCertificateUpdate);
      socket.off("certificateRejected", handleCertificateUpdate);
    };
  }, [fetchData, upsertCertificate, user]);

  const stats = useMemo(() => {
    const pending = certificates.filter((item) => item.status === "pending").length;
    const approved = certificates.filter((item) => isIssued(item.status)).length;
    const nftBacked = certificates.filter((item) => item.txHash || item.blockchainTx || item.tokenId).length;
    return [
      { label: "Requests", value: certificates.length },
      { label: "Approved", value: approved },
      { label: "Pending", value: pending },
      { label: "NFT Proofs", value: nftBacked },
    ];
  }, [certificates]);

  const selectedProject = projects.find((project) => project._id === form.projectId);

  const submitRequest = async (event) => {
    event.preventDefault();
    if (!form.projectId) {
      toast.error("Select a project before requesting approval.");
      return;
    }

    setRequesting(true);
    try {
      const certificate = await requestCertificate({
        projectId: form.projectId,
        walletAddress: form.walletAddress || walletAddress || selectedProject?.ownershipWallet,
      });
      upsertCertificate(certificate);
      toast.success("Certificate request submitted for admin approval");
    } catch (error) {
      toast.error(handleApiError(error, "Certificate request failed"));
    } finally {
      setRequesting(false);
    }
  };

  const shareCertificate = async (item) => {
    const data = getCertificateView(item, user);
    if (!isIssued(item.status)) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${data.recipient}'s SkillSphere Certificate`,
          text: `Verified SkillSphere certificate for ${data.projectTitle}`,
          url: data.verifyPath,
        });
      } else {
        await navigator.clipboard.writeText(data.verifyPath);
        toast.success("Verification link copied");
      }
    } catch {
      toast.info("Share was cancelled");
    }
  };

  const downloadCertificatePdf = async (item) => {
    if (!isIssued(item.status) || generatingId) return;

    const data = getCertificateView(item, user);
    setGeneratingId(item._id);
    setExportItem(item);

    try {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (document.fonts?.ready) await document.fonts.ready;

      const certificateNode = exportRef.current;
      if (!certificateNode) throw new Error("Certificate preview was not ready for export.");

      const { html2canvas, jsPDF } = await loadPdfExportLibraries();
      const canvas = await html2canvas(certificateNode, {
        backgroundColor: null,
        scale: Math.min(3, window.devicePixelRatio || 2),
        useCORS: true,
        allowTaint: false,
        logging: false,
        imageTimeout: 15000,
        windowWidth: certificateNode.scrollWidth,
        windowHeight: certificateNode.scrollHeight,
      });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
        compress: true,
      });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imageRatio = canvas.width / canvas.height;
      const pageRatio = pageWidth / pageHeight;
      const renderWidth = imageRatio > pageRatio ? pageWidth : pageHeight * imageRatio;
      const renderHeight = imageRatio > pageRatio ? pageWidth / imageRatio : pageHeight;
      const x = (pageWidth - renderWidth) / 2;
      const y = (pageHeight - renderHeight) / 2;

      pdf.addImage(canvas.toDataURL("image/png", 1), "PNG", x, y, renderWidth, renderHeight, undefined, "FAST");
      pdf.save(`SkillSphere-${data.certificateId}.pdf`);
    } catch (error) {
      toast.error(error?.message || "Failed to generate certificate PDF.");
    } finally {
      setGeneratingId("");
      setExportItem(null);
    }
  };

  return (
    <section className="page-shell certificate-page">
      <div className="page-head certificate-hero-head">
        <p className="eyebrow">Premium Credentials</p>
        <h1>Certificates</h1>
        <p>Request approval, preview portfolio-ready certificates, download PDF credentials, and verify blockchain-backed proof.</p>
        {walletAddress && <p className="muted">Connected wallet: {truncateMiddle(walletAddress, 8, 6)}</p>}
      </div>

      <div className="stats-grid">
        {stats.map((item) => (
          <article key={item.label} className="glass-card stat-card certificate-stat-card">
            <h3>{item.value}</h3>
            <p>{item.label}</p>
          </article>
        ))}
      </div>

      <article className="glass-card section-card certificate-request-card premium-request">
        <div className="project-card-head">
          <div>
            <h3>Request Certificate Approval</h3>
            <p className="muted">Choose a completed project. Admin approval generates the official PDF and verification page.</p>
          </div>
          <span className="status-badge funding">Admin Review</span>
        </div>
        <form className="form-grid" onSubmit={submitRequest}>
          <label>
            Project
            <select value={form.projectId} onChange={(event) => setForm((prev) => ({ ...prev, projectId: event.target.value }))} required>
              <option value="">Select project</option>
              {projects.map((project) => (
                <option key={project._id} value={project._id}>{project.title}</option>
              ))}
            </select>
          </label>
          <label>
            Wallet Address
            <input
              value={form.walletAddress}
              onChange={(event) => setForm((prev) => ({ ...prev, walletAddress: event.target.value }))}
              placeholder="0x wallet for certificate"
            />
          </label>
          {selectedProject && (
            <div className="full-width cert-project-preview">
              <strong>{selectedProject.title}</strong>
              <p>{selectedProject.description}</p>
            </div>
          )}
          <div className="form-actions full-width">
            <button type="submit" className="gradient-btn" disabled={requesting || projects.length === 0}>
              {requesting ? "Submitting..." : "Request Approval"}
            </button>
          </div>
        </form>
      </article>

      {loading && <p className="muted">Loading certificates...</p>}

      <div className="premium-certificate-grid">
        {certificates.map((item) => {
          const issued = isIssued(item.status);
          const data = getCertificateView(item, user);
          const issueDate = data.issueDate;

          return (
            <article
              key={item._id}
              className={`glass-card certificate-portfolio-card ${String(item.status || "pending").toLowerCase()} ${justApprovedId === item._id ? "approval-pop" : ""}`}
            >
              <div className="portfolio-card-preview">
                <CertificateArtwork item={item} user={user} compact />
              </div>
              <div className="portfolio-card-body">
                <div className="certificate-ribbon">
                  <HiShieldCheck />
                  <span>{statusLabel(item.status)}</span>
                </div>
                <h3>{data.projectTitle}</h3>
                <p className="certificate-desc">{data.description}</p>
                <div className="certificate-details premium-details">
                  <span><strong>Recipient</strong>{data.recipient}</span>
                  <span><strong>Issued</strong>{issued ? formatDate(issueDate) : "Pending Approval"}</span>
                  <span><strong>Certificate ID</strong>{issued ? data.certificateId : "Generated after approval"}</span>
                  <span><strong>NFT Metadata</strong>{data.tokenId} on {data.network}</span>
                  <span><strong>Transaction Hash</strong>{truncateMiddle(data.txHash, 16, 12)}</span>
                  <span><strong>Verification Hash</strong>{truncateMiddle(data.hash, 18, 12)}</span>
                </div>
                {item.rejectionReason && <p className="muted">Reason: {item.rejectionReason}</p>}
                <div className="form-actions certificate-action-row">
                  <button type="button" className="ghost-btn" disabled={!issued} onClick={() => setPreview(item)}>
                    <HiEye /> View Certificate
                  </button>
                  <button type="button" className="ghost-btn" disabled={!issued} onClick={() => window.open(`/verify/${item.certificateId}`, "_blank")}>
                    <HiExternalLink /> Verify
                  </button>
                  <button type="button" className="ghost-btn" disabled={!issued} onClick={() => shareCertificate(item)}>
                    <HiShare /> Share
                  </button>
                  <button type="button" className="gradient-btn" disabled={!issued || generatingId === item._id} onClick={() => downloadCertificatePdf(item)}>
                    <HiDownload /> {generatingId === item._id ? "Generating Certificate..." : "Download PDF"}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {!loading && certificates.length === 0 && (
        <div className="glass-card project-empty-state">
          <h3>No certificate requests yet</h3>
          <p>Upload a project, request approval here, and approved certificates will appear instantly.</p>
        </div>
      )}

      {preview && (
        <div className="certificate-preview-modal" role="dialog" aria-modal="true">
          <div className="certificate-preview-panel">
            <button type="button" className="certificate-modal-close" onClick={() => setPreview(null)}>Close</button>
            <CertificateArtwork item={preview} user={user} />
            <div className="form-actions certificate-modal-actions">
              <button type="button" className="ghost-btn" onClick={() => shareCertificate(preview)}>
                <HiShare /> Share Certificate
              </button>
              <button type="button" className="gradient-btn" disabled={generatingId === preview._id} onClick={() => downloadCertificatePdf(preview)}>
                <HiDownload /> {generatingId === preview._id ? "Generating Certificate..." : "Download PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="certificate-pdf-export-stage" aria-hidden="true">
        {exportItem && (
          <div id="certificate-preview" ref={exportRef}>
            <CertificateArtwork item={exportItem} user={user} exportMode />
          </div>
        )}
      </div>
    </section>
  );
}
