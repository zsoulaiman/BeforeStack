/**
 * My Tenants API Route
 * GET /api/tenants/my-tenants - Get all tenants for current user
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json([]);
      }

      const userId = userResult.rows[0].id;

      // Get user's tenants
      const result = await client.query(
        `SELECT t.id as tenant_id, t.name as tenant_name, t.slug as tenant_slug, 
                t.logo_url, t.subscription_tier, t.status as tenant_status,
                tu.role, tu.joined_at, tu.status as membership_status,
                (SELECT COUNT(*) FROM tenant_users WHERE tenant_id = t.id AND status = 'active') as user_count
         FROM tenants t
         INNER JOIN tenant_users tu ON t.id = tu.tenant_id
         WHERE tu.user_id = $1 AND tu.status = 'active' AND t.status = 'active'
         ORDER BY tu.joined_at DESC`,
        [userId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error getting user tenants:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
