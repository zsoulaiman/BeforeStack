import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

async function ensureTable() {
  await platformPool.query(`
    CREATE TABLE IF NOT EXISTS integrations (
      id SERIAL PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      provider VARCHAR(100) NOT NULL,
      name VARCHAR(255) NOT NULL,
      status VARCHAR(50) DEFAULT 'pending',
      config JSONB DEFAULT '{}',
      last_sync_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(tenant_id, provider)
    )
  `);
  await platformPool.query(`CREATE INDEX IF NOT EXISTS idx_integrations_tenant ON integrations(tenant_id)`);
}

// GET - List all integrations for a tenant
export async function GET(request: NextRequest) {
  try {
    await ensureTable();
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const tenantId = searchParams.get('tenant_id');

    if (!userEmail || !tenantId) {
      return NextResponse.json(
        { error: 'Missing user_email or tenant_id' },
        { status: 400 }
      );
    }

    // Fetch integrations for this tenant
    const integrations = await platformPool.query(
      `SELECT id, tenant_id, provider, name, status, config, last_sync_at, created_at, updated_at
       FROM integrations
       WHERE tenant_id = $1
       ORDER BY created_at DESC`,
      [tenantId]
    );

    return NextResponse.json({
      integrations: integrations.rows,
      count: integrations.rows.length,
    });
  } catch (error) {
    console.error('Error fetching integrations:', error);
    return NextResponse.json(
      { error: 'Failed to fetch integrations' },
      { status: 500 }
    );
  }
}

// POST - Create a new integration
export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const body = await request.json();
    const { tenant_id, provider, name, config, user_email } = body;

    if (!tenant_id || !provider || !user_email) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Create integration record
    const result = await platformPool.query(
      `INSERT INTO integrations (tenant_id, provider, name, status, config, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       RETURNING *`,
      [tenant_id, provider, name || provider, 'pending', JSON.stringify(config || {})]
    );

    return NextResponse.json({
      integration: result.rows[0],
      message: 'Integration created successfully',
    });
  } catch (error) {
    console.error('Error creating integration:', error);
    return NextResponse.json(
      { error: 'Failed to create integration' },
      { status: 500 }
    );
  }
}
