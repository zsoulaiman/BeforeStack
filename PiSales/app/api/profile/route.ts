import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';
import { cache, buildAuthRequestCacheKey, invalidateAuthApiPath } from '@/lib/redis';

// GET /api/profile - Get user profile
export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedEmail = searchParams.get('email');
    const email = auth.email;

    if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { key: cacheKey } = buildAuthRequestCacheKey(auth, request.url);
    const cached = await cache.get<Record<string, unknown>>(cacheKey);
    if (cached) {
      return NextResponse.json(cached);
    }

    const result = await pool.query(
      `SELECT id, email, name, phone, company, role, bio, profile_picture, 
              job_title, department, created_at, updated_at
       FROM users WHERE email = $1`,
      [email]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const user = result.rows[0];
    const payload = {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      company: user.company,
      role: user.job_title || user.role,
      bio: user.bio,
      profile_picture_url: user.profile_picture,
      department: user.department,
      created_at: user.created_at,
      updated_at: user.updated_at
    };

    await cache.set(cacheKey, payload, 60);
    return NextResponse.json(payload);
  } catch (error) {
    console.error('Error fetching profile:', error);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}

// PATCH /api/profile - Update user profile
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { email: requestedEmail, name, phone, address, role, profile_picture_url } = body;

    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Build dynamic update query
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramCount}`);
      values.push(name);
      paramCount++;
    }
    if (phone !== undefined) {
      updates.push(`phone = $${paramCount}`);
      values.push(phone);
      paramCount++;
    }
    if (address !== undefined) {
      updates.push(`company = $${paramCount}`); // Using company field for address
      values.push(address);
      paramCount++;
    }
    if (role !== undefined) {
      updates.push(`job_title = $${paramCount}`);
      values.push(role);
      paramCount++;
    }
    if (profile_picture_url !== undefined) {
      updates.push(`profile_picture = $${paramCount}`);
      values.push(profile_picture_url);
      paramCount++;
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    values.push(auth.email);
    const result = await pool.query(
      `UPDATE users SET ${updates.join(', ')}, updated_at = NOW()
       WHERE email = $${paramCount}
       RETURNING id, email, name, phone, company, job_title, profile_picture`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    await invalidateAuthApiPath(auth, 'profile');

    return NextResponse.json({
      success: true,
      user: result.rows[0]
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
