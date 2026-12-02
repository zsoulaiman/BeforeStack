/**
 * Google Cloud Storage Utility for Lumay
 * 
 * Bucket Structure:
 * custom_platform/
 *   {user_email}/
 *     images/              <- User's personal images
 *     files/               <- User's personal files
 *     orgs/
 *       {org_name}/
 *         {project_name}/
 *           files/         <- Project files (auto-created)
 *           images/        <- Project images (auto-created)
 */

import { Storage, Bucket } from '@google-cloud/storage';
import path from 'path';
import fs from 'fs';
import fsPromises from 'fs/promises';

// Configuration
const SERVICE_ACCOUNT_PATH = process.env.GCS_SERVICE_ACCOUNT_PATH || '/app/mistio-account.json';
const CUSTOM_PLATFORM_BUCKET = process.env.GCS_CUSTOM_BUCKET || 'custom_platform';
const ENTERPRISE_PLATFORM_BUCKET = process.env.GCS_ENTERPRISE_BUCKET || 'enterprise_platform';

// Local storage root (used when GCS is unavailable)
const LOCAL_STORAGE_ROOT = process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), 'uploads');

// Detect if GCS credentials are valid
let _gcsAvailable: boolean | null = null;
function isGcsAvailable(): boolean {
  if (_gcsAvailable !== null) return _gcsAvailable;
  try {
    const keyFilePath = fs.existsSync(SERVICE_ACCOUNT_PATH)
      ? SERVICE_ACCOUNT_PATH
      : path.join(process.cwd(), 'mistio-account.json');
    if (!fs.existsSync(keyFilePath)) {
      console.log('[Storage] No GCS key file found, using local filesystem storage');
      _gcsAvailable = false;
      return false;
    }
    const raw = fs.readFileSync(keyFilePath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed.private_key || !parsed.client_email) {
      console.log('[Storage] GCS key file missing private_key/client_email, using local filesystem storage');
      _gcsAvailable = false;
      return false;
    }
    _gcsAvailable = true;
    return true;
  } catch {
    console.log('[Storage] Failed to read GCS key file, using local filesystem storage');
    _gcsAvailable = false;
    return false;
  }
}

// Initialize storage client
let storage: Storage | null = null;
let customBucket: Bucket | null = null;
let enterpriseBucket: Bucket | null = null;

function getStorage(): Storage {
  if (!storage) {
    const keyFilePath = fs.existsSync(SERVICE_ACCOUNT_PATH) 
      ? SERVICE_ACCOUNT_PATH 
      : path.join(process.cwd(), 'mistio-account.json');
    
    if (!fs.existsSync(keyFilePath)) {
      throw new Error(`Service account file not found: ${keyFilePath}`);
    }

    storage = new Storage({
      keyFilename: keyFilePath,
      ...(process.env.GCP_PROJECT_ID ? { projectId: process.env.GCP_PROJECT_ID } : {}),
    });
  }
  return storage;
}

// =============================================================================
// Local Filesystem Storage Helpers
// =============================================================================

function getLocalPath(relativePath: string): string {
  return path.join(LOCAL_STORAGE_ROOT, relativePath);
}

async function ensureLocalDir(dirPath: string): Promise<void> {
  await fsPromises.mkdir(dirPath, { recursive: true });
}

async function localUploadFile(
  buffer: Buffer,
  destinationPath: string,
  contentType: string,
  originalFilename: string
): Promise<UploadResult> {
  try {
    const timestamp = Date.now();
    const ext = path.extname(originalFilename);
    const baseName = path.basename(originalFilename, ext);
    const sanitizedBaseName = baseName.toLowerCase().replace(/[^a-z0-9_-]/g, '_').replace(/_+/g, '_');
    const filename = `${sanitizedBaseName}_${timestamp}${ext}`;
    const fullRelPath = `${destinationPath}/${filename}`;
    const fullAbsPath = getLocalPath(fullRelPath);

    await ensureLocalDir(path.dirname(fullAbsPath));
    await fsPromises.writeFile(fullAbsPath, buffer);

    // Write metadata sidecar
    const metaPath = fullAbsPath + '.meta.json';
    await fsPromises.writeFile(metaPath, JSON.stringify({
      originalFilename,
      contentType,
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    }));

    const url = `/api/storage/serve?path=${encodeURIComponent(fullRelPath)}`;
    console.log(`[LocalStorage] ✅ Uploaded: ${fullRelPath}`);
    return { success: true, url, path: fullRelPath };
  } catch (error) {
    console.error('[LocalStorage] Upload error:', error);
    return {
      success: false,
      url: '',
      path: '',
      error: error instanceof Error ? error.message : 'Local upload failed',
    };
  }
}

