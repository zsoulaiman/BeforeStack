/**
 * GCP Cloud Storage Integration
 * Handles file uploads and downloads to Google Cloud Storage
 * 
 * For local development, files are stored in the local filesystem
 * In production, files are stored in GCS buckets
 */

import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';

// Storage configuration
const STORAGE_CONFIG = {
  // GCS bucket names (will be used in production)
  platformBucket: process.env.GCS_PLATFORM_BUCKET || 'pisales-platform-files',
  enterpriseBucket: process.env.GCS_ENTERPRISE_BUCKET || 'pisales-enterprise-files',
  
  // Local storage paths (for development)
  localStoragePath: process.env.LOCAL_STORAGE_PATH || './uploads',
  
  // Use local storage in development
  useLocalStorage: process.env.USE_LOCAL_STORAGE === 'true' || process.env.NODE_ENV !== 'production',
  
  // Max file sizes (in bytes)
  maxLogoSize: 5 * 1024 * 1024,      // 5MB
  maxIconSize: 2 * 1024 * 1024,       // 2MB
  maxDocumentSize: 50 * 1024 * 1024,  // 50MB
  maxServiceAccountSize: 100 * 1024,  // 100KB
};

// File type definitions
export type UploadType = 'logo' | 'icon' | 'service-account' | 'document' | 'attachment' | 'proposal' | 'contract';

export interface UploadResult {
  success: boolean;
  url: string;
  path: string;
  size: number;
  mimeType: string;
  checksum: string;
  tenantId?: string;
  error?: string;
}

export interface TenantUploadOptions {
  tenantId: string;
  userEmail?: string;
  organizationId?: string;
  projectId?: string;
}

export interface DownloadResult {
  success: boolean;
  data?: Buffer;
  mimeType?: string;
  error?: string;
}

// Allowed MIME types per upload type
const ALLOWED_MIME_TYPES: Record<UploadType, string[]> = {
  'logo': ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  'icon': ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  'service-account': ['application/json'],
  'document': [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/markdown',
  ],
  'attachment': [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
  ],
  'proposal': ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  'contract': ['application/pdf'],
};

// Max sizes per upload type
const MAX_SIZES: Record<UploadType, number> = {
  'logo': STORAGE_CONFIG.maxLogoSize,
  'icon': STORAGE_CONFIG.maxIconSize,
  'service-account': STORAGE_CONFIG.maxServiceAccountSize,
  'document': STORAGE_CONFIG.maxDocumentSize,
  'attachment': STORAGE_CONFIG.maxDocumentSize,
  'proposal': STORAGE_CONFIG.maxDocumentSize,
  'contract': STORAGE_CONFIG.maxDocumentSize,
};

/**
 * Generate a unique filename (legacy - without tenant)
 */
function generateFilename(originalName: string, uploadType: UploadType): string {
  const ext = path.extname(originalName);
  const timestamp = Date.now();
  const random = crypto.randomBytes(8).toString('hex');
  return `${uploadType}/${timestamp}-${random}${ext}`;
}

/**
 * Generate a tenant-scoped filename
 * Structure: {tenant_id}/{user_email}/{type}/{timestamp}-{random}.{ext}
 * Or: {tenant_id}/{org_id}/{project_id}/{type}/{timestamp}-{random}.{ext}
 */
function generateTenantFilename(
  originalName: string,
  uploadType: UploadType,
  options: TenantUploadOptions
): string {
  const ext = path.extname(originalName);
  const timestamp = Date.now();
  const random = crypto.randomBytes(8).toString('hex');
  const filename = `${timestamp}-${random}${ext}`;
  
  // Build path based on available context
  const pathParts: string[] = [options.tenantId];
  
  if (options.projectId) {
    // Project-specific files
    pathParts.push('projects', options.projectId);
  } else if (options.organizationId) {
    // Organization-specific files
    pathParts.push('orgs', options.organizationId);
  } else if (options.userEmail) {
    // User-specific files (sanitize email for path)
    const sanitizedEmail = options.userEmail.replace(/[^a-zA-Z0-9@._-]/g, '_');
    pathParts.push('users', sanitizedEmail);
  }
  
  // Add upload type subfolder
  if (uploadType === 'logo' || uploadType === 'icon') {
    pathParts.push('images');
  } else {
    pathParts.push('files');
  }
  
  pathParts.push(uploadType, filename);
  
  return pathParts.join('/');
}

