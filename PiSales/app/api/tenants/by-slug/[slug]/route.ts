/**
 * Get Tenant by Slug API Route
 * GET /api/tenants/by-slug/:slug - Get tenant by slug
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  try {
    const client = await platformPool.connect();
    
    try {
      const result = await client.query(
        `SELECT id, name, slug, settings, logo_url, domain, subscription_tier, status
         FROM tenants
         WHERE slug = $1 AND status = 'active'`,
        [slug]
      );

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
      }

      return NextResponse.json(result.rows[0]);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting tenant by slug:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