async function localListFiles(folderPath: string): Promise<FileInfo[]> {
  try {
    const absDir = getLocalPath(folderPath);
    if (!fs.existsSync(absDir)) return [];
    const entries = await fsPromises.readdir(absDir);
    const results: FileInfo[] = [];
    for (const entry of entries) {
      if (entry.startsWith('.') || entry.endsWith('.meta.json')) continue;
      const absFile = path.join(absDir, entry);
      const stat = await fsPromises.stat(absFile);
      if (!stat.isFile()) continue;
      const relPath = `${folderPath}/${entry}`;
      // Try to read metadata sidecar
      let contentType = 'application/octet-stream';
      let createdAt = stat.birthtime.toISOString();
      try {
        const meta = JSON.parse(await fsPromises.readFile(absFile + '.meta.json', 'utf-8'));
        contentType = meta.contentType || contentType;
        createdAt = meta.uploadedAt || createdAt;
      } catch {}
      results.push({
        name: entry,
        path: relPath,
        url: `/api/storage/serve?path=${encodeURIComponent(relPath)}`,
        size: stat.size,
        contentType,
        createdAt,
      });
    }
    return results;
  } catch (error) {
    console.error('[LocalStorage] List error:', error);
    return [];
  }
}

async function localDeleteFile(filePath: string): Promise<boolean> {
  try {
    const absPath = getLocalPath(filePath);
    await fsPromises.unlink(absPath);
    // Also remove metadata sidecar if exists
    try { await fsPromises.unlink(absPath + '.meta.json'); } catch {}
    console.log(`[LocalStorage] ✅ Deleted: ${filePath}`);
    return true;
  } catch (error) {
    console.error('[LocalStorage] Delete error:', error);
    return false;
  }
}

async function localRenameFile(
  oldPath: string,
  newName: string
): Promise<{ success: boolean; newPath?: string; url?: string; error?: string }> {
  try {
    const absOld = getLocalPath(oldPath);
    const dirPath = path.dirname(oldPath);
    const newRelPath = `${dirPath}/${newName}`;
    const absNew = getLocalPath(newRelPath);
    await fsPromises.rename(absOld, absNew);
    // Rename metadata sidecar if exists
    try { await fsPromises.rename(absOld + '.meta.json', absNew + '.meta.json'); } catch {}
    console.log(`[LocalStorage] ✅ Renamed: ${oldPath} -> ${newRelPath}`);
    return {
      success: true,
      newPath: newRelPath,
      url: `/api/storage/serve?path=${encodeURIComponent(newRelPath)}`,
    };
  } catch (error) {
    console.error('[LocalStorage] Rename error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Rename failed',
    };
  }
}

export type PlatformType = 'custom_platform' | 'enterprise_platform';

function getBucket(platform: PlatformType = 'custom_platform'): Bucket {
  if (platform === 'enterprise_platform') {
    if (!enterpriseBucket) {
      enterpriseBucket = getStorage().bucket(ENTERPRISE_PLATFORM_BUCKET);
    }
    return enterpriseBucket;
  } else {
    if (!customBucket) {
      customBucket = getStorage().bucket(CUSTOM_PLATFORM_BUCKET);
    }
    return customBucket;
  }
}

function getBucketName(platform: PlatformType = 'custom_platform'): string {
  return platform === 'enterprise_platform' ? ENTERPRISE_PLATFORM_BUCKET : CUSTOM_PLATFORM_BUCKET;
}

