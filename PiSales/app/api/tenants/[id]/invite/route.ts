/**
 * Tenant Invitation API Routes
 * POST /api/tenants/:id/invite - Invite user to tenant
 * GET /api/tenants/:id/invite - List pending invitations
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import crypto from 'crypto';

// Helper to get user from request
function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// Check if user has access to tenant
async function checkTenantAccess(
  client: any,
  userId: string,
  tenantId: string,
  requiredRole?: string[]
): Promise<{ hasAccess: boolean; role?: string }> {
  const result = await client.query(
    `SELECT role FROM tenant_users 
     WHERE tenant_id = $1 AND user_id = $2 AND status = 'active'`,
    [tenantId, userId]
  );

  if (result.rows.length === 0) {
    return { hasAccess: false };
  }

  const userRole = result.rows[0].role;

  if (requiredRole && !requiredRole.includes(userRole)) {
    return { hasAccess: false, role: userRole };
  }

  return { hasAccess: true, role: userRole };
}

// POST - Invite user to tenant
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tenantId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { email, role = 'member' } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    const client = await platformPool.connect();
    
    try {
      // Get requesting user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const requestingUserId = userResult.rows[0].id;

      // Check access - only owner and admin can invite
      const access = await checkTenantAccess(client, requestingUserId, tenantId, ['owner', 'admin']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Check if user is already a member
      const existingMember = await client.query(
        `SELECT 1 FROM tenant_users tu
         INNER JOIN users u ON tu.user_id = u.id
         WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
        [tenantId, email]
      );

      if (existingMember.rows.length > 0) {
        return NextResponse.json({ error: 'User is already a member' }, { status: 409 });
      }

      // Validate role
      const validRoles = ['admin', 'manager', 'member', 'viewer', 'guest'];
      if (!validRoles.includes(role)) {
        return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
      }

      // Generate invitation token
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

      // Create invitation
      const result = await client.query(
        `INSERT INTO tenant_invitations (tenant_id, email, role, invited_by, token, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (tenant_id, email) 
         DO UPDATE SET role = $3, token = $5, expires_at = $6, accepted_at = NULL
         RETURNING *`,
        [tenantId, email, role, requestingUserId, token, expiresAt]
      );

      const invitation = result.rows[0];

      // Get tenant name for email
      const tenantResult = await client.query(
        `SELECT name FROM tenants WHERE id = $1`,
        [tenantId]
      );
      const tenantName = tenantResult.rows[0]?.name || 'Unknown';

      // TODO: Send invitation email
      // For now, return the invitation with token (in production, send via email)
      const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/invite/${token}`;

      return NextResponse.json({
        ...invitation,
        tenant_name: tenantName,
        invite_url: inviteUrl,
        message: 'Invitation created. In production, an email would be sent.',
      }, { status: 201 });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error creating invitation:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// GET - List pending invitations
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: tenantId } = await params;
  const userEmail = getUserFromRequest(request);
  
  if (!userEmail) {
    return NextResponse.json({ error: 'User not authenticated' }, { status: 401 });
  }

  try {
    const client = await platformPool.connect();
    
    try {
      // Get requesting user ID
      const userResult = await client.query(
        `SELECT id FROM users WHERE email = $1`,
        [userEmail]
      );

      if (userResult.rows.length === 0) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const requestingUserId = userResult.rows[0].id;

      // Check access - only owner and admin can view invitations
      const access = await checkTenantAccess(client, requestingUserId, tenantId, ['owner', 'admin']);
      if (!access.hasAccess) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }

      // Get pending invitations
      const result = await client.query(
        `SELECT ti.*, u.email as invited_by_email, u.name as invited_by_name
         FROM tenant_invitations ti
         INNER JOIN users u ON ti.invited_by = u.id
         WHERE ti.tenant_id = $1 AND ti.accepted_at IS NULL AND ti.expires_at > NOW()
         ORDER BY ti.created_at DESC`,
        [tenantId]
      );

      return NextResponse.json(result.rows);
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error listing invitations:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
