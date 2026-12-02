"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Trophy, XCircle, Clock, Beaker, DollarSign, TrendingUp,
  BarChart3, Target, Users, Building2, Cloud, Lightbulb,
  Loader2, ArrowUpRight, ArrowDownRight, Minus
} from 'lucide-react';

const API_BASE_URL = '';

interface AnalyticsData {
  kpis: {
    total_deals: number;
    closed_deals: number;
    won_deals: number;
    won_revenue: number;
    win_rate: number;
    avg_cycle_days: number;
    pipeline_value: number;
  };
  outcome_stats: Array<{ outcome: string; count: string; total_value: string; avg_value: string }>;
  industry_stats: Array<{ industry: string; total_deals: string; won: string; lost: string; total_value: string; win_rate: string }>;
  cloud_services: Array<{ service: string; count: string; won_count: string }>;
  stage_stats: Array<{ stage: string; count: string; total_value: string }>;
  time_metrics: Array<{ outcome: string; avg_days_to_close: string; min_days: string; max_days: string }>;
  competitor_stats: Array<{ competitor: string; count: string; won_against: string; lost_to: string }>;
  recent_outcomes: Array<{
    id: number; name: string; client_name: string; value: number;
    outcome: string; industry: string; cloud_services: string[];
    estimated_monthly_cost: number; lessons_learned: string;
    closed_at: string; created_at: string;
  }>;
}

interface PresalesAnalyticsProps {
  userEmail: string;
  projectId: number;
}

const OUTCOME_CONFIG: Record<string, { label: string; color: string; bg: string; icon: React.ElementType }> = {
  won: { label: 'Won', color: '#10b981', bg: '#d1fae5', icon: Trophy },
  lost: { label: 'Lost', color: '#ef4444', bg: '#fee2e2', icon: XCircle },
  postponed: { label: 'Postponed', color: '#f59e0b', bg: '#fef3c7', icon: Clock },
  poc_requested: { label: 'POC', color: '#6366f1', bg: '#e0e7ff', icon: Beaker },
};

const formatCurrency = (value: number) => {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);
};

