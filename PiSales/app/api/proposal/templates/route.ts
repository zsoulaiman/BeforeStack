import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { requireTenantAuth } from '@/lib/auth/middleware';
import { uploadTenantFile } from '@/lib/storage/gcs-storage';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

function getStoragePlatform(platform: string): 'platform' | 'enterprise' {
  return platform === 'enterprise_platform' ? 'enterprise' : 'platform';
}

 function normalizeMimeType(mimeType: string | null | undefined, filename: string): string {
   const raw = String(mimeType || '').trim().toLowerCase();
   const lowerName = String(filename || '').toLowerCase();

   if (lowerName.endsWith('.docx')) {
     return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
   }
   if (lowerName.endsWith('.pdf')) {
     return 'application/pdf';
   }

   return raw;
 }

export async function GET(request: NextRequest) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { tenantId } = auth;
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  try {
    const result = await db.query(
      `SELECT id, tenant_id, name, description, file_url, file_path, mime_type, file_size, created_by, created_at, updated_at
       FROM proposal_templates
       WHERE tenant_id = $1
       ORDER BY updated_at DESC, created_at DESC`,
      [tenantId]
    );

    return NextResponse.json({ templates: result.rows });
  } catch (error: any) {
    console.error('Error listing proposal templates:', error);
    return NextResponse.json({ error: 'Failed to list templates' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { user, tenantId } = auth;
  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const name = (formData.get('name') as string | null) || '';
    const description = (formData.get('description') as string | null) || null;

    if (!file) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }

    if (!name.trim()) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const allowed = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]);

     const mimeType = normalizeMimeType(file.type, file.name);

    if (!allowed.has(mimeType)) {
      return NextResponse.json({ error: 'Only PDF or DOCX templates are supported' }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const upload = await uploadTenantFile(
      buffer,
      file.name,
      mimeType,
      'proposal',
      { tenantId },
      getStoragePlatform(platform)
    );

    if (!upload.success) {
      return NextResponse.json({ error: upload.error || 'Upload failed' }, { status: 500 });
    }

    const result = await db.query(
      `INSERT INTO proposal_templates (
        tenant_id, name, description, file_url, file_path, mime_type, file_size, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, tenant_id, name, description, file_url, file_path, mime_type, file_size, created_by, created_at, updated_at`,
      [
        tenantId,
        name.trim(),
        description,
        upload.url,
        upload.path,
        upload.mimeType,
        upload.size,
        user.email,
      ]
    );

    return NextResponse.json({ template: result.rows[0] }, { status: 201 });
  } catch (error: any) {
    console.error('Error uploading proposal template:', error);
    return NextResponse.json({ error: error.message || 'Failed to upload template' }, { status: 500 });
  }
}
