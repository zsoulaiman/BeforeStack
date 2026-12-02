import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

// DELETE /api/integrations/[id] - Delete/disconnect an integration
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { user_email, tenant_id } = body;
    const integrationId = params.id;

    if (!tenant_id || !integrationId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (user_email && String(user_email).toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Delete the integration
    const result = await platformPool.query(
      `DELETE FROM integrations 
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [integrationId, tenant_id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Integration not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Integration disconnected successfully',
      integration: result.rows[0],
    });
  } catch (error) {
    console.error('Error deleting integration:', error);
    return NextResponse.json(
      { error: 'Failed to disconnect integration' },
      { status: 500 }
    );
  }
}

// PATCH /api/integrations/[id] - Update integration config/status
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await getAuthFromRequest(request);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { user_email, tenant_id, config, status } = body;
    const integrationId = params.id;

    if (!tenant_id || !integrationId) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (user_email && String(user_email).toLowerCase() !== auth.email.toLowerCase()) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!auth.tenantId || auth.tenantId !== tenant_id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Build update query dynamically
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (config !== undefined) {
      updates.push(`config = $${paramCount++}`);
      values.push(JSON.stringify(config));
    }

    if (status !== undefined) {
      updates.push(`status = $${paramCount++}`);
      values.push(status);
    }

    if (updates.length === 0) {
      return NextResponse.json(
        { error: 'No fields to update' },
        { status: 400 }
      );
    }

    updates.push(`updated_at = NOW()`);
    values.push(integrationId, tenant_id);

    const result = await platformPool.query(
      `UPDATE integrations 
       SET ${updates.join(', ')}
       WHERE id = $${paramCount++} AND tenant_id = $${paramCount++}
       RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Integration not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'Integration updated successfully',
      integration: result.rows[0],
    });
  } catch (error) {
    console.error('Error updating integration:', error);
    return NextResponse.json(
      { error: 'Failed to update integration' },
      { status: 500 }
    );
  }
}