/**
 * Calculate file checksum
 */
function calculateChecksum(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Validate file before upload
 */
function validateFile(
  buffer: Buffer,
  mimeType: string,
  uploadType: UploadType
): { valid: boolean; error?: string } {
  // Check file size
  const maxSize = MAX_SIZES[uploadType];
  if (buffer.length > maxSize) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed (${Math.round(maxSize / 1024 / 1024)}MB)`,
    };
  }

  // Check MIME type
  const allowedTypes = ALLOWED_MIME_TYPES[uploadType];
  if (!allowedTypes.includes(mimeType)) {
    return {
      valid: false,
      error: `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`,
    };
  }

  return { valid: true };
}

/**
 * Upload file to storage (local or GCS) - Legacy without tenant
 */
export async function uploadFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  uploadType: UploadType,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<UploadResult> {
  // Validate file
  const validation = validateFile(buffer, mimeType, uploadType);
  if (!validation.valid) {
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      error: validation.error ?? 'Validation failed',
    };
  }

  const filename = generateFilename(originalName, uploadType);
  const checksum = calculateChecksum(buffer);

  if (STORAGE_CONFIG.useLocalStorage) {
    // Local storage
    return uploadToLocal(buffer, filename, mimeType, platform, checksum);
  } else {
    // GCS storage
    return uploadToGCS(buffer, filename, mimeType, platform, checksum);
  }
}

/**
 * Upload to local filesystem
 */
async function uploadToLocal(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  platform: 'platform' | 'enterprise',
  checksum: string
): Promise<UploadResult> {
  try {
    const baseDir = path.join(resolveLocalStorageRoot(), platform);
    const filePath = normalizeLocalPath(path.join(baseDir, filename));
    const dirPath = path.dirname(filePath);

    // Ensure directory exists
    await fs.mkdir(dirPath, { recursive: true });

    // Write file
    await fs.writeFile(filePath, buffer);

    // Generate URL (relative path for local)
    const url = `/uploads/${platform}/${filename}`;

    return {
      success: true,
      url,
      path: filePath,
      size: buffer.length,
      mimeType,
      checksum,
    };
  } catch (error: any) {
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      error: error.message,
    };
  }
}

/**
 * Upload to Google Cloud Storage
 * Note: Requires @google-cloud/storage package and proper authentication
 */
async function uploadToGCS(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  platform: 'platform' | 'enterprise',
  checksum: string
): Promise<UploadResult> {
  try {
    // Dynamic import to avoid issues when GCS is not configured
    const { Storage } = await import('@google-cloud/storage');
    
    const storage = new Storage();
    const bucketName = platform === 'enterprise' 
      ? STORAGE_CONFIG.enterpriseBucket 
      : STORAGE_CONFIG.platformBucket;
    
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(filename);

    // Upload with metadata
    await file.save(buffer, {
      metadata: {
        contentType: mimeType,
        metadata: {
          checksum,
          uploadedAt: new Date().toISOString(),
        },
      },
    });

    // Make file publicly accessible (or use signed URLs for private files)
    // For sensitive files like service accounts, use signed URLs instead
    const isPublic = !filename.includes('service-account');
    if (isPublic) {
      await file.makePublic();
    }

    // Generate URL
    const url = isPublic
      ? `https://storage.googleapis.com/${bucketName}/${filename}`
      : await generateSignedUrl(file);

    return {
      success: true,
      url,
      path: `gs://${bucketName}/${filename}`,
      size: buffer.length,
      mimeType,
      checksum,
    };
  } catch (error: any) {
    console.error('GCS upload error:', error);
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      error: error.message,
    };
  }
}

/**
 * Generate a signed URL for private files
 */