export default function PresalesAnalytics({ userEmail, projectId }: PresalesAnalyticsProps) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/presales/analytics?user_email=${encodeURIComponent(userEmail)}&project_id=${projectId}`
      );
      if (res.ok) {
        setData(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setLoading(false);
    }
  }, [userEmail, projectId]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-20">
        <BarChart3 className="w-12 h-12 mx-auto mb-3 text-slate-300" />
        <p className="text-slate-500">Failed to load analytics data</p>
      </div>
    );
  }

  const { kpis, outcome_stats, industry_stats, cloud_services, competitor_stats, recent_outcomes, time_metrics } = data;

  // Calculate bar chart max for proportional widths
  const maxIndustryDeals = Math.max(...industry_stats.map(i => Number.parseInt(i.total_deals) || 1), 1);
  const maxServiceCount = Math.max(...cloud_services.map(s => Number.parseInt(s.count) || 1), 1);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-4">
        <KPICard
          title="Win Rate"
          value={`${kpis.win_rate}%`}
          subtitle={`${kpis.won_deals} won / ${kpis.closed_deals} closed`}
          icon={Target}
          color="#10b981"
          trend={kpis.win_rate >= 50 ? 'up' : kpis.win_rate > 0 ? 'down' : 'neutral'}
        />
        <KPICard
          title="Revenue Won"
          value={formatCurrency(kpis.won_revenue)}
          subtitle={`${kpis.won_deals} deals closed`}
          icon={DollarSign}
          color="#3b82f6"
          trend="up"
        />
        <KPICard
          title="Pipeline Value"
          value={formatCurrency(kpis.pipeline_value)}
          subtitle={`${kpis.total_deals - kpis.closed_deals} active deals`}
          icon={TrendingUp}
          color="#8b5cf6"
          trend="neutral"
        />
        <KPICard
          title="Avg. Cycle Time"
          value={`${kpis.avg_cycle_days} days`}
          subtitle="From creation to close"
          icon={Clock}
          color="#f59e0b"
          trend={kpis.avg_cycle_days <= 30 ? 'up' : 'down'}
        />
      </div>

      {/* Outcome Distribution + Time Metrics */}
      <div className="grid grid-cols-2 gap-6">
        {/* Outcome Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Outcome Distribution</h3>
          {outcome_stats.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No closed deals yet</p>
          ) : (
            <div className="space-y-3">
              {outcome_stats.map(stat => {
                const cfg = OUTCOME_CONFIG[stat.outcome] || { label: stat.outcome, color: '#64748b', bg: '#f1f5f9', icon: Minus };
                const count = Number.parseInt(stat.count);
                const totalClosed = outcome_stats.reduce((sum, s) => sum + Number.parseInt(s.count), 0);
                const pct = totalClosed > 0 ? Math.round((count / totalClosed) * 100) : 0;
                return (
                  <div key={stat.outcome}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <cfg.icon className="w-4 h-4" style={{ color: cfg.color }} />
                        {cfg.label}
                      </span>
                      <span className="text-slate-500">{count} ({pct}%) — {formatCurrency(Number.parseFloat(stat.total_value))}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: cfg.color }}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Time to Close */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Time to Close (Days)</h3>
          {time_metrics.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No timing data available</p>
          ) : (
            <div className="space-y-4">
              {time_metrics.map(tm => {
                const cfg = OUTCOME_CONFIG[tm.outcome] || { label: tm.outcome, color: '#64748b', bg: '#f1f5f9', icon: Minus };
                return (
                  <div key={tm.outcome} className="p-3 rounded-lg" style={{ backgroundColor: cfg.bg }}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium flex items-center gap-1" style={{ color: cfg.color }}>
                        <cfg.icon className="w-4 h-4" /> {cfg.label}
                      </span>
                      <span className="text-lg font-bold text-slate-900">
                        {Math.round(Number.parseFloat(tm.avg_days_to_close))} avg
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-slate-500">
                      <span>Min: {Math.round(Number.parseFloat(tm.min_days))}d</span>
                      <span>Max: {Math.round(Number.parseFloat(tm.max_days))}d</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Industry Intelligence + Cloud Services */}
      <div className="grid grid-cols-2 gap-6">
        {/* Industry Win Rates */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-500" /> Win Rate by Industry
          </h3>
          {industry_stats.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No industry data yet</p>
          ) : (
            <div className="space-y-3">
              {industry_stats.map(ind => {
                const totalDeals = Number.parseInt(ind.total_deals);
                const winRate = Number.parseInt(ind.win_rate);
                return (
                  <div key={ind.industry}>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="font-medium text-slate-700">{ind.industry}</span>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold ${winRate >= 50 ? 'text-emerald-600' : 'text-red-500'}`}>
                          {winRate}%
                        </span>
                        <span className="text-slate-400 text-xs">{totalDeals} deals</span>
                      </div>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: winRate >= 50 ? '#10b981' : winRate >= 30 ? '#f59e0b' : '#ef4444' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(totalDeals / maxIndustryDeals) * 100}%` }}
                        transition={{ duration: 0.5 }}
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                      <span className="text-emerald-600">{ind.won} won</span>
                      <span className="text-red-500">{ind.lost} lost</span>
                      <span>{formatCurrency(Number.parseFloat(ind.total_value))}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cloud Services Popularity */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <Cloud className="w-4 h-4 text-slate-500" /> Most Used Cloud Services
          </h3>
          {cloud_services.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No cloud services data</p>
          ) : (
            <div className="space-y-2.5">
              {cloud_services.slice(0, 10).map((svc, idx) => {
                const count = Number.parseInt(svc.count);
                const wonCount = Number.parseInt(svc.won_count);
                const winPct = count > 0 ? Math.round((wonCount / count) * 100) : 0;
                return (
                  <div key={svc.service} className="flex items-center gap-3">
                    <span className="w-6 text-xs text-slate-400 text-right">{idx + 1}</span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-sm mb-0.5">
                        <span className="font-medium text-slate-700">{svc.service}</span>
                        <span className="text-xs text-slate-500">{count} deals ({winPct}% win)</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-blue-500"
                          initial={{ width: 0 }}
                          animate={{ width: `${(count / maxServiceCount) * 100}%` }}
                          transition={{ duration: 0.5, delay: idx * 0.05 }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Competitor Intelligence */}
      {competitor_stats.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-slate-500" /> Competitor Intelligence
          </h3>
          <div className="grid grid-cols-2 gap-4">
            {competitor_stats.map(comp => {
              const total = Number.parseInt(comp.count);
              const wonAgainst = Number.parseInt(comp.won_against);
              const lostTo = Number.parseInt(comp.lost_to);
              const winRate = total > 0 ? Math.round((wonAgainst / total) * 100) : 0;
              return (
                <div key={comp.competitor} className="p-3 bg-slate-50 rounded-xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-slate-800">{comp.competitor}</span>
                    <span className={`text-sm font-bold ${winRate >= 50 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {winRate}% win
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-emerald-600">{wonAgainst} won</span>
                    <span className="text-red-500">{lostTo} lost</span>
                    <span className="text-slate-400">{total} encounters</span>
                  </div>
                  <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${winRate}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Outcomes with Lessons */}
      {recent_outcomes.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-500" /> Recent Outcomes & Lessons
          </h3>
          <div className="space-y-3">
            {recent_outcomes.map(deal => {
              const cfg = OUTCOME_CONFIG[deal.outcome] || { label: deal.outcome, color: '#64748b', bg: '#f1f5f9', icon: Minus };
              return (
                <div key={deal.id} className="p-3 rounded-lg border border-slate-100 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{ color: cfg.color, backgroundColor: cfg.bg }}>
                        {cfg.label}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{deal.name}</span>
                      <span className="text-xs text-slate-500">— {deal.client_name}</span>
                    </div>
                    <span className="text-sm font-semibold text-slate-700">{formatCurrency(deal.value)}</span>
                  </div>
                  {deal.lessons_learned && (
                    <p className="text-xs text-slate-600 mt-1 flex items-start gap-1">
                      <Lightbulb className="w-3 h-3 text-amber-500 mt-0.5 flex-shrink-0" />
                      <span className="line-clamp-2">{deal.lessons_learned}</span>
                    </p>
                  )}
                  {deal.cloud_services && deal.cloud_services.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {deal.cloud_services.slice(0, 5).map((s, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px]">{s}</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Reusable KPI Card
function KPICard({ title, value, subtitle, icon: Icon, color, trend }: {
  title: string; value: string; subtitle: string;
  icon: React.ElementType; color: string;
  trend: 'up' | 'down' | 'neutral';
}) {
  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -2 }}
      className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{title}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-col items-center gap-1">
          <div className="p-2 rounded-lg" style={{ backgroundColor: `${color}15` }}>
            <Icon className="w-5 h-5" style={{ color }} />
          </div>
          {trend === 'up' && <ArrowUpRight className="w-4 h-4 text-emerald-500" />}
          {trend === 'down' && <ArrowDownRight className="w-4 h-4 text-red-500" />}
        </div>
      </div>
    </motion.div>
  );
}
