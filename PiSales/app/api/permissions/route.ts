/**
 * Permissions API Routes
 * GET /api/permissions - List all available permissions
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

// GET - List all permissions
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const category = url.searchParams.get('category');
    const resource = url.searchParams.get('resource');

    const client = await platformPool.connect();
    
    try {
      let query = `SELECT * FROM permissions`;
      const conditions: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (category) {
        conditions.push(`category = $${paramIndex++}`);
        values.push(category);
      }

      if (resource) {
        conditions.push(`resource = $${paramIndex++}`);
        values.push(resource);
      }

      if (conditions.length > 0) {
        query += ` WHERE ${conditions.join(' AND ')}`;
      }

      query += ` ORDER BY category, resource, action`;

      const result = await client.query(query, values);

      // Group by category for easier UI consumption
      const grouped = result.rows.reduce((acc: any, perm: any) => {
        if (!acc[perm.category]) {
          acc[perm.category] = [];
        }
        acc[perm.category].push(perm);
        return acc;
      }, {});

      return NextResponse.json({
        permissions: result.rows,
        grouped,
        categories: Object.keys(grouped),
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing permissions:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
