import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { createProject } from "../services/projectService";
import { normalizeWallet } from "../utils/walletRole";
import { handleApiError } from "../services/api";
import { useWallet } from "../contexts/WalletContext";

const projectSchema = yup.object({
  title: yup.string().min(3).max(100).required("Title is required"),
  description: yup.string().min(10).max(2000).required("Description is required"),
  category: yup.string().required("Category is required"),
  technologies: yup
    .string()
    .required("Technologies are required")
    .test(
      "technology-count",
      "Enter 1 to 10 technologies, separated by commas",
      (value) => {
        const technologies = parseTechnologies(value || "");
        return technologies.length >= 1 && technologies.length <= 10;
      }
    ),
  fileUrl: yup.string().url().required("File URL / Repository is required"),
  ownershipWallet: yup
    .string()
    .required("Owner wallet is required")
    .matches(/^0x[a-fA-F0-9]{40}$/, "Connect a valid MetaMask wallet"),
});

const steps = ["Project Details", "Upload Files", "Blockchain Ownership"];
const MAX_FILE_SIZE = 500 * 1024 * 1024; // 500MB

// Support multiple MIME types for same file format (browser inconsistency)
const ALLOWED_FILE_TYPES = [
  // Images
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  // Documents
  'application/pdf',
  // Video
  'video/mp4', 'video/webm',
  // Archives - Multiple MIME types for ZIP due to browser variations
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'application/octet-stream', // Fallback for unknown types
  // Other archives
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-tar',
];

// File extensions whitelist for secondary validation
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.mp4', '.webm', '.zip', '.rar', '.7z', '.gz', '.tar'];

const parseTechnologies = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 10);