async function generateSignedUrl(file: any): Promise<string> {
  const [url] = await file.getSignedUrl({
    action: 'read',
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  });
  return url;
}

/**
 * Download file from storage
 */
export async function downloadFile(
  filePath: string,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<DownloadResult> {
  if (STORAGE_CONFIG.useLocalStorage) {
    return downloadFromLocal(filePath);
  } else {
    return downloadFromGCS(filePath, platform);
  }
}

function normalizeLocalPath(p: string): string {
  return String(p || '').replace('/app/app/uploads/', '/app/uploads/').replace('/app/app/uploads', '/app/uploads');
}

function resolveLocalStorageRoot(): string {
  const raw = String(STORAGE_CONFIG.localStoragePath || './uploads');
  const root = path.isAbsolute(raw) ? raw : path.join(process.cwd(), raw);
  return normalizeLocalPath(root);
}

function getLocalCandidatePaths(filePath: string): string[] {
  const raw = String(filePath || '');
  const candidates = new Set<string>();

  const add = (p: string) => {
    if (p && typeof p === 'string') candidates.add(p);
  };

  add(raw);

  if (raw.startsWith('/uploads/')) {
    const rel = raw.replace(/^\/uploads\//, '');
    add(path.join(resolveLocalStorageRoot(), rel));
  }

  if (raw.includes('/app/app/uploads/')) {
    add(raw.replace('/app/app/uploads/', '/app/uploads/'));
  }

  if (raw.includes('/app/uploads/')) {
    add(raw.replace('/app/uploads/', '/app/app/uploads/'));
  }

  return Array.from(candidates);
}

/**
 * Download from local filesystem
 */
async function downloadFromLocal(filePath: string): Promise<DownloadResult> {
  try {
    const candidates = getLocalCandidatePaths(filePath);
    let lastErr: any = null;

    for (const fullPath of candidates) {
      try {
        const data = await fs.readFile(fullPath);
        const ext = path.extname(fullPath).toLowerCase();
        
        // Determine MIME type from extension
        const mimeTypes: Record<string, string> = {
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.png': 'image/png',
          '.gif': 'image/gif',
          '.webp': 'image/webp',
          '.svg': 'image/svg+xml',
          '.pdf': 'application/pdf',
          '.json': 'application/json',
          '.doc': 'application/msword',
          '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          '.xls': 'application/vnd.ms-excel',
          '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '.txt': 'text/plain',
          '.md': 'text/markdown',
        };

        return {
          success: true,
          data,
          mimeType: mimeTypes[ext] || 'application/octet-stream',
        };
      } catch (e: any) {
        lastErr = e;
      }
    }

    return {
      success: false,
      error: lastErr?.message || 'File not found',
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Download from Google Cloud Storage
 */
async function downloadFromGCS(
  filePath: string,
  platform: 'platform' | 'enterprise'
): Promise<DownloadResult> {
  try {
    const { Storage } = await import('@google-cloud/storage');
    
    const storage = new Storage();
    const bucketName = platform === 'enterprise'
      ? STORAGE_CONFIG.enterpriseBucket
      : STORAGE_CONFIG.platformBucket;

    // Extract filename from gs:// URL or path
    const filename = filePath.replace(`gs://${bucketName}/`, '');
    
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(filename);

    const [data] = await file.download();
    const [metadata] = await file.getMetadata();

    return {
      success: true,
      data,
      mimeType: metadata.contentType ?? '',
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
}

/**
 * Delete file from storage
 */
export async function deleteFile(
  filePath: string,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<{ success: boolean; error?: string }> {
  if (STORAGE_CONFIG.useLocalStorage) {
    try {
      const candidates = getLocalCandidatePaths(filePath);
      let lastErr: any = null;

      for (const fullPath of candidates) {
        try {
          await fs.unlink(fullPath);
          return { success: true };
        } catch (e: any) {
          lastErr = e;
        }
      }

      return { success: false, error: lastErr?.message || 'File not found' };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  } else {
    try {
      const { Storage } = await import('@google-cloud/storage');
      
      const storage = new Storage();
      const bucketName = platform === 'enterprise'
        ? STORAGE_CONFIG.enterpriseBucket
        : STORAGE_CONFIG.platformBucket;

      const filename = filePath.replace(`gs://${bucketName}/`, '');
      const bucket = storage.bucket(bucketName);
      await bucket.file(filename).delete();
      
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}

/**
 * Get a signed URL for temporary access to a private file
 */
export async function getSignedUrl(
  filePath: string,
  platform: 'platform' | 'enterprise' = 'platform',
  expiresInMinutes: number = 60
): Promise<{ success: boolean; url?: string; error?: string }> {
  if (STORAGE_CONFIG.useLocalStorage) {
    // For local storage, just return the path
    return { success: true, url: filePath };
  }

  try {
    const { Storage } = await import('@google-cloud/storage');
    
    const storage = new Storage();
    const bucketName = platform === 'enterprise'
      ? STORAGE_CONFIG.enterpriseBucket
      : STORAGE_CONFIG.platformBucket;

    const filename = filePath.replace(`gs://${bucketName}/`, '');
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(filename);

    const [url] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInMinutes * 60 * 1000,
    });

    return { success: true, url };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export { STORAGE_CONFIG };

// ==========================================
// TENANT-AWARE STORAGE FUNCTIONS
// ==========================================

/**
 * Upload file with tenant isolation
 * Files are stored in: {bucket}/{tenant_id}/{context}/{type}/{filename}
 */
export async function uploadTenantFile(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  uploadType: UploadType,
  tenantOptions: TenantUploadOptions,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<UploadResult> {
  // Validate file
  const validation = validateFile(buffer, mimeType, uploadType);
  if (!validation.valid) {
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      tenantId: tenantOptions.tenantId,
      error: validation.error || 'Validation failed',
    };
  }

  const filename = generateTenantFilename(originalName, uploadType, tenantOptions);
  const checksum = calculateChecksum(buffer);

  if (STORAGE_CONFIG.useLocalStorage) {
    return uploadTenantToLocal(buffer, filename, mimeType, platform, checksum, tenantOptions.tenantId);
  } else {
    return uploadTenantToGCS(buffer, filename, mimeType, platform, checksum, tenantOptions.tenantId);
  }
}

/**
 * Upload tenant file to local filesystem
 */
async function uploadTenantToLocal(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  platform: 'platform' | 'enterprise',
  checksum: string,
  tenantId: string
): Promise<UploadResult> {
  try {
    const baseDir = path.join(resolveLocalStorageRoot(), platform);
    const filePath = normalizeLocalPath(path.join(baseDir, filename));
    const dirPath = path.dirname(filePath);

    // Ensure directory exists
    await fs.mkdir(dirPath, { recursive: true });

    // Write file
    await fs.writeFile(filePath, buffer);

    // Generate URL (relative path for local)
    const url = `/uploads/${platform}/${filename}`;

    return {
      success: true,
      url,
      path: filePath,
      size: buffer.length,
      mimeType,
      checksum,
      tenantId,
    };
  } catch (error: any) {
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      tenantId,
      error: error.message,
    };
  }
}

/**
 * Upload tenant file to Google Cloud Storage
 */
async function uploadTenantToGCS(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  platform: 'platform' | 'enterprise',
  checksum: string,
  tenantId: string
): Promise<UploadResult> {
  try {
    const { Storage } = await import('@google-cloud/storage');
    
    const storage = new Storage();
    const bucketName = platform === 'enterprise' 
      ? STORAGE_CONFIG.enterpriseBucket 
      : STORAGE_CONFIG.platformBucket;
    
    const bucket = storage.bucket(bucketName);
    const file = bucket.file(filename);

    // Upload with metadata including tenant ID
    await file.save(buffer, {
      metadata: {
        contentType: mimeType,
        metadata: {
          checksum,
          tenantId,
          uploadedAt: new Date().toISOString(),
        },
      },
    });

    // Make file publicly accessible (or use signed URLs for private files)
    const isPublic = !filename.includes('service-account');
    if (isPublic) {
      await file.makePublic();
    }

    // Generate URL
    const url = isPublic
      ? `https://storage.googleapis.com/${bucketName}/${filename}`
      : await generateSignedUrlInternal(file);

    return {
      success: true,
      url,
      path: `gs://${bucketName}/${filename}`,
      size: buffer.length,
      mimeType,
      checksum,
      tenantId,
    };
  } catch (error: any) {
    console.error('GCS tenant upload error:', error);
    return {
      success: false,
      url: '',
      path: '',
      size: 0,
      mimeType: '',
      checksum: '',
      tenantId,
      error: error.message,
    };
  }
}

/**
 * Internal helper to generate signed URL
 */
async function generateSignedUrlInternal(file: any): Promise<string> {
  const [url] = await file.getSignedUrl({
    action: 'read',
    expires: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  });
  return url;
}

/**
 * Download tenant file from storage
 */
export async function downloadTenantFile(
  filePath: string,
  tenantId: string,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<DownloadResult> {
  // Validate that the file path belongs to the tenant
  if (!filePath.includes(tenantId)) {
    return {
      success: false,
      error: 'Access denied: File does not belong to tenant',
    };
  }

  return downloadFile(filePath, platform);
}

/**
 * Delete tenant file from storage
 */
export async function deleteTenantFile(
  filePath: string,
  tenantId: string,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<{ success: boolean; error?: string }> {
  // Validate that the file path belongs to the tenant
  if (!filePath.includes(tenantId)) {
    return {
      success: false,
      error: 'Access denied: File does not belong to tenant',
    };
  }

  return deleteFile(filePath, platform);
}

/**
 * List files for a tenant
 */
export async function listTenantFiles(
  tenantId: string,
  prefix: string = '',
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<{ success: boolean; files?: string[]; error?: string }> {
  const fullPrefix = `${tenantId}/${prefix}`;

  if (STORAGE_CONFIG.useLocalStorage) {
    try {
      const baseDir = path.join(process.cwd(), STORAGE_CONFIG.localStoragePath, platform, fullPrefix);
      const files = await listFilesRecursive(baseDir);
      return { success: true, files };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  } else {
    try {
      const { Storage } = await import('@google-cloud/storage');
      
      const storage = new Storage();
      const bucketName = platform === 'enterprise'
        ? STORAGE_CONFIG.enterpriseBucket
        : STORAGE_CONFIG.platformBucket;

      const [files] = await storage.bucket(bucketName).getFiles({ prefix: fullPrefix });
      
      return {
        success: true,
        files: files.map(f => f.name),
      };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }
}

/**
 * Recursively list files in a directory
 */
async function listFilesRecursive(dir: string): Promise<string[]> {
  const files: string[] = [];
  
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const subFiles = await listFilesRecursive(fullPath);
        files.push(...subFiles);
      } else {
        files.push(fullPath);
      }
    }
  } catch {
    // Directory doesn't exist or can't be read
  }
  
  return files;
}

/**
 * Get storage usage for a tenant
 */
export async function getTenantStorageUsage(
  tenantId: string,
  platform: 'platform' | 'enterprise' = 'platform'
): Promise<{ success: boolean; totalBytes?: number; fileCount?: number; error?: string }> {
  const result = await listTenantFiles(tenantId, '', platform);
  
  if (!result.success || !result.files) {
    return { success: false, error: result.error ?? 'Failed to list files' };
  }

  if (STORAGE_CONFIG.useLocalStorage) {
    let totalBytes = 0;
    for (const filePath of result.files) {
      try {
        const stats = await fs.stat(filePath);
        totalBytes += stats.size;
      } catch {
        // File might have been deleted
      }
    }
    
    return {
      success: true,
      totalBytes,
      fileCount: result.files.length,
    };
  } else {
    // For GCS, we'd need to fetch metadata for each file
    // This is a simplified version
    return {
      success: true,
      fileCount: result.files.length,
      totalBytes: 0, // Would need to sum file sizes from GCS metadata
    };
  }
}
