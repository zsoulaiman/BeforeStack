"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { useAuth } from "@/app/context/AuthContext";
import { motion } from "framer-motion";
import {
  Users, Clock, BarChart3, TrendingUp, Calendar, Shield, Search,
  Loader2, ChevronDown, Filter, Eye, UserCheck, Briefcase, Target,
  Activity, ArrowUpRight, ArrowDownRight, Minus
} from "lucide-react";

interface MemberStat {
  user_email: string;
  user_name: string;
  total_activities: number;
  total_hours: number;
  projects_touched: number;
  positive_outcomes: number;
  negative_outcomes: number;
  last_activity_date: string | null;
  activity_types: string[];
}

interface TypeBreakdown {
  activity_type: string;
  count: number;
  total_hours: number;
}

interface ProjectStat {
  project_id: number;
  project_name: string;
  total_activities: number;
  total_hours: number;
  contributors: number;
}

interface WeeklyTrend {
  week_start: string;
  activities: number;
  hours: number;
  active_members: number;
}

interface Summary {
  total_activities: number;
  total_hours: number;
  active_members: number;
  active_projects: number;
  today_activities: number;
  week_activities: number;
}

interface TeamMember {
  membership_id: number;
  name: string;
  email: string;
  role: string;
  job_title: string | null;
  department: string | null;
  last_active_at: string | null;
  activity_count: number;
  total_hours: number;
  profile_picture: string | null;
}

const ACTIVITY_TYPE_LABELS: Record<string, { label: string; icon: string }> = {
  discovery_call: { label: 'Discovery Call', icon: '📞' },
  demo: { label: 'Demo', icon: '🎯' },
  proposal_writing: { label: 'Proposal Writing', icon: '📝' },
  architecture_design: { label: 'Architecture Design', icon: '🏗️' },
  rfp_response: { label: 'RFP Response', icon: '📋' },
  poc: { label: 'POC', icon: '🧪' },
  client_meeting: { label: 'Client Meeting', icon: '🤝' },
  internal_review: { label: 'Internal Review', icon: '👥' },
  cost_estimation: { label: 'Cost Estimation', icon: '💰' },
  research: { label: 'Research', icon: '🔍' },
  documentation: { label: 'Documentation', icon: '📄' },
  other: { label: 'Other', icon: '📌' },
};

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-amber-100 text-amber-800',
  admin: 'bg-red-100 text-red-700',
  manager: 'bg-purple-100 text-purple-700',
  member: 'bg-blue-100 text-blue-700',
  viewer: 'bg-gray-100 text-gray-600',
};

