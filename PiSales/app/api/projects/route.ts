import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { createProjectFolders, PlatformType } from '@/lib/gcs-storage';
import { getAuthFromRequest } from '@/lib/auth/middleware';
import { cache, buildAuthRequestCacheKey, invalidateAuthApiPath } from '@/lib/redis';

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

// GET /api/projects - List projects for a user/tenant (optionally filtered by organization)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const organizationId = searchParams.get('organization_id');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmail = auth.email;

    const { key: cacheKey } = buildAuthRequestCacheKey(auth, request.url);
    const cached = await cache.get<unknown[]>(cacheKey);
    if (cached) {
      return NextResponse.json(cached);
    }

    // Get user id from email (auto-create if missing in enterprise DB)
    const userId = await ensureUserId(db, effectiveEmail);

    // Get tenants where user is OWNER (can see all projects in those tenants)
    let ownerTenantIds: string[] = [];
    try {
      const ownerTenantsResult = await db.query(`
        SELECT tenant_id FROM tenant_users WHERE user_id = $1 AND status = 'active' AND role = 'owner'
      `, [userId]);
      ownerTenantIds = ownerTenantsResult.rows.map(r => r.tenant_id);
    } catch (e) {
      // tenant_users table might not exist
    }

    // Projects user can see:
    // 1. Projects in tenants where user is OWNER
    // 2. Projects where user is the creator (user_email)
    // 3. Projects where user is listed as an architect
    let query: string;
    let params: any[];

    if (ownerTenantIds.length > 0) {
      query = `
        SELECT DISTINCT p.*, o.name as organization_name 
        FROM projects p
        LEFT JOIN organizations o ON p.organization_id = o.id
        WHERE (
          p.tenant_id = ANY($1)
          OR p.user_email = $2
          OR p.architects ILIKE '%' || $2 || '%'
        )
      `;
      params = [ownerTenantIds, effectiveEmail];

      if (organizationId) {
        query += ` AND p.organization_id = $3`;
        params.push(organizationId);
      }
    } else {
      // User is not an owner of any tenant - only see projects they created or are invited to
      query = `
        SELECT DISTINCT p.*, o.name as organization_name 
        FROM projects p
        LEFT JOIN organizations o ON p.organization_id = o.id
        WHERE (
          p.user_email = $1
          OR p.architects ILIKE '%' || $1 || '%'
        )
      `;
      params = [effectiveEmail];

      if (organizationId) {
        query += ` AND p.organization_id = $2`;
        params.push(organizationId);
      }
    }

    query += ` ORDER BY p.created_at DESC`;

    const result = await db.query(query, params);
    await cache.set(cacheKey, result.rows, 30);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error('Error fetching projects:', error);
    return NextResponse.json({ error: 'Failed to fetch projects' }, { status: 500 });
  }
}

// POST /api/projects - Create a new project
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platformParam = searchParams.get('platform');
    const body = await request.json();
    
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { 
      name, 
      client_name,
      organization_id,
      provider = 'gcp', 
      purpose, 
      description, 
      icon_url,
      architects,
      architect_emails = [],
      status = 'ACTIVE',
      platform = 'custom_platform'
    } = body;

    const effectivePlatform = platformParam || platform || 'custom_platform';
    const db = effectivePlatform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmail = auth.email;

    if (!name) {
      return NextResponse.json({ error: 'Project name is required' }, { status: 400 });
    }

    if (!organization_id) {
      return NextResponse.json({ error: 'organization_id is required' }, { status: 400 });
    }

    // Get organization name and tenant_id for GCS folder path
    const orgResult = await db.query('SELECT name, tenant_id FROM organizations WHERE id = $1', [organization_id]);
    if (orgResult.rows.length === 0) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }
    const orgName = orgResult.rows[0].name;
    const orgTenantId = orgResult.rows[0].tenant_id;

    try {
      const userId = await ensureUserId(db, effectiveEmail);
      const membership = await db.query(
        'SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id::text = $2 LIMIT 1',
        [organization_id, userId]
      );
      if (membership.rows.length === 0) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } catch {
    }

    // Use org's tenant_id or auth tenant_id
    const tenantId = orgTenantId || auth?.tenantId || null;

    // No project creation limits — unlimited projects for all users

    // Create project in database with tenant_id
    const result = await db.query(`
      INSERT INTO projects (
        organization_id, user_email, name, client_name, provider, 
        purpose, description, icon_url, architects, tenant_id, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [organization_id, effectiveEmail, name, client_name || orgName, provider, purpose, description, icon_url, architects, tenantId, status]);

    const project = result.rows[0];

    // ========================================
    // CREATE PROJECT FOLDERS IN GCS
    // ========================================
    console.log('Creating GCS folders for project:', name);
    console.log('  userEmail:', effectiveEmail);
    console.log('  orgName:', orgName);
    console.log('========================================');

    const platformType = (effectivePlatform === 'enterprise_platform' ? 'enterprise_platform' : 'custom_platform') as PlatformType;
    
    const storageResult = await createProjectFolders(effectiveEmail!, orgName, name, platformType);
    
    console.log('========================================');
    console.log('GCS Storage Result:');
    console.log('  success:', storageResult.success);
    console.log('  filesPath:', storageResult.filesPath);
    console.log('  imagesPath:', storageResult.imagesPath);
    console.log('========================================');

    if (!storageResult.success) {
      console.error(`❌ Failed to create GCS folders for project ${name}`);
    } else {
      console.log(`✅ GCS folders created for project ${name}`);
    }

    // Add architects to tenant_users if they exist and tenant is set
    if (tenantId && architect_emails && architect_emails.length > 0) {
      console.log('Adding architects to tenant:', architect_emails);
      for (const email of architect_emails) {
        try {
          // Get user ID by email
          const userResult = await db.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
          if (userResult.rows.length > 0) {
            const userId = userResult.rows[0].id;
            // Check if already a tenant member
            const existingMember = await db.query(
              'SELECT id FROM tenant_users WHERE tenant_id = $1 AND user_id = $2',
              [tenantId, userId]
            );
            if (existingMember.rows.length === 0) {
              // Add as member to tenant
              await db.query(
                `INSERT INTO tenant_users (tenant_id, user_id, role, invited_by, status)
                 VALUES ($1, $2, 'member', $3, 'active')
                 ON CONFLICT (tenant_id, user_id) DO NOTHING`,
                [tenantId, userId, effectiveEmail]
              );
              console.log(`✅ Added ${email} to tenant ${tenantId} as member`);
            } else {
              console.log(`ℹ️ ${email} already a member of tenant ${tenantId}`);
            }
          }
        } catch (err) {
          console.error(`Failed to add architect ${email} to tenant:`, err);
        }
      }
    }

    await invalidateAuthApiPath(auth, 'projects');

    return NextResponse.json({
      ...project,
      filesPath: storageResult.filesPath,
      imagesPath: storageResult.imagesPath,
      storageSuccess: storageResult.success
    }, { status: 201 });

  } catch (error) {
    console.error('❌ Error creating project:', error);
    return NextResponse.json({ error: 'Failed to create project' }, { status: 500 });
  }
}
