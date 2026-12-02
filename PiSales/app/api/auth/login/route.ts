import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import pool from '@/lib/db';
import { generateToken } from '@/lib/auth/jwt';

export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();

    // Validate input
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      );
    }

    // Find user with all fields including diana credits and email_verified
    const result = await pool.query(
      'SELECT id, username, email, name, phone, company, role, bio, profile_picture, created_at, last_login, password, password_hash, diana_credits, diana_credits_used, subscription_status, email_verified, google_id FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    const user = result.rows[0];

    // Check if user signed up via Google (no password required for Google users)
    if (user.google_id && !user.password && !user.password_hash) {
      return NextResponse.json(
        { error: 'This account uses Google Sign-In. Please login with Google.' },
        { status: 401 }
      );
    }

    const storedHash = (user.password || user.password_hash || '').toString();
    if (!storedHash) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Verify password
    let passwordMatch = false;
    try {
      passwordMatch = await bcrypt.compare(password, storedHash);
    } catch {
      passwordMatch = false;
    }

    if (!passwordMatch) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    // Update last login
    await pool.query(
      'UPDATE users SET last_login = NOW() WHERE id = $1',
      [user.id]
    );

    // Get user's tenants (gracefully handle if tenants table doesn't exist)
    let tenants: any[] = [];
    let defaultTenant: any = null;
    
    try {
      const tenantsResult = await pool.query(`
        SELECT t.id as tenant_id, t.name as tenant_name, t.slug as tenant_slug, 
               tu.role, tu.joined_at
        FROM tenants t
        INNER JOIN tenant_users tu ON t.id = tu.tenant_id
        WHERE tu.user_id = $1 AND tu.status = 'active' AND t.status = 'active'
        ORDER BY tu.joined_at DESC
      `, [user.id.toString()]);
      
      tenants = tenantsResult.rows;
      defaultTenant = tenants.length > 0 ? tenants[0] : null;
    } catch (tenantError: any) {
      // If tenants table doesn't exist, continue without tenant info
      if (tenantError.code === '42P01') {
        console.log('Tenants table not found, continuing without multi-tenancy');
      } else {
        throw tenantError;
      }
    }

    // Generate JWT token
    const token = generateToken({
      userId: user.id.toString(),
      email: user.email,
      tenantId: defaultTenant?.tenant_id || null,
      role: defaultTenant?.role || null,
    });

    // Return user data (excluding password)
    const { password: _, ...userData } = user;

    const response = NextResponse.json(
      { 
        message: 'Login successful',
        user: {
          ...userData,
          current_tenant_id: defaultTenant?.tenant_id || null,
          current_tenant_name: defaultTenant?.tenant_name || null,
          current_role: defaultTenant?.role || null,
          diana_credits: user.diana_credits ?? 10,
          diana_credits_used: user.diana_credits_used ?? 0,
          subscription_status: user.subscription_status ?? 'free',
        },
        tenants,
        token,
      },
      { status: 200 }
    );

    // Set token as HTTP-only cookie
    const isSecure = process.env.COOKIE_SECURE === 'false' ? false : process.env.NODE_ENV === 'production';
    response.cookies.set('pisales_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'An error occurred during login' },
      { status: 500 }
    );
  }
}
