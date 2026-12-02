import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { generateToken } from '@/lib/auth/jwt';
import { getAuthFromRequest, userBelongsToTenant, getUserRoleInTenant } from '@/lib/auth/middleware';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthFromRequest(request);
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { tenant_id } = await request.json();

    if (!tenant_id) {
      return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
    }

    // Verify user belongs to this tenant
    const belongs = await userBelongsToTenant(user.userId, tenant_id);
    if (!belongs) {
      return NextResponse.json({ error: 'Access denied to this tenant' }, { status: 403 });
    }

    // Get user's role in the new tenant
    const role = await getUserRoleInTenant(user.userId, tenant_id);

    // Get tenant details
    const tenantResult = await pool.query(
      'SELECT id, name, slug FROM tenants WHERE id = $1 AND status = $2',
      [tenant_id, 'active']
    );

    if (tenantResult.rows.length === 0) {
      return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
    }

    const tenant = tenantResult.rows[0];

    // Generate new token with updated tenant context
    const token = generateToken({
      userId: user.userId,
      email: user.email,
      tenantId: tenant_id,
      role: role,
    });

    const response = NextResponse.json({
      message: 'Tenant switched successfully',
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
      },
      role,
      token,
    });

    // Update cookie
    const isSecure = process.env.COOKIE_SECURE === 'false' ? false : process.env.NODE_ENV === 'production';
    response.cookies.set('pisales_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60,
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Switch tenant error:', error);
    return NextResponse.json({ error: 'Failed to switch tenant' }, { status: 500 });
  }
}
