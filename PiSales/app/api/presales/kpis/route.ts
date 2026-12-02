import { NextRequest, NextResponse } from 'next/server';
import { enterprisePool, platformPool } from '@/lib/db';

// GET /api/presales/kpis - Get KPIs for a project
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('project_id');
    const userEmail = searchParams.get('user_email');
    const platform = searchParams.get('platform') || 'custom_platform';
    const db = platform === 'enterprise_platform' ? enterprisePool : platformPool;

    if (!projectId) {
      return NextResponse.json({ error: 'project_id is required' }, { status: 400 });
    }

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
    }

    // Get deals count and value for the project
    let dealsCount = 0;
    let totalValue = 0;
    let wonDeals = 0;
    let lostDeals = 0;
    let openDeals = 0;

    try {
      const dealsResult = await db.query(
        `SELECT 
          COUNT(*) as total_deals,
          COALESCE(SUM(CASE WHEN stage = 'WON' THEN 1 ELSE 0 END), 0) as won_deals,
          COALESCE(SUM(CASE WHEN stage = 'LOST' THEN 1 ELSE 0 END), 0) as lost_deals,
          COALESCE(SUM(CASE WHEN stage NOT IN ('WON', 'LOST') THEN 1 ELSE 0 END), 0) as open_deals,
          COALESCE(SUM(value), 0) as total_value
        FROM deals 
        WHERE project_id = $1`,
        [projectId]
      );

      if (dealsResult.rows.length > 0) {
        dealsCount = Number.parseInt(dealsResult.rows[0].total_deals) || 0;
        wonDeals = Number.parseInt(dealsResult.rows[0].won_deals) || 0;
        lostDeals = Number.parseInt(dealsResult.rows[0].lost_deals) || 0;
        openDeals = Number.parseInt(dealsResult.rows[0].open_deals) || 0;
        totalValue = Number.parseFloat(dealsResult.rows[0].total_value) || 0;
      }
    } catch (e) {
      // Deals table might not exist or have different schema
      console.log('Could not fetch deals data:', e);
    }

    // Get architectures count
    let architecturesCount = 0;
    try {
      const archResult = await db.query(
        'SELECT COUNT(*) as count FROM designer_architectures WHERE project_id = $1',
        [projectId]
      );
      architecturesCount = Number.parseInt(archResult.rows[0]?.count) || 0;
    } catch (e) {
      console.log('Could not fetch architectures count:', e);
    }

    // Get documents count
    let documentsCount = 0;
    try {
      const docsResult = await db.query(
        'SELECT COUNT(*) as count FROM documents WHERE project_id = $1',
        [projectId]
      );
      documentsCount = Number.parseInt(docsResult.rows[0]?.count) || 0;
    } catch (e) {
      console.log('Could not fetch documents count:', e);
    }

    // Get activities count (recent)
    let activitiesCount = 0;
    try {
      const activitiesResult = await db.query(
        `SELECT COUNT(*) as count FROM activities 
         WHERE project_id = $1 AND created_at > NOW() - INTERVAL '30 days'`,
        [projectId]
      );
      activitiesCount = Number.parseInt(activitiesResult.rows[0]?.count) || 0;
    } catch (e) {
      console.log('Could not fetch activities count:', e);
    }

    return NextResponse.json({
      deals: {
        total: dealsCount,
        won: wonDeals,
        lost: lostDeals,
        open: openDeals,
        totalValue: totalValue
      },
      architectures: architecturesCount,
      documents: documentsCount,
      recentActivities: activitiesCount,
      winRate: dealsCount > 0 ? Math.round((wonDeals / dealsCount) * 100) : 0
    });

  } catch (error) {
    console.error('Error fetching KPIs:', error);
    return NextResponse.json({ error: 'Failed to fetch KPIs' }, { status: 500 });
  }
}
