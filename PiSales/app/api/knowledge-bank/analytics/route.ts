/**
 * Knowledge Bank Analytics API
 * GET /api/knowledge-bank/analytics - Get stats and analytics
 */

import { NextRequest, NextResponse } from 'next/server';
import { platformPool } from '@/lib/database/platform-db';
import { getAuthFromRequest } from '@/lib/auth/middleware';

function getUserFromRequest(request: NextRequest): string | null {
  const iapEmail = request.headers.get('X-Goog-Authenticated-User-Email');
  if (iapEmail) {
    return iapEmail.replace('accounts.google.com:', '');
  }
  const url = new URL(request.url);
  return url.searchParams.get('user_email');
}

// GET - Get knowledge bank statistics
export async function GET(request: NextRequest) {
  const auth = await getAuthFromRequest(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedEmail = getUserFromRequest(request);
  const url = new URL(request.url);
  const tenantId = url.searchParams.get('tenant_id');

  if (requestedEmail && requestedEmail.toLowerCase() !== auth.email.toLowerCase()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!tenantId) {
    return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 });
  }

  if (!auth.tenantId || auth.tenantId !== tenantId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const client = await platformPool.connect();

    try {
      // Get basic stats
      const statsResult = await client.query(
        `SELECT 
           COUNT(*)::INTEGER as total,
           COUNT(*) FILTER (WHERE approved = TRUE)::INTEGER as approved,
           COUNT(*) FILTER (WHERE approved = FALSE)::INTEGER as draft,
           COUNT(*) FILTER (WHERE updated_at < NOW() - INTERVAL '6 months')::INTEGER as stale_count,
           COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::INTEGER as new_this_week,
           COALESCE(AVG(win_rate) FILTER (WHERE win_rate IS NOT NULL), 0)::DECIMAL as avg_win_rate
         FROM knowledge_bank
         WHERE tenant_id = $1`,
        [tenantId]
      );

      const stats = statsResult.rows[0];

      // Get top categories
      const categoriesResult = await client.query(
        `SELECT category as name, COUNT(*)::INTEGER as count
         FROM knowledge_bank
         WHERE tenant_id = $1 AND category IS NOT NULL
         GROUP BY category
         ORDER BY count DESC
         LIMIT 5`,
        [tenantId]
      );

      // Get usage trends (last 30 days)
      const usageResult = await client.query(
        `SELECT 
           DATE(created_at) as date,
           COUNT(*)::INTEGER as events,
           event_type
         FROM knowledge_usage_events kue
         INNER JOIN knowledge_bank kb ON kue.knowledge_bank_id = kb.id
         WHERE kb.tenant_id = $1
         AND kue.created_at > NOW() - INTERVAL '30 days'
         GROUP BY DATE(created_at), event_type
         ORDER BY date DESC`,
        [tenantId]
      );

      // Get most used entries
      const topEntriesResult = await client.query(
        `SELECT id, question, usage_count, win_rate
         FROM knowledge_bank
         WHERE tenant_id = $1
         ORDER BY usage_count DESC
         LIMIT 5`,
        [tenantId]
      );

      // Calculate coverage (placeholder - would need RFP question analysis)
      const coverage = Math.min(Math.round((stats.total / 100) * 100), 100);

      return NextResponse.json({
        stats: {
          total: stats.total,
          approved: stats.approved,
          draft: stats.draft,
          coverage,
          newThisWeek: stats.new_this_week,
          staleCount: stats.stale_count,
          avgWinRate: Math.round(stats.avg_win_rate || 0),
        },
        topCategories: categoriesResult.rows,
        usageTrends: usageResult.rows,
        topEntries: topEntriesResult.rows,
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error fetching analytics:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
