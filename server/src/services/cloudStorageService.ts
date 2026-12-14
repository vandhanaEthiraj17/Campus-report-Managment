import path from 'path';
import fs from 'fs';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { Types } from 'mongoose';

export interface IUploadedMediaResult {
  url: string;
  publicId: string;
  provider: 'cloudinary' | 'local';
  resourceType: 'image' | 'video';
  format: string;
  bytes: number;
  originalName: string;
  mimeType: string;
}

// Ensure local uploads directory exists for fallback and migration storage
const localUploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(localUploadsDir)) {
  fs.mkdirSync(localUploadsDir, { recursive: true });
}

// Configure Cloudinary from environment variables
const configureCloudinary = () => {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return true;
  }
  return false;
};

export const isCloudStorageConfigured = (): boolean => {
  return configureCloudinary();
};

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

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

/**
 * Validates uploaded file type and size
 */
export const validateMediaFile = (
  originalName: string,
  mimeType: string,
  sizeBytes: number
): { valid: boolean; error?: string; resourceType?: 'image' | 'video' } => {
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds maximum permitted limit of 25MB (received ${(sizeBytes / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }

  const ext = path.extname(originalName).toLowerCase();
  const cleanMime = (mimeType || '').toLowerCase();

  if (!ALLOWED_EXTS.has(ext) || !ALLOWED_MIMES.has(cleanMime)) {
    return {
      valid: false,
      error: 'Invalid file type. Only JPEG, PNG, WebP, GIF images and MP4, MOV, WebM videos are permitted.',
    };
  }

  const isVideo = cleanMime.startsWith('video/') || ['.mp4', '.mov', '.webm'].includes(ext);
  return {
    valid: true,
    resourceType: isVideo ? 'video' : 'image',
  };
};

/**
 * Uploads a file buffer either to Cloudinary (if configured) or local uploads directory (as fallback).
 */
export const uploadMediaBuffer = async (
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  folder: string = 'smartcampus/complaints'
): Promise<IUploadedMediaResult> => {
  const validation = validateMediaFile(originalName, mimeType, buffer.length);
  if (!validation.valid) {
    throw new Error(validation.error || 'File validation failed.');
  }

  const resourceType = validation.resourceType || 'image';
  const rawExt = path.extname(originalName).toLowerCase();
  const format = rawExt.replace('.', '') || (resourceType === 'video' ? 'mp4' : 'jpg');

  // Attempt Cloudinary Upload if credentials exist
  if (isCloudStorageConfigured()) {
    try {
      const uploadResult = await new Promise<UploadApiResponse>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            resource_type: resourceType === 'video' ? 'video' : 'auto',
            public_id: `${Date.now()}-${Math.round(Math.random() * 1e9)}`,
            overwrite: true,
          },
          (error, result) => {
            if (error || !result) {
              return reject(error || new Error('Empty response from Cloudinary upload stream.'));
            }
            resolve(result);
          }
        );
        stream.end(buffer);
      });

      return {
        url: uploadResult.secure_url,
        publicId: uploadResult.public_id,
        provider: 'cloudinary',
        resourceType: (uploadResult.resource_type === 'video' ? 'video' : 'image'),
        format: uploadResult.format || format,
        bytes: uploadResult.bytes || buffer.length,
        originalName,
        mimeType,
      };
    } catch (cloudErr: any) {
      console.warn('[Cloudinary Upload Error - Falling back to local storage]:', cloudErr.message || cloudErr);
    }
  }

  // Local storage fallback
  const safeFilename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${rawExt}`;
  const localFilePath = path.join(localUploadsDir, safeFilename);

  await fs.promises.writeFile(localFilePath, buffer);

  return {
    url: `/uploads/${safeFilename}`,
    publicId: safeFilename,
    provider: 'local',
    resourceType,
    format,
    bytes: buffer.length,
    originalName,
    mimeType,
  };
};

/**
 * Securely deletes media by public ID or URL
 */
export const deleteMedia = async (publicIdOrUrl: string, resourceType: 'image' | 'video' = 'image'): Promise<boolean> => {
  if (!publicIdOrUrl) return false;

  // Check if it's Cloudinary
  if (isCloudStorageConfigured() && (publicIdOrUrl.includes('cloudinary.com') || publicIdOrUrl.includes('smartcampus/'))) {
    try {
      // Extract public_id if full URL
      let publicId = publicIdOrUrl;
      if (publicIdOrUrl.startsWith('http')) {
        const parts = publicIdOrUrl.split('/');
        const uploadIndex = parts.indexOf('upload');
        if (uploadIndex !== -1) {
          const pathAfterUpload = parts.slice(uploadIndex + 2).join('/');
          publicId = pathAfterUpload.replace(/\.[^/.]+$/, '');
        }
      }
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      return true;
    } catch (err: any) {
      console.error('[Cloudinary Delete Error]:', err.message || err);
    }
  }

  // Check if it's local
  const filename = path.basename(publicIdOrUrl);
  const localPath = path.join(localUploadsDir, filename);
  if (fs.existsSync(localPath)) {
    try {
      await fs.promises.unlink(localPath);
      return true;
    } catch (err) {
      console.error('[Local Media Delete Error]:', err);
    }
  }

  return false;
};

/**
 * Migration Utility: Safely migrates local uploaded files to Cloudinary
 * Verifies accessibility before logging migration success without deleting originals.
 */
export const migrateLocalUploadsToCloud = async (): Promise<{
  totalFound: number;
  migratedCount: number;
  skippedCount: number;
  errors: string[];
}> => {
  if (!isCloudStorageConfigured()) {
    throw new Error('Cloudinary credentials are not configured in environment variables.');
  }

  const files = await fs.promises.readdir(localUploadsDir);
  const mediaFiles = files.filter((f) => ALLOWED_EXTS.has(path.extname(f).toLowerCase()));

  let migratedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  for (const filename of mediaFiles) {
    try {
      const filePath = path.join(localUploadsDir, filename);
      const stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) continue;

      const buffer = await fs.promises.readFile(filePath);
      const ext = path.extname(filename).toLowerCase();
      const isVideo = ['.mp4', '.mov', '.webm'].includes(ext);
      const mime = isVideo ? 'video/mp4' : 'image/jpeg';

      const result = await uploadMediaBuffer(buffer, filename, mime, 'smartcampus/migrated');
      if (result.url.startsWith('https://')) {
        migratedCount++;
      } else {
        skippedCount++;
      }
    } catch (err: any) {
      errors.push(`Failed to migrate ${filename}: ${err.message}`);
    }
  }

  return {
    totalFound: mediaFiles.length,
    migratedCount,
    skippedCount,
    errors,
  };
};
