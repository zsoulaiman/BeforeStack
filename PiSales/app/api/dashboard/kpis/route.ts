import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userEmail = searchParams.get('user_email');
    const projectId = searchParams.get('project_id');

    if (!userEmail) {
      return NextResponse.json({ error: 'user_email required' }, { status: 400 });
    }

    const kpis: Record<string, any> = {};

    // Pipeline value & deal counts
    try {
      const dealRes = await platformPool.query(
        `SELECT 
          COUNT(*)::int as total_deals,
          COUNT(CASE WHEN outcome = 'won' THEN 1 END)::int as won_deals,
          COUNT(CASE WHEN outcome = 'lost' THEN 1 END)::int as lost_deals,
          COUNT(CASE WHEN outcome IS NULL OR outcome = '' THEN 1 END)::int as active_deals,
          COALESCE(SUM(CASE WHEN outcome IS NULL OR outcome = '' THEN value ELSE 0 END), 0)::float as pipeline_value,
          COALESCE(SUM(CASE WHEN outcome = 'won' THEN value ELSE 0 END), 0)::float as won_value,
          COALESCE(AVG(CASE WHEN outcome = 'won' THEN value END), 0)::float as avg_deal_size
        FROM presales_deals
        ${projectId ? 'WHERE project_id = $1' : ''}`,
        projectId ? [projectId] : []
      );
      const ds = dealRes.rows[0];
      kpis.pipeline_value = ds?.pipeline_value || 0;
      kpis.won_value = ds?.won_value || 0;
      kpis.total_deals = ds?.total_deals || 0;
      kpis.won_deals = ds?.won_deals || 0;
      kpis.lost_deals = ds?.lost_deals || 0;
      kpis.active_deals = ds?.active_deals || 0;
      kpis.avg_deal_size = Math.round(ds?.avg_deal_size || 0);
      kpis.win_rate = kpis.total_deals > 0 
        ? Math.round((kpis.won_deals / Math.max(kpis.won_deals + kpis.lost_deals, 1)) * 100) 
        : 0;
    } catch { 
      kpis.pipeline_value = 0;
      kpis.won_value = 0;
      kpis.total_deals = 0;
      kpis.won_deals = 0;
      kpis.lost_deals = 0;
      kpis.active_deals = 0;
      kpis.avg_deal_size = 0;
      kpis.win_rate = 0;
    }

    // Architecture count
    try {
      const archRes = await platformPool.query(
        `SELECT COUNT(*)::int as count FROM designer_architectures
         ${projectId ? 'WHERE project_id = $1' : ''}`,
        projectId ? [projectId] : []
      );
      kpis.total_architectures = archRes.rows[0]?.count || 0;
    } catch {
      kpis.total_architectures = 0;
    }

    // Knowledge bank stats
    try {
      const kbRes = await platformPool.query(`SELECT COUNT(*)::int as count FROM knowledge_bank`);
      kpis.kb_entries = kbRes.rows[0]?.count || 0;
    } catch {
      kpis.kb_entries = 0;
    }

    // Solution patterns
    try {
      const patRes = await platformPool.query(`SELECT COUNT(*)::int as count FROM solution_patterns`);
      kpis.solution_patterns = patRes.rows[0]?.count || 0;
    } catch {
      kpis.solution_patterns = 0;
    }

    // Documentation count
    try {
      const docRes = await platformPool.query(`SELECT COUNT(*)::int as count FROM architecture_documentations`);
      kpis.total_docs = docRes.rows[0]?.count || 0;
    } catch {
      kpis.total_docs = 0;
    }

    // Recent activity (last 7 days)
    try {
      const recentRes = await platformPool.query(
        `SELECT COUNT(*)::int as count FROM presales_deals 
         WHERE created_at >= NOW() - INTERVAL '7 days'
         ${projectId ? 'AND project_id = $1' : ''}`,
        projectId ? [projectId] : []
      );
      kpis.new_deals_this_week = recentRes.rows[0]?.count || 0;
    } catch {
      kpis.new_deals_this_week = 0;
    }

    // Stage distribution for pipeline chart
    try {
      const stageRes = await platformPool.query(
        `SELECT stage, COUNT(*)::int as count, COALESCE(SUM(value), 0)::float as value
         FROM presales_deals 
         WHERE outcome IS NULL OR outcome = ''
         ${projectId ? 'AND project_id = $1' : ''}
         GROUP BY stage ORDER BY count DESC`,
        projectId ? [projectId] : []
      );
      kpis.stage_distribution = stageRes.rows || [];
    } catch {
      kpis.stage_distribution = [];
    }

    // Top clients by value
    try {
      const clientRes = await platformPool.query(
        `SELECT client_name, COUNT(*)::int as deal_count, COALESCE(SUM(value), 0)::float as total_value
         FROM presales_deals 
         ${projectId ? 'WHERE project_id = $1' : ''}
         GROUP BY client_name ORDER BY total_value DESC LIMIT 5`,
        projectId ? [projectId] : []
      );
      kpis.top_clients = clientRes.rows || [];
    } catch {
      kpis.top_clients = [];
    }

    return NextResponse.json(kpis);
  } catch (error) {
    console.error('Dashboard KPIs error:', error);
    return NextResponse.json({ error: 'Failed to fetch KPIs' }, { status: 500 });
  }
}
