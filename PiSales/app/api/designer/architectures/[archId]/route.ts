import { NextRequest, NextResponse } from 'next/server';
import { platformPool, enterprisePool } from '@/lib/db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getDb(platform: string) {
  return platform === 'enterprise_platform' ? enterprisePool : platformPool;
}

// GET /api/designer/architectures/[archId] - Get a single architecture
export async function GET(
  request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const { searchParams } = new URL(request.url);
  const archId = params.archId;
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  const requestedEmail = searchParams.get('user_email');

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    const archResult = await db.query(
      'SELECT * FROM designer_architectures WHERE id = $1',
      [archId]
    );

    if (archResult.rows.length === 0) {
      return NextResponse.json({ error: 'Architecture not found' }, { status: 404 });
    }

    const arch = archResult.rows[0];

    // Check access: user is creator OR has access to the project
    if (arch.user_email !== userEmail) {
      if (arch.project_id) {
        const projectCheck = await db.query(
          'SELECT id FROM projects WHERE id = $1 AND (user_email = $2 OR architects ILIKE $3)',
          [arch.project_id, userEmail, `%${userEmail}%`]
        );
        if (projectCheck.rows.length === 0) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }
      } else {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }
    }

    return NextResponse.json(arch);
  } catch (error) {
    console.error('Error fetching architecture:', error);
    return NextResponse.json({ error: 'Failed to fetch architecture' }, { status: 500 });
  }
}

// PUT /api/designer/architectures/[archId] - Update an existing architecture
export async function PUT(
  request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const { searchParams } = new URL(request.url);
  const archId = params.archId;
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  const requestedEmail = searchParams.get('user_email');

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    const body = await request.json();
    const { name, shapes, connections, create_version } = body;

    const archCheck = await db.query(
      'SELECT * FROM designer_architectures WHERE id = $1',
      [archId]
    );

    if (archCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Architecture not found' }, { status: 404 });
    }

    const arch = archCheck.rows[0];

    // Verify user has access
    if (arch.user_email !== userEmail) {
      if (arch.project_id) {
        const projectCheck = await db.query(
          'SELECT id FROM projects WHERE id = $1 AND (user_email = $2 OR architects ILIKE $3)',
          [arch.project_id, userEmail, `%${userEmail}%`]
        );
        if (projectCheck.rows.length === 0) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }
      } else {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }
    }

    // Create a version if requested
    if (create_version !== false) {
      const nextVersionResult = await db.query(
        `SELECT COALESCE(MAX(version_number), 0) as max_version
         FROM designer_architecture_versions
         WHERE architecture_id = $1`,
        [archId]
      );
      const nextVersion = (nextVersionResult.rows[0]?.max_version || 0) + 1;

      await db.query(
        `INSERT INTO designer_architecture_versions (
           architecture_id, version_number, shapes, connections, created_by
         )
         VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`,
        [
          archId,
          nextVersion,
          JSON.stringify(arch.shapes || []),
          JSON.stringify(arch.connections || []),
          userEmail,
        ]
      );
    }

    const updateFields = [];
    const updateValues = [];
    let paramCount = 1;

    if (name !== undefined) {
      updateFields.push(`name = $${paramCount++}`);
      updateValues.push(name);
    }

    if (shapes !== undefined) {
      updateFields.push(`shapes = $${paramCount++}::jsonb`);
      updateValues.push(JSON.stringify(shapes));
    }

    if (connections !== undefined) {
      updateFields.push(`connections = $${paramCount++}::jsonb`);
      updateValues.push(JSON.stringify(connections));
    }

    updateFields.push(`updated_at = CURRENT_TIMESTAMP`);
    updateValues.push(archId);

    const result = await db.query(
      `UPDATE designer_architectures 
       SET ${updateFields.join(', ')}
       WHERE id = $${paramCount}
       RETURNING *`,
      updateValues
    );

    const updatedArch = result.rows[0];

    // Log activity
    if (updatedArch.project_id) {
      try {
        await db.query(
          `INSERT INTO activities (
            project_id, user_email, user_name, action_type, action_description, 
            entity_type, entity_id, entity_name
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            updatedArch.project_id,
            userEmail,
            userEmail.split('@')[0],
            'architecture_updated',
            `Updated architecture "${updatedArch.name}"`,
            'architecture',
            updatedArch.id.toString(),
            updatedArch.name
          ]
        );
      } catch (activityErr) {
        console.error('Error logging activity:', activityErr);
      }
    }

    return NextResponse.json(updatedArch);
  } catch (error) {
    console.error('Error updating architecture:', error);
    return NextResponse.json({ error: 'Failed to update architecture' }, { status: 500 });
  }
}

// DELETE /api/designer/architectures/[archId] - Delete an architecture
export async function DELETE(
  request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const { searchParams } = new URL(request.url);
  const archId = params.archId;
  const platform = searchParams.get('platform') || 'custom_platform';
  const db = getDb(platform);

  const requestedEmail = searchParams.get('user_email');

  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const userEmail = auth.email;

  try {
    const archCheck = await db.query(
      'SELECT * FROM designer_architectures WHERE id = $1',
      [archId]
    );

    if (archCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Architecture not found' }, { status: 404 });
    }

    const arch = archCheck.rows[0];

    // Verify user has access
    if (arch.user_email !== userEmail) {
      if (arch.project_id) {
        const projectCheck = await db.query(
          'SELECT id FROM projects WHERE id = $1 AND (user_email = $2 OR architects ILIKE $3)',
          [arch.project_id, userEmail, `%${userEmail}%`]
        );
        if (projectCheck.rows.length === 0) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }
      } else {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 });
      }
    }

    await db.query('DELETE FROM designer_architectures WHERE id = $1', [archId]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting architecture:', error);
    return NextResponse.json({ error: 'Failed to delete architecture' }, { status: 500 });
  }
}
