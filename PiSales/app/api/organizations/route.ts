import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { createOrgFolder, PlatformType } from '@/lib/gcs-storage';
import { getAuthFromRequest } from '@/lib/auth/middleware';

async function ensureUserId(db: any, email: string): Promise<string> {
  const normalizedEmail = email.toLowerCase();
  const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rows.length > 0) return existing.rows[0].id;

  // Try to copy user from platform DB (so name/id match)
  try {
    const src = await platformPool.query('SELECT id, email, name, created_at FROM users WHERE email = $1', [normalizedEmail]);
    if (src.rows.length > 0) {
      const u = src.rows[0];
      await db.query(
        `INSERT INTO users (id, email, name, created_at, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (email) DO NOTHING`,
        [u.id, u.email, u.name || null, u.created_at || new Date().toISOString()]
      );
      return u.id;
    }
  } catch {}

  // Fallback: create a minimal user
  const created = await db.query(
    `INSERT INTO users (email, name, created_at, updated_at)
     VALUES ($1, $2, NOW(), NOW())
     RETURNING id`,
    [normalizedEmail, normalizedEmail.split('@')[0]]
  );
  return created.rows[0].id;
}

// GET /api/organizations - List organizations for a user/tenant
export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmail = auth.email;

    const userId = await ensureUserId(db, effectiveEmail);

    // Get tenants where user is OWNER (can see all orgs in those tenants)
    let ownerTenantIds: string[] = [];
    try {
      const ownerTenantsResult = await db.query(`
        SELECT tenant_id FROM tenant_users WHERE user_id = $1 AND status = 'active' AND role = 'owner'
      `, [userId]);
      ownerTenantIds = ownerTenantsResult.rows.map(r => r.tenant_id);
    } catch (e) {
      // tenant_users table might not exist
    }

    // Organizations user can see:
    // 1. Organizations in tenants where user is OWNER
    // 2. Organizations where user is the creator (user_email)
    // 3. Organizations that contain projects where user is an architect
    let result;
    if (ownerTenantIds.length > 0) {
      result = await db.query(`
        SELECT DISTINCT o.*, 
          (SELECT COUNT(*) FROM projects p WHERE p.organization_id = o.id 
           AND (p.tenant_id = ANY($1) OR p.user_email = $2 OR p.architects ILIKE '%' || $2 || '%')
          ) as project_count
        FROM organizations o
        LEFT JOIN organization_members om ON o.id = om.organization_id
        LEFT JOIN projects p ON p.organization_id = o.id
        WHERE o.tenant_id = ANY($1) 
           OR om.user_id = $3 
           OR o.user_email = $2
           OR p.architects ILIKE '%' || $2 || '%'
        ORDER BY o.created_at DESC
      `, [ownerTenantIds, effectiveEmail, userId]);
    } else {
      // User is not an owner - only see orgs they created or have projects they're invited to
      result = await db.query(`
        SELECT DISTINCT o.*, 
          (SELECT COUNT(*) FROM projects p WHERE p.organization_id = o.id 
           AND (p.user_email = $1 OR p.architects ILIKE '%' || $1 || '%')
          ) as project_count
        FROM organizations o
        LEFT JOIN organization_members om ON o.id = om.organization_id
        LEFT JOIN projects p ON p.organization_id = o.id
        WHERE om.user_id = $2 
           OR o.user_email = $1
           OR p.architects ILIKE '%' || $1 || '%'
        ORDER BY o.created_at DESC
      `, [effectiveEmail, userId]);
    }

    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching organizations:', error);
    return NextResponse.json({ error: 'Failed to fetch organizations' }, { status: 500 });
  }
}

// POST /api/organizations - Create a new organization
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const body = await request.json();
    const { name, description, logo_url, platform = 'custom_platform' } = body;
    const platformParam = searchParams.get('platform');
    const effectivePlatform = platformParam || platform || 'custom_platform';
    const db = effectivePlatform === 'enterprise_platform' ? enterprisePool : platformPool;

    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!name) {
      return NextResponse.json({ error: 'Organization name is required' }, { status: 400 });
    }

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmail = auth.email;

    // Get user id from email
    const userId = await ensureUserId(db, effectiveEmail!);

    // No organization creation limits — unlimited orgs for all users

    // Create organization with tenant_id if authenticated
    const orgResult = await db.query(`
      INSERT INTO organizations (name, description, logo_url, user_email, tenant_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [name, description || null, logo_url || null, effectiveEmail, auth?.tenantId || null]);

    const org = orgResult.rows[0];

    // Add user as owner in organization_members (if table exists)
    try {
      await db.query(`
        INSERT INTO organization_members (organization_id, user_id, role)
        VALUES ($1, $2, 'OWNER')
      `, [org.id, userId]);
    } catch (e) {
      // organization_members table might not exist, that's ok
    }

    // Create org folder in GCS
    const platformType = (effectivePlatform === 'enterprise_platform' ? 'enterprise_platform' : 'custom_platform') as PlatformType;
    const storageResult = await createOrgFolder(effectiveEmail!, name, platformType);
    if (!storageResult.success) {
      console.warn(`Failed to create GCS folder for org ${name}`);
    }

    // Return org with project_count
    return NextResponse.json({ ...org, project_count: 0, storagePath: storageResult.path }, { status: 201 });
  } catch (error) {
    console.error('Error creating organization:', error);
    return NextResponse.json({ error: 'Failed to create organization' }, { status: 500 });
  }
}
