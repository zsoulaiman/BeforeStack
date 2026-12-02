import { NextRequest, NextResponse } from 'next/server';
import { 
  uploadOrgLogo,
  deleteFile,
  renameFile,
  uploadSharedProjectFile,
  uploadSharedProjectImage,
  listSharedProjectFiles,
  listSharedProjectImages
} from '@/lib/gcs-storage';

// Allowed file types
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
const ALLOWED_FILE_TYPES = [
  'application/pdf', 
  'application/msword', 
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/rtf',
  'text/markdown'
];
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// POST /api/storage/upload - Upload a file
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    
    const file = formData.get('file') as File | null;
    const userEmail = formData.get('user_email') as string | null;
    const orgName = formData.get('org_name') as string | null;
    const projectName = formData.get('project_name') as string | null;
    const uploadType = formData.get('type') as string | null; // 'file', 'image', or 'logo'

    // Validation
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }
    if (!orgName) {
      return NextResponse.json({ error: 'org_name is required' }, { status: 400 });
    }
    if (!uploadType || !['file', 'image', 'logo'].includes(uploadType)) {
      return NextResponse.json({ error: 'type must be file, image, or logo' }, { status: 400 });
    }

    // Project name required for file/image uploads
    if ((uploadType === 'file' || uploadType === 'image') && !projectName) {
      return NextResponse.json({ error: 'project_name is required for file/image uploads' }, { status: 400 });
    }

    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File too large. Max size is 50MB' }, { status: 400 });
    }

    // Check file type
    const contentType = file.type;
    if (uploadType === 'image' || uploadType === 'logo') {
      if (!ALLOWED_IMAGE_TYPES.includes(contentType)) {
        return NextResponse.json({ 
          error: 'Invalid image type. Allowed: JPEG, PNG, GIF, WebP, SVG' 
        }, { status: 400 });
      }
    } else if (uploadType === 'file') {
      if (!ALLOWED_FILE_TYPES.includes(contentType)) {
        return NextResponse.json({ 
          error: 'Invalid file type. Allowed: PDF, DOC, DOCX' 
        }, { status: 400 });
      }
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload based on type - use shared storage for project files/images
    let result;
    if (uploadType === 'logo') {
      result = await uploadOrgLogo(buffer, userEmail, orgName, contentType, file.name);
    } else if (uploadType === 'image') {
      // Use shared storage so all project architects can see the files
      result = await uploadSharedProjectImage(buffer, orgName, projectName!, contentType, file.name);
    } else {
      // Use shared storage so all project architects can see the files
      result = await uploadSharedProjectFile(buffer, orgName, projectName!, contentType, file.name);
    }

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Upload failed' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      url: result.url,
      path: result.path,
      filename: file.name,
      size: file.size,
      contentType
    }, { status: 201 });

  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ 
      error: error instanceof Error ? error.message : 'Upload failed' 
    }, { status: 500 });
  }
}

// GET /api/storage/upload - List files
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const orgName = searchParams.get('org_name');
    const projectName = searchParams.get('project_name');
    const listType = searchParams.get('type'); // 'files' or 'images'

    if (!userEmail || !orgName || !projectName) {
      return NextResponse.json({ 
        error: 'user_email, org_name, and project_name are required' 
      }, { status: 400 });
    }

    // Use shared storage so all project architects can see the files
    let rawFiles;
    if (listType === 'images') {
      rawFiles = await listSharedProjectImages(orgName, projectName);
    } else {
      rawFiles = await listSharedProjectFiles(orgName, projectName);
    }

    // Normalize field names for frontend compatibility
    const files = rawFiles.map((f: any) => ({
      name: f.name,
      path: f.path,
      url: f.url,
      size: f.size,
      contentType: f.contentType,
      uploadedAt: f.createdAt || f.uploadedAt || new Date().toISOString(),
    }));

    return NextResponse.json({ files });
  } catch (error) {
    console.error('List files error:', error);
    return NextResponse.json({ error: 'Failed to list files' }, { status: 500 });
  }
}

// DELETE /api/storage/upload - Delete a file
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');

    if (!filePath) {
      return NextResponse.json({ error: 'path is required' }, { status: 400 });
    }

    const success = await deleteFile(filePath);
    
    if (!success) {
      return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete file error:', error);
    return NextResponse.json({ error: 'Failed to delete file' }, { status: 500 });
  }
}

// PATCH /api/storage/upload - Rename a file
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { old_path, new_name } = body;

    console.log('Rename request:', { old_path, new_name });

    if (!old_path || !new_name) {
      return NextResponse.json({ error: 'old_path and new_name are required' }, { status: 400 });
    }

    // Ensure the path doesn't start with https:// (use GCS path, not URL)
    let gcsPath = old_path;
    if (old_path.startsWith('https://storage.googleapis.com/')) {
      // Extract the path from the URL
      const urlParts = old_path.replace('https://storage.googleapis.com/', '').split('/');
      urlParts.shift(); // Remove bucket name
      gcsPath = urlParts.join('/');
    }

    console.log('GCS path for rename:', gcsPath);

    const result = await renameFile(gcsPath, new_name);
    
    if (!result.success) {
      console.error('Rename failed:', result.error);
      return NextResponse.json({ error: result.error || 'Rename failed' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      newPath: result.newPath,
      url: result.url
    });
  } catch (error) {
    console.error('Rename file error:', error);
    return NextResponse.json({ error: 'Failed to rename file' }, { status: 500 });
  }
}
