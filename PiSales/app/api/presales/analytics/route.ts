import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

// GET /api/presales/analytics - Get presales analytics data
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const userEmail = searchParams.get('user_email');
  const projectId = searchParams.get('project_id');

  if (!userEmail) {
    return NextResponse.json({ error: 'user_email is required' }, { status: 400 });
  }

  try {
    const projectFilter = projectId ? 'AND project_id = $1' : '';
    const params = projectId ? [projectId] : [];

    // Win/Loss stats
    const outcomeStats = await platformPool.query(
      `SELECT 
        outcome,
        COUNT(*) as count,
        COALESCE(SUM(value), 0) as total_value,
        COALESCE(AVG(value), 0) as avg_value,
        COALESCE(AVG(estimated_monthly_cost), 0) as avg_monthly_cost
      FROM deals
      WHERE outcome IS NOT NULL ${projectFilter}
      GROUP BY outcome`,
      params
    );

    // Industry breakdown
    const industryStats = await platformPool.query(
      `SELECT 
        COALESCE(industry, 'Unspecified') as industry,
        COUNT(*) as total_deals,
        COUNT(CASE WHEN outcome = 'won' THEN 1 END) as won,
        COUNT(CASE WHEN outcome = 'lost' THEN 1 END) as lost,
        COALESCE(SUM(value), 0) as total_value,
        CASE WHEN COUNT(CASE WHEN outcome IN ('won','lost') THEN 1 END) > 0
          THEN ROUND(COUNT(CASE WHEN outcome = 'won' THEN 1 END)::numeric / 
                COUNT(CASE WHEN outcome IN ('won','lost') THEN 1 END) * 100)
          ELSE 0 END as win_rate
      FROM deals
      WHERE outcome IS NOT NULL ${projectFilter}
      GROUP BY industry
      ORDER BY total_deals DESC`,
      params
    );

    // Cloud services popularity
    const cloudServicesRaw = await platformPool.query(
      `SELECT unnest(cloud_services) as service, COUNT(*) as count,
        COUNT(CASE WHEN outcome = 'won' THEN 1 END) as won_count
      FROM deals
      WHERE cloud_services IS NOT NULL AND outcome IS NOT NULL ${projectFilter}
      GROUP BY service
      ORDER BY count DESC
      LIMIT 15`,
      params
    );

    // Stage distribution
    const stageStats = await platformPool.query(
      `SELECT stage, COUNT(*) as count, COALESCE(SUM(value), 0) as total_value
      FROM deals WHERE 1=1 ${projectFilter}
      GROUP BY stage ORDER BY count DESC`,
      params
    );

    // Time-to-close metrics
    const timeMetrics = await platformPool.query(
      `SELECT 
        outcome,
        COALESCE(AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 86400), 0) as avg_days_to_close,
        COALESCE(MIN(EXTRACT(EPOCH FROM (closed_at - created_at)) / 86400), 0) as min_days,
        COALESCE(MAX(EXTRACT(EPOCH FROM (closed_at - created_at)) / 86400), 0) as max_days
      FROM deals
      WHERE outcome IS NOT NULL AND closed_at IS NOT NULL ${projectFilter}
      GROUP BY outcome`,
      params
    );

    // Common competitors
    const competitorStats = await platformPool.query(
      `SELECT unnest(competitors) as competitor, COUNT(*) as count,
        COUNT(CASE WHEN outcome = 'won' THEN 1 END) as won_against,
        COUNT(CASE WHEN outcome = 'lost' THEN 1 END) as lost_to
      FROM deals
      WHERE competitors IS NOT NULL AND outcome IS NOT NULL ${projectFilter}
      GROUP BY competitor
      ORDER BY count DESC
      LIMIT 10`,
      params
    );

    // Recent outcomes
    const recentOutcomes = await platformPool.query(
      `SELECT id, name, client_name, value, outcome, industry, cloud_services,
        estimated_monthly_cost, lessons_learned, closed_at, created_at
      FROM deals
      WHERE outcome IS NOT NULL ${projectFilter}
      ORDER BY COALESCE(closed_at, updated_at) DESC
      LIMIT 10`,
      params
    );

    // KPIs
    const totalDeals = await platformPool.query(
      `SELECT COUNT(*) as total FROM deals WHERE 1=1 ${projectFilter}`, params
    );
    const closedDeals = await platformPool.query(
      `SELECT COUNT(*) as total FROM deals WHERE outcome IS NOT NULL ${projectFilter}`, params
    );
    const wonDeals = await platformPool.query(
      `SELECT COUNT(*) as total, COALESCE(SUM(value), 0) as revenue FROM deals WHERE outcome = 'won' ${projectFilter}`, params
    );
    const avgCycleTime = await platformPool.query(
      `SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 86400), 0) as avg_days
      FROM deals WHERE closed_at IS NOT NULL ${projectFilter}`, params
    );

    const totalCount = Number.parseInt(totalDeals.rows[0]?.total || '0');
    const closedCount = Number.parseInt(closedDeals.rows[0]?.total || '0');
    const wonCount = Number.parseInt(wonDeals.rows[0]?.total || '0');
    const wonRevenue = Number.parseFloat(wonDeals.rows[0]?.revenue || '0');
    const winRate = closedCount > 0 ? Math.round((wonCount / closedCount) * 100) : 0;

    return NextResponse.json({
      kpis: {
        total_deals: totalCount,
        closed_deals: closedCount,
        won_deals: wonCount,
        won_revenue: wonRevenue,
        win_rate: winRate,
        avg_cycle_days: Math.round(Number.parseFloat(avgCycleTime.rows[0]?.avg_days || '0')),
        pipeline_value: Number.parseFloat(
          (await platformPool.query(
            `SELECT COALESCE(SUM(value), 0) as total FROM deals WHERE outcome IS NULL ${projectFilter}`, params
          )).rows[0]?.total || '0'
        ),
      },
      outcome_stats: outcomeStats.rows,
      industry_stats: industryStats.rows,
      cloud_services: cloudServicesRaw.rows,
      stage_stats: stageStats.rows,
      time_metrics: timeMetrics.rows,
      competitor_stats: competitorStats.rows,
      recent_outcomes: recentOutcomes.rows,
    });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