// =============================================================================
// Path Helpers
// =============================================================================

function sanitizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function sanitizeEmail(email: string): string {
  return email
    .toLowerCase()
    .replace('@', '_at_')
    .replace(/\./g, '_');
}

// User base path: {user_email}/
export function getUserBasePath(userEmail: string, _platform: PlatformType = 'custom_platform'): string {
  return sanitizeEmail(userEmail);
}

// =============================================================================
// Tenant-Based Path Helpers (New Multi-Tenancy Support)
// =============================================================================

// Tenant base path: tenants/{tenant_id}/
export function getTenantBasePath(tenantId: string, _platform: PlatformType = 'custom_platform'): string {
  return `tenants/${tenantId}`;
}

// Tenant org path: tenants/{tenant_id}/orgs/{org_id}/
export function getTenantOrgPath(tenantId: string, orgId: number | string, platform: PlatformType = 'custom_platform'): string {
  return `${getTenantBasePath(tenantId, platform)}/orgs/${orgId}`;
}

// Tenant project path: tenants/{tenant_id}/orgs/{org_id}/projects/{project_id}/
export function getTenantProjectPath(tenantId: string, orgId: number | string, projectId: number | string, platform: PlatformType = 'custom_platform'): string {
  return `${getTenantOrgPath(tenantId, orgId, platform)}/projects/${projectId}`;
}

// Tenant project files: tenants/{tenant_id}/orgs/{org_id}/projects/{project_id}/files/
export function getTenantFilesPath(tenantId: string, orgId: number | string, projectId: number | string, platform: PlatformType = 'custom_platform'): string {
  return `${getTenantProjectPath(tenantId, orgId, projectId, platform)}/files`;
}

// Tenant project images: tenants/{tenant_id}/orgs/{org_id}/projects/{project_id}/images/
export function getTenantImagesPath(tenantId: string, orgId: number | string, projectId: number | string, platform: PlatformType = 'custom_platform'): string {
  return `${getTenantProjectPath(tenantId, orgId, projectId, platform)}/images`;
}

// User images: {user_email}/images/
export function getUserImagesPath(userEmail: string, platform: PlatformType = 'custom_platform'): string {
  return `${getUserBasePath(userEmail, platform)}/images`;
}

// User files: {user_email}/files/
export function getUserFilesPath(userEmail: string, platform: PlatformType = 'custom_platform'): string {
  return `${getUserBasePath(userEmail, platform)}/files`;
}

// Org path: {user_email}/orgs/{org_name}/
export function getOrgPath(userEmail: string, orgName: string, platform: PlatformType = 'custom_platform'): string {
  const userPath = getUserBasePath(userEmail, platform);
  const sanitizedOrg = sanitizeName(orgName);
  return `${userPath}/orgs/${sanitizedOrg}`;
}

// Project path: {user_email}/orgs/{org_name}/{project_name}/
export function getProjectPath(userEmail: string, orgName: string, projectName: string, platform: PlatformType = 'custom_platform'): string {
  const orgPath = getOrgPath(userEmail, orgName, platform);
  const sanitizedProject = sanitizeName(projectName);
  return `${orgPath}/${sanitizedProject}`;
}

// Project files: {user_email}/orgs/{org_name}/{project_name}/files/
export function getFilesPath(userEmail: string, orgName: string, projectName: string, platform: PlatformType = 'custom_platform'): string {
  return `${getProjectPath(userEmail, orgName, projectName, platform)}/files`;
}

// Project images: {user_email}/orgs/{org_name}/{project_name}/images/
export function getImagesPath(userEmail: string, orgName: string, projectName: string, platform: PlatformType = 'custom_platform'): string {
  return `${getProjectPath(userEmail, orgName, projectName, platform)}/images`;
}

// =============================================================================
// Shared Project Storage (accessible by all project architects)
// =============================================================================

// Shared project path: shared/{org_name}/{project_name}/
export function getSharedProjectPath(orgName: string, projectName: string, _platform: PlatformType = 'custom_platform'): string {
  const sanitizedOrg = sanitizeName(orgName);
  const sanitizedProject = sanitizeName(projectName);
  return `shared/${sanitizedOrg}/${sanitizedProject}`;
}

