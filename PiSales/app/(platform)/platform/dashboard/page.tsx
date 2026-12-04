"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import ProjectDatesCard from "@/components/Common/ProjectDatesCard";
import { Bot, PenTool, MessageSquare, Activity, ArrowRight, Cloud, ChevronRight, Check, FileText, User, CheckCircle, XCircle, Bell, AlertCircle, TrendingUp } from "lucide-react";
import LoadingSpinner from "@/components/Common/LoadingSpinner";
import EmptyState from "@/components/Common/EmptyState";

const API_BASE_URL = '';

type CloudProvider = 'gcp' | 'aws' | 'azure';

interface Project {
  id: number;
  name: string;
  client_name: string;
  provider: CloudProvider;
  purpose: string;
  description: string;
  architects: string;
  created_at: string;
  updated_at: string;
  service_account_loaded: boolean;
  icon_url?: string;
  status?: 'ongoing' | 'closed';
  closed_at?: string;
}

interface RecentActivity {
  id: number;
  action_type: string;
  action_description: string;
  user_name?: string;
  user_email: string;
  entity_type?: string;
  entity_name?: string;
  created_at: string;
}

interface Alert {
  id: number;
  alert_type: string;
  title: string;
  message?: string;
  from_user_name?: string;
  from_user_email?: string;
  project_id?: number;
  deal_id?: number;
  entity_type?: string;
  entity_id?: string;
  is_read: boolean;
  created_at: string;
}

