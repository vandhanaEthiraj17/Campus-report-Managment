import { Router } from 'express';
import {
  createComplaint,
  getComplaints,
  getComplaintById,
  checkDuplicates,
  upvoteComplaint,
  assignComplaint,
  updateStatus,
  resolveComplaint,
  verifyComplaint,
  translateVoiceInput,
  triggerEmergencyAlertManual,
  getEmergencyLogs,
} from '../controllers/complaintController';
import { authenticateToken, authorizeRoles } from '../middlewares/authMiddleware';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();

// Configure Multer storage
const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.mov', '.webm']);
const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

import {
  uploadMediaBuffer,
  deleteMedia,
  migrateLocalUploadsToCloud,
  isCloudStorageConfigured,
} from '../services/cloudStorageService';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (ALLOWED_EXTS.has(rawExt) && ALLOWED_MIMES.has(mime)) {
      return cb(null, true);
    }
    cb(new Error('Invalid file type. Only JPEG, PNG, WebP, GIF images and MP4, MOV, WebM videos are permitted.'));
  },
});

router.use(authenticateToken);

router.post('/upload', (req: any, res: any) => {
  upload.any()(req, res, async (err: any) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: 'File size exceeds maximum permitted limit of 25MB.' });
      }
      return res.status(400).json({ message: `Upload validation error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ message: err.message || 'File upload failed.' });
    }

    const uploadedFile =
      req.file ||
      (req.files && Array.isArray(req.files) && req.files.length > 0 ? req.files[0] : null);

    if (!uploadedFile || !uploadedFile.buffer) {
      return res.status(400).json({ message: 'No file uploaded. Please select an image or video file.' });
    }

    try {
      const mediaResult = await uploadMediaBuffer(
        uploadedFile.buffer,
        uploadedFile.originalname,
        uploadedFile.mimetype,
        'smartcampus/complaints'
      );

      return res.status(200).json({
        url: mediaResult.url,
        imageUrl: mediaResult.url,
        publicId: mediaResult.publicId,
        provider: mediaResult.provider,
        resourceType: mediaResult.resourceType,
        filename: mediaResult.publicId,
        originalname: mediaResult.originalName,
        size: mediaResult.bytes,
        mimetype: mediaResult.mimeType,
      });
    } catch (uploadErr: any) {
      console.error('[Upload Endpoint Error]:', uploadErr);
      return res.status(400).json({ message: uploadErr.message || 'File upload processing failed.' });
    }
  });
});

router.delete('/media', async (req: any, res: any) => {
  try {
    const { url, publicId, resourceType } = req.body;
    const target = publicId || url;
    if (!target) {
      return res.status(400).json({ message: 'Media URL or Public ID is required.' });
    }
    const success = await deleteMedia(target, resourceType || 'image');
    return res.status(200).json({ success, message: success ? 'Media deleted.' : 'Media not found or could not be removed.' });
  } catch (delErr: any) {
    return res.status(500).json({ message: delErr.message || 'Error deleting media.' });
  }
});

router.post('/migrate-media', authorizeRoles('ADMIN'), async (req: any, res: any) => {
  try {
    if (!isCloudStorageConfigured()) {
      return res.status(400).json({
        success: false,
        message: 'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are unconfigured.',
      });
    }
    const result = await migrateLocalUploadsToCloud();
    return res.status(200).json({ success: true, ...result });
  } catch (migErr: any) {
    return res.status(500).json({ success: false, message: migErr.message });
  }
});

router.get('/check-duplicate', checkDuplicates);
router.post('/translate', translateVoiceInput);
router.get('/emergency-logs', getEmergencyLogs);
router.post('/', createComplaint);
router.get('/', getComplaints);
router.get('/:id', getComplaintById);
router.post('/:id/upvote', upvoteComplaint);
router.post('/:id/emergency-notify', authorizeRoles('ADMIN', 'STAFF'), triggerEmergencyAlertManual);
router.patch('/:id/assign', authorizeRoles('ADMIN'), assignComplaint);
router.patch('/:id/status', updateStatus);
router.post('/:id/resolve', authorizeRoles('STAFF', 'ADMIN'), resolveComplaint);
router.post('/:id/verify', verifyComplaint);

export default router;