// Shared project files: shared/{org_name}/{project_name}/files/
export function getSharedFilesPath(orgName: string, projectName: string, platform: PlatformType = 'custom_platform'): string {
  return `${getSharedProjectPath(orgName, projectName, platform)}/files`;
}

// Shared project images: shared/{org_name}/{project_name}/images/
export function getSharedImagesPath(orgName: string, projectName: string, platform: PlatformType = 'custom_platform'): string {
  return `${getSharedProjectPath(orgName, projectName, platform)}/images`;
}

// =============================================================================
// Bucket Operations
// =============================================================================

export async function ensureBucketExists(platform: PlatformType = 'custom_platform'): Promise<boolean> {
  if (!isGcsAvailable()) {
    // Local mode: ensure local storage root exists
    try { await ensureLocalDir(LOCAL_STORAGE_ROOT); return true; } catch { return false; }
  }
  try {
    const bucket = getBucket(platform);
    const bucketName = getBucketName(platform);
    const [exists] = await bucket.exists();
    if (!exists) {
      console.log(`Creating bucket: ${bucketName}`);
      await getStorage().createBucket(bucketName, {
        location: 'europe-west1',
        storageClass: 'STANDARD',
        uniformBucketLevelAccess: { enabled: true }
      });
      console.log(`✅ Bucket created: ${bucketName}`);
    }
    return true;
  } catch (error) {
    console.error('Error ensuring bucket exists:', error);
    return false;
  }
}

// =============================================================================
// Folder Creation (GCS uses .keep files as placeholders)
// =============================================================================

async function createPlaceholder(folderPath: string, platform: PlatformType = 'custom_platform'): Promise<boolean> {
  try {
    const placeholderPath = `${folderPath}/.keep`;
    console.log(`Creating placeholder at: ${placeholderPath}`);
    const file = getBucket(platform).file(placeholderPath);
    await file.save('', { contentType: 'text/plain' });
    console.log(`✅ Placeholder created: ${placeholderPath}`);
    return true;
  } catch (error) {
    console.error(`❌ Error creating placeholder for ${folderPath}:`, error);
    return false;
  }
}

/**
 * Create user folder with images and files subfolders
 * Path: {user_email}/images/ and {user_email}/files/
 */
export async function createUserFolder(
  userEmail: string, 
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; path: string; imagesPath: string; filesPath: string }> {
  try {
    await ensureBucketExists(platform);
    
    const userPath = getUserBasePath(userEmail, platform);
    const imagesPath = getUserImagesPath(userEmail, platform);
    const filesPath = getUserFilesPath(userEmail, platform);
    
    await createPlaceholder(userPath, platform);
    await createPlaceholder(imagesPath, platform);
    await createPlaceholder(filesPath, platform);
    
    console.log(`✅ Created user folder: ${userPath} with /images and /files`);
    
    return { success: true, path: userPath, imagesPath, filesPath };
  } catch (error) {
    console.error('Error creating user folder:', error);
    return { success: false, path: '', imagesPath: '', filesPath: '' };
  }
}

/**
 * Create organization folder
 * Path: {user_email}/orgs/{org_name}/
 */
export async function createOrgFolder(
  userEmail: string,
  orgName: string,
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; path: string }> {
  try {
    await ensureBucketExists(platform);
    const orgPath = getOrgPath(userEmail, orgName, platform);
    await createPlaceholder(orgPath, platform);
    console.log(`✅ Created org folder: ${orgPath}`);
    return { success: true, path: orgPath };
  } catch (error) {
    console.error('Error creating org folder:', error);
    return { success: false, path: '' };
  }
}

/**
 * Create tenant organization folder (multi-tenancy)
 * Path: tenants/{tenant_id}/orgs/{org_id}/
 */
