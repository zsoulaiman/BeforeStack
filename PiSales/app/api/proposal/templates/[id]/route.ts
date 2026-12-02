import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { requireTenantAuth } from '@/lib/auth/middleware';
import { deleteTenantFile } from '@/lib/storage/gcs-storage';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

function getStoragePlatform(platform: string): 'platform' | 'enterprise' {
  return platform === 'enterprise_platform' ? 'enterprise' : 'platform';
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTenantAuth(request);
  if (auth instanceof NextResponse) return auth;

  const { tenantId } = auth;
  const { id } = await params;

  const { searchParams } = new URL(request.url);
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  try {
    const existing = await db.query(
      'SELECT id, tenant_id, file_path FROM proposal_templates WHERE id = $1 AND tenant_id = $2',
      [id, tenantId]
    );

    if (existing.rows.length === 0) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const filePath = String(existing.rows[0].file_path || '');

    if (filePath) {
      const del = await deleteTenantFile(filePath, tenantId, getStoragePlatform(platform));
      if (!del.success) {
        return NextResponse.json({ error: del.error || 'Failed to delete template file' }, { status: 500 });
      }
    }

    await db.query('DELETE FROM proposal_templates WHERE id = $1 AND tenant_id = $2', [id, tenantId]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error deleting proposal template:', error);
    return NextResponse.json({ error: 'Failed to delete template' }, { status: 500 });
  }
}
