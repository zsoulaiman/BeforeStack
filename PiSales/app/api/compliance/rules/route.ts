/**
 * Compliance Rules API Routes
 * GET /api/compliance/rules - List compliance rules
 * POST /api/compliance/rules - Create compliance rule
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

// GET - List compliance rules
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const category = url.searchParams.get('category');
  const active = url.searchParams.get('active');
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      let query = `
        SELECT cr.*, u.name as created_by_name
        FROM compliance_rules cr
        INNER JOIN users u ON cr.created_by = u.id
        WHERE cr.tenant_id = $1
      `;
      const values: any[] = [tenantId];
      let paramIndex = 2;

      if (category) {
        query += ` AND cr.category = $${paramIndex++}`;
        values.push(category);
      }

      if (active !== null && active !== undefined) {
        query += ` AND cr.active = $${paramIndex++}`;
        values.push(active === 'true');
      }

      query += ` ORDER BY cr.order_index, cr.severity DESC, cr.name`;

      const result = await client.query(query, values);

      // Get categories
      const categoriesResult = await client.query(
        `SELECT DISTINCT category, COUNT(*) as count 
         FROM compliance_rules 
         WHERE tenant_id = $1 AND category IS NOT NULL
         GROUP BY category ORDER BY count DESC`,
        [tenantId]
      );

      return NextResponse.json({
        rules: result.rows,
        categories: categoriesResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing compliance rules:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create compliance rule
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      name, 
      description,
      rule_type,
      rule_config,
      severity = 'warning',
      category,
      applies_to = []
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!name || !rule_type || !rule_config) {
      return NextResponse.json({ error: 'name, rule_type, and rule_config are required' }, { status: 400 });
    }

    const validTypes = ['keyword', 'regex', 'length', 'required', 'ai', 'custom'];
    if (!validTypes.includes(rule_type)) {
      return NextResponse.json({ error: 'Invalid rule_type' }, { status: 400 });
    }

    const validSeverities = ['info', 'warning', 'error', 'block'];
    if (!validSeverities.includes(severity)) {
      return NextResponse.json({ error: 'Invalid severity' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const userId = userResult.rows[0].id;

      // Get next order index
      const orderResult = await client.query(
        `SELECT COALESCE(MAX(order_index), 0) + 1 as next_index 
         FROM compliance_rules WHERE tenant_id = $1`,
        [tenant_id]
      );
      const orderIndex = orderResult.rows[0].next_index;

      // Create rule
      const result = await client.query(
        `INSERT INTO compliance_rules 
         (tenant_id, name, description, rule_type, rule_config, severity, category, applies_to, order_index, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [tenant_id, name, description, rule_type, JSON.stringify(rule_config), severity, category, applies_to, orderIndex, userId]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating compliance rule:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