export async function createTenantOrgFolder(
  tenantId: string,
  orgId: number | string,
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; path: string }> {
  try {
    await ensureBucketExists(platform);
    const orgPath = getTenantOrgPath(tenantId, orgId, platform);
    await createPlaceholder(orgPath, platform);
    console.log(`✅ Created tenant org folder: ${orgPath}`);
    return { success: true, path: orgPath };
  } catch (error) {
    console.error('Error creating tenant org folder:', error);
    return { success: false, path: '' };
  }
}

/**
 * Create tenant project folders with files/ and images/ subfolders (multi-tenancy)
 * Path: tenants/{tenant_id}/orgs/{org_id}/projects/{project_id}/files/
 *       tenants/{tenant_id}/orgs/{org_id}/projects/{project_id}/images/
 */
export async function createTenantProjectFolders(
  tenantId: string,
  orgId: number | string,
  projectId: number | string,
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; filesPath: string; imagesPath: string }> {
  try {
    await ensureBucketExists(platform);
    
    const projectPath = getTenantProjectPath(tenantId, orgId, projectId, platform);
    const filesPath = `${projectPath}/files`;
    const imagesPath = `${projectPath}/images`;
    
    await createPlaceholder(filesPath, platform);
    await createPlaceholder(imagesPath, platform);
    
    console.log(`✅ Created tenant project folders: ${projectPath}`);
    return { success: true, filesPath, imagesPath };
  } catch (error) {
    console.error('Error creating tenant project folders:', error);
    return { success: false, filesPath: '', imagesPath: '' };
  }
}

/**
 * Create project folders with files/ and images/ subfolders
 * Path: {user_email}/orgs/{org_name}/{project_name}/files/
 *       {user_email}/orgs/{org_name}/{project_name}/images/
 */
export async function createProjectFolders(
  userEmail: string,
  orgName: string, 
  projectName: string,
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; filesPath: string; imagesPath: string; error?: string }> {
  console.log('========================================');
  console.log('createProjectFolders called with:');
  console.log('  userEmail:', userEmail);
  console.log('  orgName:', orgName);
  console.log('  projectName:', projectName);
  console.log('  platform:', platform);
  console.log('========================================');
  
  try {
    await ensureBucketExists(platform);
    
    const projectPath = getProjectPath(userEmail, orgName, projectName, platform);
    const filesPath = `${projectPath}/files`;
    const imagesPath = `${projectPath}/images`;
    
    console.log('Calculated paths:');
    console.log('  projectPath:', projectPath);
    console.log('  filesPath:', filesPath);
    console.log('  imagesPath:', imagesPath);
    
    // Create the files folder
    const filesCreated = await createPlaceholder(filesPath, platform);
    if (!filesCreated) {
      throw new Error(`Failed to create files folder at ${filesPath}`);
    }
    
    // Create the images folder
    const imagesCreated = await createPlaceholder(imagesPath, platform);
    if (!imagesCreated) {
      throw new Error(`Failed to create images folder at ${imagesPath}`);
    }
    
    console.log(`✅ SUCCESS: Created project folders for "${projectName}"`);
    console.log(`   Files:  ${filesPath}`);
    console.log(`   Images: ${imagesPath}`);
    
    return { success: true, filesPath, imagesPath };
  } catch (error) {
    console.error('❌ ERROR in createProjectFolders:', error);
    return { success: false, filesPath: '', imagesPath: '' };
  }
}

// =============================================================================
// File Upload Operations
// =============================================================================

export interface UploadResult {
  success: boolean;
  url: string;
  path: string;
  error?: string;
}

export async function uploadFile(
  buffer: Buffer,
  destinationPath: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  // Use local filesystem when GCS is unavailable
  if (!isGcsAvailable()) {
    return localUploadFile(buffer, destinationPath, contentType, originalFilename);
  }
  try {
    await ensureBucketExists(platform);
    
    const timestamp = Date.now();
    const ext = path.extname(originalFilename);
    const baseName = path.basename(originalFilename, ext);
    const sanitizedName = sanitizeName(baseName);
    const filename = `${sanitizedName}_${timestamp}${ext}`;
    const fullPath = `${destinationPath}/${filename}`;
    
    const file = getBucket(platform).file(fullPath);
    
    await file.save(buffer, {
      contentType,
      metadata: {
        originalFilename,
        uploadedAt: new Date().toISOString()
      }
    });
    
    // Generate a long-lived signed URL (7 days) since bucket has uniform access
    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
    });
    
    console.log(`✅ Uploaded file: ${fullPath}`);
    return { success: true, url: signedUrl, path: fullPath };
  } catch (error) {
    console.error('Error uploading file:', error);
    return { 
      success: false, 
      url: '', 
      path: '', 
      error: error instanceof Error ? error.message : 'Upload failed' 
    };
  }
}