export default function TeamDashboardPage() {
  const { user, currentTenantId, isManagerOrAbove } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'projects'>('overview');
  const [isLoading, setIsLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [memberStats, setMemberStats] = useState<MemberStat[]>([]);
  const [typeBreakdown, setTypeBreakdown] = useState<TypeBreakdown[]>([]);
  const [projectStats, setProjectStats] = useState<ProjectStat[]>([]);
  const [weeklyTrend, setWeeklyTrend] = useState<WeeklyTrend[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [dateRange, setDateRange] = useState('30d');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchPerformance = useCallback(async () => {
    if (!user?.email || !currentTenantId) return;
    setIsLoading(true);
    try {
      const dateFrom = dateRange === '7d' ? new Date(Date.now() - 7*86400000).toISOString().split('T')[0]
        : dateRange === '30d' ? new Date(Date.now() - 30*86400000).toISOString().split('T')[0]
        : dateRange === '90d' ? new Date(Date.now() - 90*86400000).toISOString().split('T')[0]
        : '';
      let url = `/api/team/performance?tenant_id=${encodeURIComponent(currentTenantId)}&user_email=${encodeURIComponent(user.email)}`;
      if (dateFrom) url += `&date_from=${dateFrom}`;
      
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary || null);
        setMemberStats(data.member_stats || []);
        setTypeBreakdown(data.type_breakdown || []);
        setProjectStats(data.project_stats || []);
        setWeeklyTrend(data.weekly_trend || []);
      }
    } catch (e) {
      console.error('Failed to fetch performance:', e);
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, currentTenantId, dateRange]);

  const fetchMembers = useCallback(async () => {
    if (!user?.email || !currentTenantId) return;
    try {
      const res = await fetch(`/api/team/members?tenant_id=${encodeURIComponent(currentTenantId)}&user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setTeamMembers(data.members || []);
      }
    } catch {}
  }, [user?.email, currentTenantId]);

  useEffect(() => { fetchPerformance(); }, [fetchPerformance]);
  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  // Access guard
  if (!isManagerOrAbove) {
    return (
      <div className="max-w-3xl mx-auto p-8 text-center">
        <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <Shield className="w-8 h-8 text-red-500" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Manager Access Required</h2>
        <p className="text-gray-500">This dashboard is only available to managers and administrators. Contact your team manager to get access.</p>
      </div>
    );
  }

  const maxHours = Math.max(...memberStats.map(m => Number(m.total_hours) || 0), 1);

  const filteredMembers = teamMembers.filter(m =>
    !searchQuery || m.name?.toLowerCase().includes(searchQuery.toLowerCase()) || m.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
              <Users className="w-5 h-5 text-purple-600" />
            </div>
            Team Dashboard
          </h1>
          <p className="text-sm text-gray-500 mt-1">Monitor team performance, activities, and presales progress</p>
        </div>
        <div className="flex items-center gap-2">
          {['7d', '30d', '90d', 'all'].map(range => (
            <button
              key={range}
              onClick={() => setDateRange(range)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                dateRange === range ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {range === '7d' ? '7 Days' : range === '30d' ? '30 Days' : range === '90d' ? '90 Days' : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total Activities', value: summary.total_activities, icon: BarChart3, color: 'text-blue-600 bg-blue-50' },
            { label: 'Total Hours', value: `${Number(summary.total_hours).toFixed(0)}h`, icon: Clock, color: 'text-purple-600 bg-purple-50' },
            { label: 'Active Members', value: summary.active_members, icon: UserCheck, color: 'text-green-600 bg-green-50' },
            { label: 'Active Projects', value: summary.active_projects, icon: Target, color: 'text-amber-600 bg-amber-50' },
            { label: 'This Week', value: summary.week_activities, icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50' },
            { label: 'Today', value: summary.today_activities, icon: Activity, color: 'text-pink-600 bg-pink-50' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${s.color}`}>
                  <s.icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-gray-900">{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {[
          { id: 'overview' as const, label: 'Team Overview', icon: BarChart3 },
          { id: 'members' as const, label: 'Team Members', icon: Users },
          { id: 'projects' as const, label: 'By Project', icon: Briefcase },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-16">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-purple-500 mb-3" />
          <p className="text-sm text-gray-500">Loading team data...</p>
        </div>
      ) : (
        <>
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Member Performance */}
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-500" /> Member Performance
                </h3>
                {memberStats.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">No activity data yet</p>
                ) : (
                  <div className="space-y-3">
                    {memberStats.map((m, i) => (
                      <div key={m.user_email} className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {(m.user_name || m.user_email)[0]?.toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-gray-900 truncate">{m.user_name || m.user_email}</span>
                            <span className="text-xs text-gray-500">{Number(m.total_hours).toFixed(1)}h · {m.total_activities} activities</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2">
                            <div
                              className="bg-gradient-to-r from-purple-500 to-indigo-500 h-2 rounded-full transition-all"
                              style={{ width: `${(Number(m.total_hours) / maxHours) * 100}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Activity Type Breakdown */}
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-500" /> Activity Breakdown
                </h3>
                {typeBreakdown.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">No data</p>
                ) : (
                  <div className="space-y-2.5">
                    {typeBreakdown.map(t => {
                      const config = ACTIVITY_TYPE_LABELS[t.activity_type] || { label: t.activity_type, icon: '📌' };
                      const maxCount = Math.max(...typeBreakdown.map(x => Number(x.count)), 1);
                      return (
                        <div key={t.activity_type} className="flex items-center gap-3">
                          <span className="text-lg w-6 text-center">{config.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs font-medium text-gray-700">{config.label}</span>
                              <span className="text-xs text-gray-500">{t.count} · {Number(t.total_hours).toFixed(1)}h</span>
                            </div>
                            <div className="w-full bg-gray-100 rounded-full h-1.5">
                              <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${(Number(t.count) / maxCount) * 100}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Weekly Trend */}
              <div className="bg-white rounded-xl border border-gray-200 p-6 lg:col-span-2">
                <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-green-500" /> Weekly Trend (Last 8 Weeks)
                </h3>
                {weeklyTrend.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">No trend data</p>
                ) : (
                  <div className="flex items-end gap-2 h-32">
                    {weeklyTrend.map((w, i) => {
                      const maxAct = Math.max(...weeklyTrend.map(x => Number(x.activities)), 1);
                      const height = (Number(w.activities) / maxAct) * 100;
                      return (
                        <div key={w.week_start} className="flex-1 flex flex-col items-center gap-1">
                          <span className="text-[10px] text-gray-500 font-medium">{w.activities}</span>
                          <div className="w-full bg-gray-100 rounded-t-lg relative" style={{ height: '100px' }}>
                            <div
                              className="absolute bottom-0 w-full bg-gradient-to-t from-green-500 to-emerald-400 rounded-t-lg transition-all"
                              style={{ height: `${height}%` }}
                            />
                          </div>
                          <span className="text-[9px] text-gray-400">
                            {new Date(w.week_start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Members Tab */}
          {activeTab === 'members' && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search members..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div className="grid gap-3">
                {filteredMembers.map(m => (
                  <div key={m.membership_id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4 hover:shadow-md transition-all">
                    <div className="w-12 h-12 bg-gradient-to-br from-purple-400 to-indigo-500 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
                      {m.profile_picture ? (
                        <Image src={m.profile_picture} alt="" width={48} height={48} unoptimized className="w-12 h-12 rounded-full object-cover" />
                      ) : (
                        (m.name || m.email)[0]?.toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-gray-900 text-sm">{m.name || m.email}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${ROLE_COLORS[m.role] || ROLE_COLORS.member}`}>
                          {m.role}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500">{m.email}</p>
                      {(m.job_title || m.department) && (
                        <p className="text-xs text-gray-400 mt-0.5">
                          {m.job_title}{m.job_title && m.department ? ' · ' : ''}{m.department}
                        </p>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-lg font-bold text-gray-900">{m.activity_count}</p>
                      <p className="text-xs text-gray-500">activities</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-lg font-bold text-gray-900">{Number(m.total_hours).toFixed(0)}h</p>
                      <p className="text-xs text-gray-500">hours</p>
                    </div>
                    <div className="text-right flex-shrink-0 min-w-[100px]">
                      <p className="text-xs text-gray-500">
                        {m.last_active_at ? `Active ${new Date(m.last_active_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'No activity'}
                      </p>
                    </div>
                  </div>
                ))}
                {filteredMembers.length === 0 && (
                  <div className="text-center py-12 text-gray-500">
                    <Users className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                    <p className="text-sm">No team members found</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Projects Tab */}
          {activeTab === 'projects' && (
            <div className="grid gap-3">
              {projectStats.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <Briefcase className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">No project activity data yet</p>
                </div>
              ) : (
                projectStats.map(p => {
                  const maxProjHours = Math.max(...projectStats.map(x => Number(x.total_hours)), 1);
                  return (
                    <div key={p.project_id} className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-all">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <h4 className="font-semibold text-gray-900">{p.project_name || `Project #${p.project_id}`}</h4>
                          <p className="text-xs text-gray-500">{p.contributors} contributors · {p.total_activities} activities</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-bold text-gray-900">{Number(p.total_hours).toFixed(0)}h</p>
                          <p className="text-xs text-gray-500">total hours</p>
                        </div>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-2">
                        <div className="bg-gradient-to-r from-amber-500 to-orange-500 h-2 rounded-full" style={{ width: `${(Number(p.total_hours) / maxProjHours) * 100}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
