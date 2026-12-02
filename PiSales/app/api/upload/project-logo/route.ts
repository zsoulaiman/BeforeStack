import { NextRequest, NextResponse } from 'next/server';
import { uploadProjectLogo } from '@/lib/gcs-storage';

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const orgName = searchParams.get('org_name');
    const projectName = searchParams.get('project_name');

    if (!userEmail || !orgName || !projectName) {
      return NextResponse.json({ error: 'user_email, org_name, and project_name are required' }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Validate file type - only PNG and JPG allowed
    const allowedTypes = ['image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json({ error: 'Invalid file type. Only PNG and JPG are allowed.' }, { status: 400 });
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: 'File too large. Maximum size is 5MB' }, { status: 400 });
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to GCS
    const result = await uploadProjectLogo(
      buffer,
      userEmail,
      orgName,
      projectName,
      file.type,
      file.name,
      'custom_platform'
    );

    if (!result.success) {
      return NextResponse.json({ error: result.error || 'Upload failed' }, { status: 500 });
    }

    console.log(`✅ Uploaded project logo for ${projectName}: ${result.url}`);

    return NextResponse.json({
      success: true,
      url: result.url,
      path: result.path
    });

  } catch (error) {
    console.error('Error uploading project logo:', error);
    return NextResponse.json({ error: 'Failed to upload logo' }, { status: 500 });
  }
}