// User file uploads
export async function uploadUserFile(
  buffer: Buffer,
  userEmail: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const filesPath = getUserFilesPath(userEmail, platform);
  return uploadFile(buffer, filesPath, contentType, originalFilename, platform);
}

export async function uploadUserImage(
  buffer: Buffer,
  userEmail: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const imagesPath = getUserImagesPath(userEmail, platform);
  return uploadFile(buffer, imagesPath, contentType, originalFilename, platform);
}

// Project file uploads
export async function uploadProjectFile(
  buffer: Buffer,
  userEmail: string,
  orgName: string,
  projectName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const filesPath = getFilesPath(userEmail, orgName, projectName, platform);
  return uploadFile(buffer, filesPath, contentType, originalFilename, platform);
}

export async function uploadProjectImage(
  buffer: Buffer,
  userEmail: string,
  orgName: string,
  projectName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const imagesPath = getImagesPath(userEmail, orgName, projectName, platform);
  return uploadFile(buffer, imagesPath, contentType, originalFilename, platform);
}

// =============================================================================
// Shared Project Upload Functions (accessible by all project architects)
// =============================================================================

export async function uploadSharedProjectFile(
  buffer: Buffer,
  orgName: string,
  projectName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const filesPath = getSharedFilesPath(orgName, projectName, platform);
  return uploadFile(buffer, filesPath, contentType, originalFilename, platform);
}

export async function uploadSharedProjectImage(
  buffer: Buffer,
  orgName: string,
  projectName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const imagesPath = getSharedImagesPath(orgName, projectName, platform);
  return uploadFile(buffer, imagesPath, contentType, originalFilename, platform);
}

export async function listSharedProjectFiles(
  orgName: string,
  projectName: string,
  platform: PlatformType = 'custom_platform'
): Promise<FileInfo[]> {
  return listFiles(getSharedFilesPath(orgName, projectName, platform), platform);
}

export async function listSharedProjectImages(
  orgName: string,
  projectName: string,
  platform: PlatformType = 'custom_platform'
): Promise<FileInfo[]> {
  return listFiles(getSharedImagesPath(orgName, projectName, platform), platform);
}

// Org logo upload
export async function uploadOrgLogo(
  buffer: Buffer,
  userEmail: string,
  orgName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const orgPath = getOrgPath(userEmail, orgName, platform);
  return uploadFile(buffer, orgPath, contentType, originalFilename, platform);
}

// Project logo upload
export async function uploadProjectLogo(
  buffer: Buffer,
  userEmail: string,
  orgName: string,
  projectName: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  const projectPath = getProjectPath(userEmail, orgName, projectName, platform);
  return uploadFile(buffer, projectPath, contentType, originalFilename, platform);
}

// User profile picture upload
export async function uploadUserProfilePicture(
  buffer: Buffer,
  userEmail: string,
  contentType: string,
  originalFilename: string,
  platform: PlatformType = 'custom_platform'
): Promise<UploadResult> {
  // Store profile pictures in user's root folder: {user_email}/profile/
  const userPath = `${sanitizeEmail(userEmail)}/profile`;
  return uploadFile(buffer, userPath, contentType, originalFilename, platform);
}

// =============================================================================
// File List & Delete Operations
// =============================================================================

export interface FileInfo {
  name: string;
  path: string;
  url: string;
  size: number;
  contentType: string;
  createdAt: string;
}

