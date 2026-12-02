import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

async function ensureUserId(db: any, email: string): Promise<string> {
  const normalizedEmail = email.toLowerCase();
  const existing = await db.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
  if (existing.rows.length > 0) return existing.rows[0].id;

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

  const created = await db.query(
    `INSERT INTO users (email, name, created_at, updated_at)
     VALUES ($1, $2, NOW(), NOW())
     RETURNING id`,
    [normalizedEmail, normalizedEmail.split('@')[0]]
  );
  return created.rows[0].id;
}

// GET /api/projects/[id] - Get a single project
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmailNormalized = auth.email.toLowerCase();

    const projectId = Number.parseInt(id, 10);
    if (isNaN(projectId)) {
      return NextResponse.json({ error: 'Invalid project ID' }, { status: 400 });
    }

    // Get user id to check tenant ownership (ensure exists in enterprise DB)
    const userId = await ensureUserId(db, effectiveEmailNormalized);

    // Get tenants where user is owner
    let ownerTenantIds: string[] = [];
    try {
      const ownerTenantsResult = await db.query(`
        SELECT tenant_id FROM tenant_users WHERE user_id = $1 AND status = 'active' AND role = 'owner'
      `, [userId]);
      ownerTenantIds = ownerTenantsResult.rows.map(r => r.tenant_id);
    } catch (e) {
      // tenant_users table might not exist
    }

    // User can access project if:
    // 1. They are the creator (user_email)
    // 2. They are listed as an architect
    // 3. They own the tenant the project belongs to
    let result;
    if (ownerTenantIds.length > 0) {
      result = await db.query(`
        SELECT p.*, o.name as organization_name 
        FROM projects p
        LEFT JOIN organizations o ON p.organization_id = o.id
        WHERE p.id = $1 AND (
          LOWER(p.user_email) = $2 
          OR p.architects ILIKE '%' || $2 || '%'
          OR p.tenant_id = ANY($3)
        )
      `, [projectId, effectiveEmailNormalized, ownerTenantIds]);
    } else {
      result = await db.query(`
        SELECT p.*, o.name as organization_name 
        FROM projects p
        LEFT JOIN organizations o ON p.organization_id = o.id
        WHERE p.id = $1 AND (
          LOWER(p.user_email) = $2 
          OR p.architects ILIKE '%' || $2 || '%'
        )
      `, [projectId, effectiveEmailNormalized]);
    }

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching project:', error);
    return NextResponse.json({ error: 'Failed to fetch project' }, { status: 500 });
  }
}

// PUT /api/projects/[id] - Update a project
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;
    const body = await request.json();

    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (userEmail && userEmail.toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const effectiveEmail = auth.email;

    const projectId = Number.parseInt(id, 10);
    if (isNaN(projectId)) {
      return NextResponse.json({ error: 'Invalid project ID' }, { status: 400 });
    }

    const { name, client_name, provider, purpose, description, icon_url, architects, architect_emails = [], status, closed_at, metadata } = body;

    // Manager access: creator, architect, or tenant owner
    const userId = await ensureUserId(db, effectiveEmail);
    let ownerTenantIds: string[] = [];
    try {
      const ownerTenantsResult = await db.query(`
        SELECT tenant_id FROM tenant_users WHERE user_id = $1 AND status = 'active' AND role = 'owner'
      `, [userId]);
      ownerTenantIds = ownerTenantsResult.rows.map(r => r.tenant_id);
    } catch (e) {
      // tenant_users table might not exist
    }

    const accessRes = await db.query(
      `SELECT id, tenant_id, user_email, architects FROM projects WHERE id = $1`,
      [projectId]
    );
    if (accessRes.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }
    const projectRow = accessRes.rows[0];
    const canAccess =
      projectRow.user_email === effectiveEmail ||
      (typeof projectRow.architects === 'string' && projectRow.architects.includes(effectiveEmail)) ||
      (projectRow.tenant_id && ownerTenantIds.includes(projectRow.tenant_id));

    if (!canAccess) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const result = await db.query(`
      UPDATE projects 
      SET name = COALESCE($1, name),
          client_name = COALESCE($2, client_name),
          provider = COALESCE($3, provider),
          purpose = COALESCE($4, purpose),
          description = COALESCE($5, description),
          icon_url = COALESCE($6, icon_url),
          architects = COALESCE($7, architects),
          status = COALESCE($8, status),
          closed_at = COALESCE($9, closed_at),
          metadata = CASE
            WHEN $10::jsonb IS NULL THEN metadata
            ELSE COALESCE(metadata, '{}'::jsonb) || $10::jsonb
          END,
          updated_at = NOW()
      WHERE id = $11
      RETURNING *
    `, [name, client_name, provider, purpose, description, icon_url, architects, status, closed_at, metadata || null, projectId]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    const project = result.rows[0];

    // Add new architects to tenant_users if tenant is set
    if (project.tenant_id && architect_emails && architect_emails.length > 0) {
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
              [project.tenant_id, userId]
            );
            if (existingMember.rows.length === 0) {
              // Add as member to tenant
              await db.query(
                `INSERT INTO tenant_users (tenant_id, user_id, role, invited_by, status)
                 VALUES ($1, $2, 'member', $3, 'active')
                 ON CONFLICT (tenant_id, user_id) DO NOTHING`,
                [project.tenant_id, userId, effectiveEmail]
              );
              console.log(`✅ Added ${email} to tenant ${project.tenant_id} as member`);
            }
          }
        } catch (err) {
          console.error(`Failed to add architect ${email} to tenant:`, err);
        }
      }
    }

    return NextResponse.json(project);
  } catch (error) {
    console.error('Error updating project:', error);
    return NextResponse.json({ error: 'Failed to update project' }, { status: 500 });
  }
}

// DELETE /api/projects/[id] - Delete a project
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    const projectId = Number.parseInt(id, 10);
    if (isNaN(projectId)) {
      return NextResponse.json({ error: 'Invalid project ID' }, { status: 400 });
    }

    const result = await db.query(`
      DELETE FROM projects WHERE id = $1 AND user_email = $2 RETURNING id
    `, [projectId, userEmail]);

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting project:', error);
    return NextResponse.json({ error: 'Failed to delete project' }, { status: 500 });
  }
}
