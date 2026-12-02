/**
 * Knowledge Bank Categories API
 * GET /api/knowledge-bank/categories - List categories with counts
 * POST /api/knowledge-bank/categories - Create category
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - List categories with entry counts
export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  if (!auth.tenantId || auth.tenantId !== tenantId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const client = await platformPool.connect();

    try {
      // Get categories with entry counts
      const result = await client.query(
        `SELECT 
           kc.*,
           COALESCE(counts.entry_count, 0)::INTEGER as entry_count
         FROM knowledge_categories kc
         LEFT JOIN (
           SELECT category, COUNT(*) as entry_count
           FROM knowledge_bank
           WHERE tenant_id = $1
           GROUP BY category
         ) counts ON kc.name = counts.category
         WHERE kc.tenant_id = $1
         ORDER BY kc.order_index, kc.name`,
        [tenantId]
      );

      // Build hierarchical structure
      const categories = result.rows;
      const rootCategories = categories.filter(c => !c.parent_id);
      
      const buildTree = (parentId: number | null): any[] => {
        return categories
          .filter(c => c.parent_id === parentId)
          .map(c => ({
            ...c,
            children: buildTree(c.id),
          }));
      };

      return NextResponse.json({
        categories: rootCategories.map(c => ({
          ...c,
          children: buildTree(c.id),
        })),
        flat: categories,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing categories:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create category
export async function POST(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { tenant_id, name, description, parent_id, color, icon, order_index } = body;

    if (!tenant_id || !name) {
      return NextResponse.json({ error: 'tenant_id and name are required' }, { status: 400 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const client = await platformPool.connect();

    try {
      const result = await client.query(
        `INSERT INTO knowledge_categories 
         (tenant_id, name, description, parent_id, color, icon, order_index)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [tenant_id, name, description, parent_id, color || '#6A5ACD', icon, order_index || 0]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating category:', error);
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Category already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