export async function listFiles(folderPath: string, platform: PlatformType = 'custom_platform'): Promise<FileInfo[]> {
  if (!isGcsAvailable()) {
    return localListFiles(folderPath);
  }
  try {
    const bucketName = getBucketName(platform);
    const [files] = await getBucket(platform).getFiles({ prefix: folderPath });
    
    return files
      .filter(file => !file.name.endsWith('/.keep'))
      .map(file => ({
        name: path.basename(file.name),
        path: file.name,
        url: `https://storage.googleapis.com/${bucketName}/${file.name}`,
        size: Number.parseInt(file.metadata.size as string) || 0,
        contentType: file.metadata.contentType as string || 'application/octet-stream',
        createdAt: file.metadata.timeCreated as string || ''
      }));
  } catch (error) {
    console.error('Error listing files:', error);
    return [];
  }
}

export async function listUserFiles(userEmail: string, platform: PlatformType = 'custom_platform'): Promise<FileInfo[]> {
  return listFiles(getUserFilesPath(userEmail, platform), platform);
}

export async function listUserImages(userEmail: string, platform: PlatformType = 'custom_platform'): Promise<FileInfo[]> {
  return listFiles(getUserImagesPath(userEmail, platform), platform);
}

export async function listProjectFiles(
  userEmail: string,
  orgName: string,
  projectName: string,
  platform: PlatformType = 'custom_platform'
): Promise<FileInfo[]> {
  return listFiles(getFilesPath(userEmail, orgName, projectName, platform), platform);
}

export async function listProjectImages(
  userEmail: string,
  orgName: string,
  projectName: string,
  platform: PlatformType = 'custom_platform'
): Promise<FileInfo[]> {
  return listFiles(getImagesPath(userEmail, orgName, projectName, platform), platform);
}

export async function deleteFile(filePath: string, platform: PlatformType = 'custom_platform'): Promise<boolean> {
  if (!isGcsAvailable()) {
    return localDeleteFile(filePath);
  }
  try {
    await getBucket(platform).file(filePath).delete();
    console.log(`✅ Deleted file: ${filePath}`);
    return true;
  } catch (error) {
    console.error('Error deleting file:', error);
    return false;
  }
}

export async function deleteFolder(folderPath: string, platform: PlatformType = 'custom_platform'): Promise<boolean> {
  try {
    await getBucket(platform).deleteFiles({ prefix: folderPath });
    console.log(`✅ Deleted folder: ${folderPath}`);
    return true;
  } catch (error) {
    console.error('Error deleting folder:', error);
    return false;
  }
}

export async function renameFile(
  oldPath: string, 
  newName: string, 
  platform: PlatformType = 'custom_platform'
): Promise<{ success: boolean; newPath?: string; url?: string; error?: string }> {
  if (!isGcsAvailable()) {
    return localRenameFile(oldPath, newName);
  }
  try {
    const bucket = getBucket(platform);
    const oldFile = bucket.file(oldPath);
    
    // Get the directory path
    const dirPath = oldPath.substring(0, oldPath.lastIndexOf('/') + 1);
    const newPath = dirPath + newName;
    
    // Copy to new location
    await oldFile.copy(bucket.file(newPath));
    
    // Delete old file
    await oldFile.delete();
    
    const bucketName = getBucketName(platform);
    console.log(`✅ Renamed file: ${oldPath} -> ${newPath}`);
    return { 
      success: true, 
      newPath, 
      url: `https://storage.googleapis.com/${bucketName}/${newPath}` 
    };
  } catch (error) {
    console.error('Error renaming file:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Rename failed' 
    };
  }
}

// =============================================================================
// Signed URLs
// =============================================================================

export async function getSignedUrl(
  filePath: string, 
  expiresInMinutes: number = 60,
  platform: PlatformType = 'custom_platform'
): Promise<string | null> {
  try {
    const [url] = await getBucket(platform).file(filePath).getSignedUrl({
      action: 'read',
      expires: Date.now() + expiresInMinutes * 60 * 1000
    });
    return url;
  } catch (error) {
    console.error('Error generating signed URL:', error);
    return null;
  }
}