function UploadProject() {
  const navigate = useNavigate();
  const { walletAddress, connectWallet, isConnecting, isConnected } = useWallet();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const form = useForm({
    resolver: yupResolver(projectSchema),
    defaultValues: {
      title: "",
      description: "",
      category: "",
      technologies: "",
      fileUrl: "",
      ownershipWallet: "",
    },
  });

  const syncOwnerWallet = useCallback((walletAddress) => {
    const nextWallet = normalizeWallet(walletAddress);
    form.setValue("ownershipWallet", nextWallet, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
    return nextWallet;
  }, [form]);

  useEffect(() => {
    syncOwnerWallet(walletAddress || "");
  }, [syncOwnerWallet, walletAddress]);

  const nextStep = async () => {
    if (step === 0) {
      const isValid = await form.trigger(['title', 'description', 'category', 'technologies']);
      if (isValid) setStep((prev) => prev + 1);
    } else if (step === 1) {
      const isValid = await form.trigger(['fileUrl']);
      if (uploadedFiles.length === 0) {
        toast.warning("Please upload at least one file");
        return;
      }
      if (isValid) setStep((prev) => prev + 1);
    } else if (step < steps.length - 1) {
      setStep((prev) => prev + 1);
    }
  };

  const previousStep = () => {
    if (step > 0) setStep((prev) => prev - 1);
  };

  const handleFileUpload = (files) => {
    const newFiles = Array.from(files);
    const validFiles = [];

    newFiles.forEach((file) => {
      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} exceeds 500MB limit`);
        return;
      }

      // Validate file type: Check MIME type first, then extension as fallback
      const fileName = file.name.toLowerCase();
      const fileExtension = '.' + fileName.split('.').pop();
      const isMimeTypeAllowed = ALLOWED_FILE_TYPES.includes(file.type);
      const isExtensionAllowed = ALLOWED_EXTENSIONS.includes(fileExtension);

      // Accept if either MIME type OR extension is allowed (handles browser inconsistencies)
      if (!isMimeTypeAllowed && !isExtensionAllowed) {
        toast.error(`${file.name} format not supported. Allowed: ${ALLOWED_EXTENSIONS.join(', ')}`);
        return;
      }

      validFiles.push({
        id: Math.random(),
        name: file.name,
        size: file.size,
        type: file.type,
        file: file,
      });
    });

    setUploadedFiles((prev) => [...prev, ...validFiles]);
    if (validFiles.length > 0) {
      toast.success(`${validFiles.length} file(s) uploaded`);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  const removeFile = (fileId) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const onSubmit = async (values) => {
    setLoading(true);
    try {
      // Create FormData for file upload
      const formData = new FormData();
      const technologies = parseTechnologies(values.technologies);
      const ownerWallet = walletAddress || values.ownershipWallet || await connectWallet();
      const payloadPreview = {
        title: values.title?.trim(),
        description: values.description?.trim(),
        category: values.category,
        fileUrl: values.fileUrl?.trim(),
        technologies,
        ownerWallet,
      };

      if (technologies.length < 1 || technologies.length > 10) {
        toast.error("Enter 1 to 10 technologies, separated by commas.");
        return;
      }

      if (!isConnected || !/^0x[a-fA-F0-9]{40}$/.test(ownerWallet)) {
        toast.error("Connect MetaMask before publishing.");
        return;
      }

      if (!payloadPreview.title || !payloadPreview.description || !payloadPreview.category || !payloadPreview.fileUrl) {
        toast.error("Please complete all required project fields.");
        return;
      }
      
      // Add form fields
      formData.append('title', payloadPreview.title);
      formData.append('description', payloadPreview.description);
      formData.append('category', payloadPreview.category);
      formData.append('fileUrl', payloadPreview.fileUrl);
      formData.append('ownershipWallet', ownerWallet);
      formData.append('ownerWallet', ownerWallet);
      formData.append('owner', ownerWallet);
      formData.append('technologies', JSON.stringify(technologies));
      formData.append('techStack', JSON.stringify(technologies));
      
      // Add uploaded files
      uploadedFiles.forEach((uploadedFile) => {
        formData.append('files', uploadedFile.file);
      });

      console.log('[UPLOAD] Sending project payload:', {
        ...payloadPreview,
        fileCount: uploadedFiles.length,
      });

      // Send to backend with FormData
      const result = await createProject(formData);
      
      console.log('[UPLOAD] Success:', result);
      if (result?.nftStatus === "Minted") {
        toast.success("Project created and NFT minted successfully.");
      } else {
        toast.success("Project created, NFT pending.");
      }
      form.reset();
      setUploadedFiles([]);
      setStep(0);
    } catch (error) {
      console.error('[UPLOAD] Error:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message,
      });
      
      // Enhanced error handling
      const firstValidationError = error.response?.data?.errors?.[0]?.msg;
      const errorMessage = firstValidationError || handleApiError(error, "Failed to upload project");
      
      if (error.response?.status === 401) {
        toast.error('Connect MetaMask and try again.');
        navigate("/login");
      } else if (error.response?.status === 413) {
        toast.error('File too large. Maximum 500MB per file.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="page-shell">
      <div className="page-head">
        <h1>Upload Project</h1>
        <p>Multi-step publishing flow for innovation proof and blockchain ownership.</p>
      </div>

      <div className="glass-card section-card">
        <div className="stepper">
          {steps.map((item, index) => (
            <div key={item} className={index <= step ? "step-item active" : "step-item"}>
              <span>{index + 1}</span>
              <p>{item}</p>
            </div>
          ))}
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)} className="form-grid upload-form">
          {step === 0 && (
            <>
              <label>
                Title
                <input type="text" {...form.register("title")} />
              </label>
              <label>
                Category
                <select {...form.register("category")}>
                  <option value="">Choose category</option>
                  <option value="web-development">Web Development</option>
                  <option value="mobile-app">Mobile App</option>
                  <option value="ai-ml">AI & Machine Learning</option>
                  <option value="blockchain">Blockchain</option>
                  <option value="data-science">Data Science</option>
                  <option value="design">Design & UI/UX</option>
                  <option value="iot">IoT</option>
                  <option value="healthcare">Healthcare</option>
                  <option value="energy">Energy</option>
                  <option value="cloud-computing">Cloud Computing</option>
                  <option value="cybersecurity">Cybersecurity</option>
                  <option value="gaming">Gaming</option>
                  <option value="defi">DeFi</option>
                  <option value="nft">NFT</option>
                  <option value="web3">Web3</option>
                  <option value="social-impact">Social Impact</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="full-width">
                Description
                <textarea rows={5} {...form.register("description")} />
              </label>
              <label className="full-width">
                Technologies (comma-separated)
                <input
                  type="text"
                  placeholder="React, Node, AI"
                  {...form.register("technologies")}
                />
                {form.formState.errors.technologies && (
                  <span className="error-text">{form.formState.errors.technologies.message}</span>
                )}
              </label>
            </>
          )}

          {step === 1 && (
            <>
              <label className="full-width">
                File URL / Repository
                <input 
                  type="url" 
                  placeholder="https://github.com/..." 
                  {...form.register("fileUrl")} 
                />
                {form.formState.errors.fileUrl && (
                  <span className="error-text">{form.formState.errors.fileUrl.message}</span>
                )}
              </label>
              
              <div className="full-width">
                <label style={{ marginBottom: "10px", display: "block" }}>Upload Project Files</label>
                <div
                  className={`drop-zone full-width ${dragActive ? "active" : ""}`}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  style={{
                    borderColor: dragActive ? "#7c3aed" : "#444",
                    backgroundColor: dragActive ? "rgba(124, 58, 237, 0.1)" : "transparent",
                    transition: "all 0.3s ease",
                    cursor: "pointer",
                  }}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    onChange={(e) => handleFileUpload(e.target.files)}
                    accept={ALLOWED_FILE_TYPES.join(",")}
                  />
                  <p style={{ margin: 0 }}>Drag & drop files or click to browse</p>
                  <small style={{ display: "block", marginTop: "8px", opacity: 0.7 }}>
                    Supported: Images, PDF, Video, ZIP, RAR, 7Z, GZ, TAR (Max 500MB each)
                  </small>
                </div>
              </div>

              {uploadedFiles.length > 0 && (
                <div className="full-width">
                  <label style={{ marginBottom: "10px", display: "block" }}>
                    Uploaded Files ({uploadedFiles.length})
                  </label>
                  <div className="file-list" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {uploadedFiles.map((file) => (
                      <div
                        key={file.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "12px",
                          backgroundColor: "rgba(124, 58, 237, 0.1)",
                          borderRadius: "8px",
                          border: "1px solid rgba(124, 58, 237, 0.3)",
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <p style={{ margin: "0 0 4px 0", fontWeight: "500" }}>{file.name}</p>
                          <small style={{ opacity: 0.7 }}>{formatFileSize(file.size)}</small>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(file.id)}
                          style={{
                            padding: "6px 12px",
                            backgroundColor: "transparent",
                            border: "1px solid #ff6b6b",
                            color: "#ff6b6b",
                            borderRadius: "6px",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "500",
                            transition: "all 0.2s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.target.style.backgroundColor = "rgba(255, 107, 107, 0.1)";
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.backgroundColor = "transparent";
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <label className="full-width">
                Owner Wallet Address
                <div className="field-action-group">
                  <input
                    type="text"
                    placeholder="Connect MetaMask to fill owner address"
                    value={walletAddress || ""}
                    readOnly
                    aria-readonly="true"
                    {...form.register("ownershipWallet")}
                  />
                  <button type="button" className="ghost-btn field-action-btn" onClick={connectWallet} disabled={isConnecting}>
                    {isConnecting ? "Connecting..." : walletAddress ? "Reconnect" : "Connect Wallet"}
                  </button>
                </div>
                {form.formState.errors.ownershipWallet && (
                  <span className="error-text">{form.formState.errors.ownershipWallet.message}</span>
                )}
              </label>
              <div className="wallet-preview full-width">
                <p>Ownership NFT and metadata will be linked after publishing.</p>
              </div>
            </>
          )}

          <div className="form-actions full-width">
            <button type="button" className="ghost-btn" onClick={previousStep} disabled={step === 0}>
              Back
            </button>
            {step < steps.length - 1 ? (
              <button type="button" className="gradient-btn" onClick={nextStep}>
                Next
              </button>
            ) : (
              <button type="submit" className="gradient-btn" disabled={loading || !isConnected}>
                {loading ? "Publishing..." : "Publish Project"}
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}

export default UploadProject;
