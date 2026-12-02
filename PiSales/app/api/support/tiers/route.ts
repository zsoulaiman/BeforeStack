/**
 * Support Tiers API Routes
 * GET /api/support/tiers - List support tiers
 * POST /api/support/tiers - Create custom support tier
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

// GET - List support tiers
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const includeSystem = url.searchParams.get('include_system') !== 'false';
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      let query = `
        SELECT st.*,
               (SELECT COUNT(*) FROM customer_support_assignments WHERE support_tier_id = st.id) as customer_count
        FROM support_tiers st
        WHERE st.active = TRUE
      `;
      const values: any[] = [];
      let paramIndex = 1;

      if (tenantId) {
        if (includeSystem) {
          query += ` AND (st.tenant_id IS NULL OR st.tenant_id = $${paramIndex++})`;
        } else {
          query += ` AND st.tenant_id = $${paramIndex++}`;
        }
        values.push(tenantId);
      } else if (includeSystem) {
        query += ` AND st.tenant_id IS NULL`;
      }

      query += ` ORDER BY st.priority_level DESC, st.price`;

      const result = await client.query(query, values);

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing support tiers:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create custom support tier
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
      priority_level = 0,
      response_time_hours = 48,
      resolution_time_hours = 168,
      features = {},
      price = 0,
      currency = 'USD',
      billing_period = 'monthly'
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!name) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Create tier
      const result = await client.query(
        `INSERT INTO support_tiers 
         (tenant_id, name, description, priority_level, response_time_hours, resolution_time_hours, 
          features, price, currency, billing_period, is_default, is_system)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE, FALSE)
         RETURNING *`,
        [
          tenant_id, name, description, priority_level, response_time_hours, resolution_time_hours,
          JSON.stringify(features), price, currency, billing_period
        ]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating support tier:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
