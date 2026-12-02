import { NextRequest, NextResponse } from 'next/server';
import pool from '@/lib/db';

// GET - Team performance stats (manager-only)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenant_id');
    const userEmail = searchParams.get('user_email');
    const projectId = searchParams.get('project_id');
    const dateFrom = searchParams.get('date_from');
    const dateTo = searchParams.get('date_to');

    if (!tenantId || !userEmail) {
      return NextResponse.json({ error: 'tenant_id and user_email are required' }, { status: 400 });
    }

    // Verify caller is manager or above
    const callerCheck = await pool.query(
      `SELECT tu.role FROM tenant_users tu
       JOIN users u ON u.id::text = tu.user_id::text
       WHERE tu.tenant_id = $1 AND u.email = $2 AND tu.status = 'active'`,
      [tenantId, userEmail]
    );
    if (callerCheck.rows.length === 0) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
    const callerRole = callerCheck.rows[0].role;
    if (!['owner', 'admin', 'manager'].includes(callerRole)) {
      return NextResponse.json({ error: 'Manager access required' }, { status: 403 });
    }

    // Build date filter
    let dateFilter = '';
    const dateParams: any[] = [tenantId];
    let pIdx = 2;
    if (dateFrom) {
      dateFilter += ` AND pa.activity_date >= $${pIdx}`;
      dateParams.push(dateFrom);
      pIdx++;
    }
    if (dateTo) {
      dateFilter += ` AND pa.activity_date <= $${pIdx}`;
      dateParams.push(dateTo);
      pIdx++;
    }
    let projectFilter = '';
    if (projectId) {
      projectFilter = ` AND pa.project_id = $${pIdx}`;
      dateParams.push(Number.parseInt(projectId, 10));
      pIdx++;
    }

    // Per-member stats
    const memberStats = await pool.query(`
      SELECT 
        pa.user_email,
        pa.user_name,
        COUNT(*) as total_activities,
        COALESCE(SUM(pa.hours_spent), 0) as total_hours,
        COUNT(DISTINCT pa.project_id) as projects_touched,
        COUNT(CASE WHEN pa.outcome = 'positive' THEN 1 END) as positive_outcomes,
        COUNT(CASE WHEN pa.outcome = 'negative' THEN 1 END) as negative_outcomes,
        MAX(pa.activity_date) as last_activity_date,
        json_agg(DISTINCT pa.activity_type) as activity_types
      FROM presales_activities pa
      WHERE pa.tenant_id = $1${dateFilter}${projectFilter}
      GROUP BY pa.user_email, pa.user_name
      ORDER BY total_hours DESC
    `, dateParams);

    // Activity type breakdown
    const typeBreakdown = await pool.query(`
      SELECT 
        pa.activity_type,
        COUNT(*) as count,
        COALESCE(SUM(pa.hours_spent), 0) as total_hours
      FROM presales_activities pa
      WHERE pa.tenant_id = $1${dateFilter}${projectFilter}
      GROUP BY pa.activity_type
      ORDER BY count DESC
    `, dateParams);

    // Per-project stats
    const projectStats = await pool.query(`
      SELECT 
        pa.project_id,
        p.name as project_name,
        COUNT(*) as total_activities,
        COALESCE(SUM(pa.hours_spent), 0) as total_hours,
        COUNT(DISTINCT pa.user_email) as contributors
      FROM presales_activities pa
      LEFT JOIN projects p ON p.id = pa.project_id
      WHERE pa.tenant_id = $1${dateFilter}${projectFilter}
      GROUP BY pa.project_id, p.name
      ORDER BY total_hours DESC
    `, dateParams);

    // Weekly trend (last 8 weeks)
    const weeklyTrend = await pool.query(`
      SELECT 
        date_trunc('week', pa.activity_date)::date as week_start,
        COUNT(*) as activities,
        COALESCE(SUM(pa.hours_spent), 0) as hours,
        COUNT(DISTINCT pa.user_email) as active_members
      FROM presales_activities pa
      WHERE pa.tenant_id = $1 AND pa.activity_date >= CURRENT_DATE - INTERVAL '8 weeks'${projectFilter}
      GROUP BY week_start
      ORDER BY week_start ASC
    `, projectId ? [tenantId, Number.parseInt(projectId, 10)] : [tenantId]);

    // Overall summary
    const summary = await pool.query(`
      SELECT 
        COUNT(*) as total_activities,
        COALESCE(SUM(pa.hours_spent), 0) as total_hours,
        COUNT(DISTINCT pa.user_email) as active_members,
        COUNT(DISTINCT pa.project_id) as active_projects,
        COUNT(CASE WHEN pa.activity_date = CURRENT_DATE THEN 1 END) as today_activities,
        COUNT(CASE WHEN pa.activity_date >= CURRENT_DATE - INTERVAL '7 days' THEN 1 END) as week_activities
      FROM presales_activities pa
      WHERE pa.tenant_id = $1${dateFilter}${projectFilter}
    `, dateParams);

    return NextResponse.json({
      summary: summary.rows[0],
      member_stats: memberStats.rows,
      type_breakdown: typeBreakdown.rows,
      project_stats: projectStats.rows,
      weekly_trend: weeklyTrend.rows,
    });
  } catch (error: any) {
    console.error('Error fetching team performance:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
