const multer = require('multer');
const path = require('path');
const os = require('os');

// Configure multer for memory storage (file will be uploaded to S3)
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Accept only image files
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const excelFileFilter = (req, file, cb) => {
  // Accept only Excel files - more permissive to handle different MIME types
  const allowedMimes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/ms-excel',
    'application/x-excel',
    'application/x-msexcel',
    'text/csv',
  ];
  
  const allowedExtensions = ['.xlsx', '.xls', '.csv'];
  const fileExtension = file.originalname.substring(file.originalname.lastIndexOf('.')).toLowerCase();
  
  if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
    cb(null, true);
  } else {
    console.log('File rejected - MIME type:', file.mimetype, 'Extension:', fileExtension);
    cb(new Error('Only Excel files (.xlsx, .xls, .csv) are allowed'), false);
  }
};

const resumeFileFilter = (req, file, cb) => {
  // Accept PDF and document files for resumes
  const allowedMimes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ];
  
  const allowedExtensions = ['.pdf', '.doc', '.docx'];
  const fileExtension = file.originalname.substring(file.originalname.lastIndexOf('.')).toLowerCase();
  
  if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and document files (.pdf, .doc, .docx) are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max file size
  },
});

const excelUpload = multer({
  storage,
  fileFilter: excelFileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size for Excel
  },
});

const resumeUpload = multer({
  storage,
  fileFilter: resumeFileFilter,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB max file size for resume documents
  },
});

const assessmentFileFilter = (req, file, cb) => {
  // Allow all file types for assessment submissions, only limit file size
  cb(null, true);
};

const assessmentUpload = multer({
  storage,
  fileFilter: assessmentFileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max file size for assessment files
  },
});

// Event uploads: image ≤10 MB, video ≤80 MB. Each accepts only its own MIME
// family (jpeg/png/webp/gif for image, mp4/webm/quicktime for video). The
// /events POST endpoint accepts BOTH in a single multipart request via
// .fields([{name:'image',maxCount:1},{name:'video',maxCount:1}]).
const eventMediaFileFilter = (req, file, cb) => {
  const isImg = file.fieldname === 'image';
  const isVid = file.fieldname === 'video';
  const imgOk = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const vidOk = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska'];
  if (isImg && imgOk.includes(file.mimetype)) return cb(null, true);
  if (isVid && vidOk.includes(file.mimetype)) return cb(null, true);
  return cb(new Error(`Unsupported file type for ${file.fieldname}: ${file.mimetype}`), false);
};

const eventMediaUpload = multer({
  storage,
  fileFilter: eventMediaFileFilter,
  limits: {
    // Multer enforces a single max per file. Set to the larger ceiling
    // (video: 80MB) — the controller additionally enforces the
    // image-specific 10MB cap by checking req.files.image[0].size.
    fileSize: 80 * 1024 * 1024,
  },
});

const eventReportUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ok = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    const ext = file.originalname.substring(file.originalname.lastIndexOf('.')).toLowerCase();
    if (ok.includes(file.mimetype) || ['.pdf', '.doc', '.docx'].includes(ext)) return cb(null, true);
    return cb(new Error('Event report must be PDF, DOC, or DOCX'), false);
  },
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Contribution media: images and videos up to 200 MB each. These go to a
// temp file rather than memory — a 200 MB buffer (times several files) would
// blow past the backend's memory ceiling. The controller streams each file to
// S3 and deletes the temp file afterwards.
// Temp files land on real disk, not the RAM-backed /tmp — a few 200 MB
// uploads would otherwise exhaust memory. Override with UPLOAD_TMP_DIR.
const uploadTmpDir = process.env.UPLOAD_TMP_DIR || path.join(os.tmpdir(), 'doms-uploads');
try {
  require('fs').mkdirSync(uploadTmpDir, { recursive: true });
} catch (err) {
  console.error('Could not create upload temp dir', uploadTmpDir, err.message);
}

const contributionMediaUpload = multer({
  storage: multer.diskStorage({ destination: uploadTmpDir }),
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype) || /^video\//.test(file.mimetype)) return cb(null, true);
    return cb(new Error(`Only images and videos are allowed (got ${file.mimetype || 'unknown type'})`), false);
  },
  limits: { fileSize: 200 * 1024 * 1024, files: 10 },
});

// Form media (banner, a picture or clip on a question or option) — staff
// side. SVG is deliberately absent: it is a script container, and these
// objects are served public-read.
const formMediaUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const imgOk = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'];
    const vidOk = ['video/mp4', 'video/webm', 'video/quicktime'];
    if (imgOk.includes(file.mimetype) || vidOk.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('A question takes a picture (JPG, PNG, WEBP, GIF, HEIC) or a clip (MP4, WEBM, MOV)'), false);
  },
  // The larger of the two ceilings; the controller holds images to 10 MB.
  limits: { fileSize: 80 * 1024 * 1024, files: 1 },
});

// A responder's answer to a file question. Reachable without a login on a
// public form, so the list is explicit — no HTML, no SVG, nothing that would
// execute if someone opened the stored object directly.
// Files on a project or a board notice: documents, sheets, slides, images,
// zips. Nothing that runs in a browser (no HTML or SVG).
const projectFileUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ok = [
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/csv', 'text/plain',
      'application/zip', 'application/x-zip-compressed',
    ];
    if (ok.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Upload a PDF, Word, Excel, PowerPoint, image, text or zip file'), false);
  },
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

const formAnswerUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ok = [
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/csv', 'text/plain',
      'application/zip', 'application/x-zip-compressed',
    ];
    if (ok.includes(file.mimetype)) return cb(null, true);
    return cb(new Error(`Files of type ${file.mimetype || 'unknown'} are not accepted`), false);
  },
  // The per-question limit is tighter and enforced in the controller.
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

// A department page's cover image, or the document or picture behind one
// of its entries. No SVG and nothing that would execute if a reader opened
// the stored object directly — these pages are public.
const departmentUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ok = [
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/csv', 'text/plain',
    ];
    if (ok.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Upload a picture (JPG, PNG, WEBP, GIF) or a document (PDF, Word, Excel, PowerPoint, CSV, TXT)'), false);
  },
  // The controller holds pictures to a tighter limit than documents.
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

module.exports = {
  upload,
  departmentUpload,
  formMediaUpload,
  formAnswerUpload,
  projectFileUpload,
  excelUpload,
  resumeUpload,
  assessmentUpload,
  eventMediaUpload,
  eventReportUpload,
  contributionMediaUpload,
};