export default function ProjectDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [kpis, setKpis] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Wait until auth context has provided the user — without this, an early
    // pass with user.email undefined would set isLoading=false and the
    // subsequent fetch run would briefly render the "No Project Selected"
    // empty state while the API call is in flight.
    if (!user?.email) return;

    const projectIdStr = localStorage.getItem('selectedProjectId');
    if (!projectIdStr) {
      // No project chosen at all — show empty state cleanly.
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const loadProject = async () => {
      // Re-assert loading at the start of every fetch attempt so the empty
      // state never flashes between user.email arriving and the project
      // response landing.
      setIsLoading(true);

      const projectId = Number.parseInt(projectIdStr, 10);
      try {
        const projectRes = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
        if (cancelled) return;
        if (projectRes.ok) {
          const projectData = await projectRes.json();
          if (cancelled) return;
          setProject(projectData);

          const kpisRes = await fetch(`${API_BASE_URL}/api/presales/kpis?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}`);
          if (!cancelled && kpisRes.ok) {
            const kpisData = await kpisRes.json();
            if (!cancelled) setKpis(kpisData);
          }

          // Load recent activities
          const activitiesRes = await fetch(`${API_BASE_URL}/api/activities?project_id=${projectId}&limit=10`);
          if (!cancelled && activitiesRes.ok) {
            const activitiesData = await activitiesRes.json();
            if (!cancelled) setActivities(activitiesData);
          }

          // Load alerts
          const alertsRes = await fetch(`${API_BASE_URL}/api/alerts?user_email=${encodeURIComponent(user.email)}&limit=10`);
          if (!cancelled && alertsRes.ok) {
            const alertsData = await alertsRes.json();
            if (!cancelled) {
              setAlerts(alertsData);
              setUnreadCount(alertsData.filter((a: Alert) => !a.is_read).length);
            }
          }

          if (!cancelled) setIsLoading(false);
        } else {
          // Project ID stored but the API rejected it (deleted / no access) —
          // clear it so the user is taken back to the org list cleanly.
          localStorage.removeItem('selectedProjectId');
          if (!cancelled) setIsLoading(false);
        }
      } catch (err) {
        console.error('Failed to load project:', err);
        if (!cancelled) setIsLoading(false);
      }
    };

    loadProject();
    return () => {
      cancelled = true;
    };
  }, [router, user?.email]);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'deal_created': return <FileText className="w-4 h-4 text-green-600" />;
      case 'document_uploaded': return <FileText className="w-4 h-4 text-blue-600" />;
      case 'comment': return <MessageSquare className="w-4 h-4 text-purple-600" />;
      case 'mention': return <User className="w-4 h-4 text-amber-600" />;
      case 'stage_changed': return <ArrowRight className="w-4 h-4 text-indigo-600" />;
      case 'architecture': return <PenTool className="w-4 h-4" />;
      case 'infrastructure': return <Cloud className="w-4 h-4" />;
      default: return <Activity className="w-4 h-4" />;
    }
  };

  const handleMarkAllRead = async () => {
    if (!user?.email) return;
    try {
      await fetch(`${API_BASE_URL}/api/alerts`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_email: user.email, mark_all_read: true })
      });
      setAlerts(alerts.map(a => ({ ...a, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark alerts as read:', err);
    }
  };

  const formatTimeAgo = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const handleAlertClick = async (alert: Alert) => {
    // Mark alert as read
    if (!alert.is_read && user?.email) {
      try {
        await fetch(`${API_BASE_URL}/api/alerts`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ alert_ids: [alert.id], user_email: user.email })
        });
        setAlerts(alerts.map(a => a.id === alert.id ? { ...a, is_read: true } : a));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch (err) {
        console.error('Failed to mark alert as read:', err);
      }
    }

    // Navigate based on alert type and entity
    if (alert.entity_type === 'deal' && alert.deal_id) {
      // Store the deal ID to open when navigating to presales cycle
      localStorage.setItem('openDealId', alert.deal_id.toString());
      router.push('/platform/presales-cycle');
    } else if (alert.project_id) {
      // Navigate to project dashboard
      localStorage.setItem('selectedProjectId', alert.project_id.toString());
      router.push('/platform/dashboard');
    }
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-96"><LoadingSpinner message="Loading project dashboard..." /></div>;
  }

  if (!project) {
    return (
      <div className="flex items-center justify-center h-96">
        <EmptyState
          icon={<FileText className="w-8 h-8 text-amber-600" />}
          title="No Project Selected"
          description="Select a project from the sidebar to view its dashboard, or create a new one."
        />
      </div>
    );
  }

  const isProjectActive = project.status !== 'closed';

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{project.name} dashboard</h1>

      {/* KPIs - Improved Grid Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Number of Deals */}
        <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl border border-slate-200 p-5 h-[120px] relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute top-4 left-4">
            <FileText className="w-6 h-6 text-slate-400" />
          </div>
          <div className="pt-8">
            <div className="flex items-end gap-2">
              <p className="text-3xl font-bold text-slate-900">{kpis?.active_deals || 0}</p>
              <span className="flex items-center text-xs text-green-600 mb-1"><TrendingUp className="w-3 h-3 mr-0.5" />+2</span>
            </div>
            <p className="text-sm text-slate-500 mt-1">Active Deals</p>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" style={{ width: '65%' }} />
        </div>
        
        {/* Number of Recommendations */}
        <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl border border-slate-200 p-5 h-[120px] relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute top-4 left-4">
            <Bot className="w-6 h-6 text-slate-400" />
          </div>
          <div className="pt-8">
            <div className="flex items-end gap-2">
              <p className="text-3xl font-bold text-slate-900">{kpis?.ai_insights || 0}</p>
              <span className="flex items-center text-xs text-green-600 mb-1"><TrendingUp className="w-3 h-3 mr-0.5" />+5</span>
            </div>
            <p className="text-sm text-slate-500 mt-1">AI Recommendations</p>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-pink-500" style={{ width: '80%' }} />
        </div>
        
        {/* Number of Tests */}
        <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl border border-slate-200 p-5 h-[120px] relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute top-4 left-4">
            <CheckCircle className="w-6 h-6 text-slate-400" />
          </div>
          <div className="pt-8">
            <div className="flex items-end gap-2">
              <p className="text-3xl font-bold text-slate-900">{kpis?.tests_count || 0}</p>
              <span className="flex items-center text-xs text-slate-500 mb-1">—</span>
            </div>
            <p className="text-sm text-slate-500 mt-1">Solution Tests</p>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-green-500 to-emerald-500" style={{ width: '40%' }} />
        </div>
      </div>

      {/* Second Row KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Architect */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Architect</span>
            <User className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-lg font-bold text-slate-900 truncate">
            {(() => {
              if (!project.architects) return 'Not assigned';
              try {
                const parsed = JSON.parse(project.architects);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const owner = parsed.find((a: any) => a.role === 'owner');
                  return owner?.name || parsed[0]?.name || 'Not assigned';
                }
                return 'Not assigned';
              } catch {
                // Fallback for comma-separated format
                const first = project.architects.split(',')[0]?.trim();
                return first || 'Not assigned';
              }
            })()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Project lead</p>
        </div>
        
        {/* Project Status */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Project Status</span>
            {isProjectActive ? <CheckCircle className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-red-400" />}
          </div>
          <p className={`text-2xl font-bold ${isProjectActive ? 'text-green-600' : 'text-red-500'}`}>
            {isProjectActive ? 'Ongoing' : 'Closed'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Current state</p>
        </div>
        
        <ProjectDatesCard project={project} />
      </div>

      {/* Recent Activity & Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2"><Activity className="w-5 h-5 text-slate-700" /><h2 className="font-semibold text-slate-900">Recent Activity</h2></div>
          </div>
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {activities.length > 0 ? activities.map((activity) => (
              <div key={activity.id} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center">{getActivityIcon(activity.action_type)}</div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{activity.action_description}</p>
                    <p className="text-xs text-slate-500">{activity.user_name || activity.user_email} • {formatTimeAgo(activity.created_at)}</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            )) : (
              <div className="p-8 text-center text-slate-500"><Activity className="w-8 h-8 mx-auto mb-2 text-slate-300" /><p className="text-sm">No recent activity</p></div>
            )}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="bg-slate-900 rounded-xl p-6 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center"><Bell className="w-5 h-5" /></div>
              <h3 className="font-semibold">Alerts & Actions</h3>
            </div>
            {unreadCount > 0 && (
              <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">{unreadCount}</span>
            )}
          </div>
          {alerts.length > 0 ? (
            <div className="space-y-3 max-h-48 overflow-y-auto mb-4">
              {alerts.slice(0, 5).map((alert) => (
                <div 
                  key={alert.id} 
                  className={`p-3 rounded-lg cursor-pointer hover:bg-white/20 transition-colors ${alert.is_read ? 'bg-white/5' : 'bg-white/10'}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleAlertClick(alert)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleAlertClick(alert); } }}
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle className={`w-4 h-4 mt-0.5 ${alert.is_read ? 'text-slate-400' : 'text-amber-400'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{alert.title}</p>
                      {alert.message && <p className="text-xs text-slate-400 truncate mt-0.5">{alert.message}</p>}
                      <p className="text-xs text-slate-500 mt-1">{formatTimeAgo(alert.created_at)}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 text-sm mb-4">No alerts yet. You'll see mentions and important notifications here.</p>
          )}
          {alerts.length > 0 && unreadCount > 0 && (
            <button onClick={handleMarkAllRead} className="w-full py-2.5 bg-white/10 text-white rounded-lg font-medium hover:bg-white/20 transition-colors flex items-center justify-center gap-2">
              <Check className="w-4 h-4" /> Mark All as Read
            </button>
          )}
        </motion.div>
      </div>

    </div>
  );
}
