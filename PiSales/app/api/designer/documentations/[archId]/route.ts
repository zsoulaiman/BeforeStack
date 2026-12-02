/**
 * Architecture Documentation by Architecture ID
 * GET /api/designer/documentations/[archId] - Get saved documentation for an architecture
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(
  _request: NextRequest,
  { params }: { params: { archId: string } }
) {
  const archId = params.archId;

  try {
    const result = await platformPool.query(
      `SELECT * FROM architecture_documentations WHERE architecture_id = $1 LIMIT 1`,
      [Number.parseInt(archId)]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ content: null }, { status: 200 });
    }

    return NextResponse.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error fetching documentation:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
