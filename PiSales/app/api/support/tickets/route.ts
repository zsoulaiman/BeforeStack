/**
 * Support Tickets API Routes
 * GET /api/support/tickets - List support tickets
 * POST /api/support/tickets - Create support ticket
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

// GET - List support tickets
export async function GET(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');
  const status = url.searchParams.get('status');
  const priority = url.searchParams.get('priority');
  const assignedTo = url.searchParams.get('assigned_to');
  const limit = Number.parseInt(url.searchParams.get('limit') || '50');
  const offset = Number.parseInt(url.searchParams.get('offset') || '0');
  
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
        SELECT t.*, 
               creator.name as created_by_name, creator.email as created_by_email,
               assignee.name as assigned_to_name,
               o.name as organization_name,
               st.name as tier_name,
               (SELECT COUNT(*) FROM ticket_comments WHERE ticket_id = t.id AND is_internal = FALSE) as comment_count
        FROM support_tickets t
        INNER JOIN users creator ON t.created_by = creator.id
        LEFT JOIN users assignee ON t.assigned_to = assignee.id
        LEFT JOIN organizations o ON t.organization_id = o.id
        LEFT JOIN support_tiers st ON t.tier_id = st.id
        WHERE t.tenant_id = $1
      `;
      const values: any[] = [tenantId];
      let paramIndex = 2;

      if (status) {
        query += ` AND t.status = $${paramIndex++}`;
        values.push(status);
      }

      if (priority) {
        query += ` AND t.priority = $${paramIndex++}`;
        values.push(priority);
      }

      if (assignedTo) {
        query += ` AND t.assigned_to = $${paramIndex++}`;
        values.push(assignedTo);
      }

      // Get total count
      const countResult = await client.query(
        `SELECT COUNT(*) FROM (${query}) as filtered`,
        values
      );
      const total = Number.parseInt(countResult.rows[0].count);

      // Add pagination
      query += ` ORDER BY 
        CASE t.priority 
          WHEN 'critical' THEN 1 
          WHEN 'high' THEN 2 
          WHEN 'medium' THEN 3 
          WHEN 'low' THEN 4 
        END,
        t.created_at DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
      values.push(limit, offset);

      const result = await client.query(query, values);

      // Get status counts
      const statusResult = await client.query(
        `SELECT status, COUNT(*) as count 
         FROM support_tickets 
         WHERE tenant_id = $1
         GROUP BY status`,
        [tenantId]
      );

      // Get priority counts
      const priorityResult = await client.query(
        `SELECT priority, COUNT(*) as count 
         FROM support_tickets 
         WHERE tenant_id = $1 AND status NOT IN ('resolved', 'closed', 'cancelled')
         GROUP BY priority`,
        [tenantId]
      );

      return NextResponse.json({
        tickets: result.rows,
        total,
        limit,
        offset,
        status_counts: statusResult.rows,
        priority_counts: priorityResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing support tickets:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// POST - Create support ticket
export async function POST(request: NextRequest) {
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { 
      tenant_id, 
      organization_id,
      subject, 
      description,
      category,
      priority = 'medium',
      source = 'web',
      tags = []
    } = body;

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    if (!subject || !description) {
      return NextResponse.json({ error: 'subject and description are required' }, { status: 400 });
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

      // Get tier for organization if provided
      let tierId = null;
      if (organization_id) {
        const tierResult = await client.query(
          `SELECT support_tier_id FROM customer_support_assignments 
           WHERE tenant_id = $1 AND organization_id = $2 
           AND (valid_until IS NULL OR valid_until > NOW())`,
          [tenant_id, organization_id]
        );
        if (tierResult.rows.length > 0) {
          tierId = tierResult.rows[0].support_tier_id;
        }
      }

      // Create ticket (ticket_number is auto-generated by trigger)
      const result = await client.query(
        `INSERT INTO support_tickets 
         (tenant_id, organization_id, tier_id, subject, description, category, priority, source, tags, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [tenant_id, organization_id, tierId, subject, description, category, priority, source, tags, userId]
      );

      return NextResponse.json(result.rows[0], { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating support ticket:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
