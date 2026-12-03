const multer = require('multer');
const path = require('path');

/* =====================================================
   FILE UPLOAD MIDDLEWARE WITH STRICT VALIDATION
===================================================== */

// Allowed MIME types with multiple variants for cross-browser compatibility
const ALLOWED_MIME_TYPES = [
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  // Documents
  'application/pdf',
  // Video
  'video/mp4',
  'video/webm',
  // Archives - Multiple MIME types for ZIP due to browser inconsistencies
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
  'application/octet-stream', // Fallback for unknown types (can be ZIP)
  // Other archives
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-tar',
];

// Allowed file extensions (lowercase)
const ALLOWED_EXTENSIONS = [
  '.jpg', '.jpeg', '.png', '.gif', '.webp',
  '.pdf',
  '.mp4', '.webm',
  '.zip', '.rar', '.7z', '.gz', '.tar',
];

// Configure multer storage
const storage = multer.memoryStorage(); // Store in memory for IPFS upload

// File filter with strict validation
const fileFilter = (req, file, cb) => {
  const fileName = file.originalname.toLowerCase();
  const fileExtension = path.extname(fileName).toLowerCase();

  console.log(`[UPLOAD] File: ${file.originalname}, MIME: ${file.mimetype}, Ext: ${fileExtension}`);

  // Check MIME type
  const isMimeTypeAllowed = ALLOWED_MIME_TYPES.includes(file.mimetype);

  // Check extension
  const isExtensionAllowed = ALLOWED_EXTENSIONS.includes(fileExtension);

  // Accept if EITHER MIME type OR extension is allowed (handles browser inconsistencies)
  if (isMimeTypeAllowed || isExtensionAllowed) {
    console.log(`[UPLOAD] ✅ File accepted: ${file.originalname}`);
    cb(null, true);
  } else {
    const error = new Error(
      `Unsupported file format: ${file.originalname}. Allowed types: ${ALLOWED_EXTENSIONS.join(', ')}`
    );
    error.statusCode = 400;
    console.log(`[UPLOAD] ❌ File rejected: ${file.originalname} - ${error.message}`);
    cb(error, false);
  }
};

// Configure limits
const limits = {
  fileSize: 500 * 1024 * 1024, // 500MB per file
  files: 100, // Max 100 files per request
};

// Create multer instance
const upload = multer({
  storage,
  fileFilter,
  limits,
});

module.exports = {
  upload,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
};
