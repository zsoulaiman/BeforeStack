"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Bot, PenTool, MessageSquare, Activity, ArrowRight, Calendar,
  Cloud, RefreshCw, ChevronRight, Share2, Copy, Check, FileText,
  Wifi, WifiOff, User, CheckCircle, XCircle, Clock, Bell, AlertCircle,
  ChevronDown, ChevronUp, AlertTriangle, TrendingUp, TrendingDown, Loader2, X
} from "lucide-react";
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

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '🔴' };
    case 'aws': return { name: 'AWS', icon: '🟠' };
    case 'azure': return { name: 'Azure', icon: '🔵' };
  }
};

const features = [
  { 
    title: "Chat with Diana", 
    description: "Ask questions about architecture, costs, and best practices", 
    icon: Bot, 
    path: "/platform/presales-bot", 
    stats: "AI Assistant",
    bgColor: "bg-gradient-to-br from-indigo-50 to-indigo-100",
    iconBg: "bg-indigo-600",
    borderColor: "border-indigo-200",
    time: "~2 min response"
  },
  { 
    title: "Design Architecture", 
    description: "Create and manage architecture diagrams", 
    icon: PenTool, 
    path: "/platform/design-architecture", 
    stats: "Visual Designer",
    bgColor: "bg-gradient-to-br from-emerald-50 to-emerald-100",
    iconBg: "bg-emerald-600",
    borderColor: "border-emerald-200",
    time: "5 min to create"
  },
  { 
    title: "Documentation", 
    description: "View and manage project documentation", 
    icon: FileText, 
    path: "/platform/documentation", 
    stats: "Project Docs",
    bgColor: "bg-gradient-to-br from-amber-50 to-amber-100",
    iconBg: "bg-amber-600",
    borderColor: "border-amber-200",
    time: "Quick access"
  },
];

// Toast notification component
const Toast = ({ message, type, onClose }: { message: string; type: 'success' | 'error'; onClose: () => void }) => (
  <motion.div
    initial={{ opacity: 0, y: -20, x: 20 }}
    animate={{ opacity: 1, y: 0, x: 0 }}
    exit={{ opacity: 0, y: -20, x: 20 }}
    className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg ${
      type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
    }`}
  >
    {type === 'success' ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
    <span className="font-medium">{message}</span>
    <button onClick={onClose} className="ml-2 hover:opacity-80"><X className="w-4 h-4" /></button>
  </motion.div>
);

export default function ProjectDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [kpis, setKpis] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connectionExpanded, setConnectionExpanded] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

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

  const handleGenerateShareLink = async () => {
    if (!project) return;
    setGeneratingLink(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/share?project_id=${project.id}&client_email=${encodeURIComponent(project.client_name)}&expires_days=30`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setShareUrl(`${window.location.origin}/client/${data.share_token}`);
      }
    } catch (err) { console.error('Failed to generate share link:', err); }
    finally { setGeneratingLink(false); }
  };

  const handleCopyLink = () => {
    if (shareUrl) {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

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

  const providerInfo = getProviderInfo(project.provider);
  const isProjectActive = project.status !== 'closed';

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-slate-100 rounded-xl flex items-center justify-center text-3xl overflow-hidden">
              {project.icon_url ? (
                <Image src={project.icon_url} alt={project.name} width={56} height={56} unoptimized className="w-full h-full object-cover" />
              ) : (
                providerInfo.icon
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{project.name}</h1>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs font-medium">{project.purpose}</span>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${isProjectActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {isProjectActive ? 'Active' : 'Closed'}
                </span>
              </div>
              <p className="text-slate-600 mt-1">{project.client_name} • {providerInfo.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowShareModal(true)} className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white hover:bg-slate-800 rounded-lg transition-colors text-sm font-medium">
              <Share2 className="w-4 h-4" />Share with Client
            </button>
          </div>
        </div>
      </div>

      {/* Connection Status Alert Card - Expandable */}
      {!project.service_account_loaded && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl overflow-hidden"
        >
          <button 
            onClick={() => setConnectionExpanded(!connectionExpanded)}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-amber-100/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div className="text-left">
                <h3 className="font-semibold text-amber-900">Cloud Connection Required</h3>
                <p className="text-sm text-amber-700">Connect your {providerInfo.name} account to unlock all features</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              {connectionExpanded ? <ChevronUp className="w-5 h-5 text-amber-600" /> : <ChevronDown className="w-5 h-5 text-amber-600" />}
            </div>
          </button>
          
          {connectionExpanded && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              className="px-5 pb-5 border-t border-amber-200"
            >
              <div className="pt-4 space-y-4">
                <div className="bg-white/60 rounded-lg p-4">
                  <h4 className="font-medium text-amber-900 mb-2">Why connect?</h4>
                  <ul className="text-sm text-amber-800 space-y-1.5">
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-green-600" /> Real-time cost calculations</li>
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-green-600" /> Live infrastructure analysis</li>
                    <li className="flex items-center gap-2"><CheckCircle className="w-4 h-4 text-green-600" /> Automated recommendations</li>
                  </ul>
                </div>
                
                <div className="bg-white/60 rounded-lg p-4">
                  <h4 className="font-medium text-amber-900 mb-2">Troubleshooting</h4>
                  <ol className="text-sm text-amber-800 space-y-1.5 list-decimal list-inside">
                    <li>Go to Project Settings</li>
                    <li>Upload your service account JSON key</li>
                    <li>Ensure the key has proper IAM permissions</li>
                  </ol>
                </div>
                
                <button
                  onClick={async () => {
                    setIsReconnecting(true);
                    try {
                      // Simulate reconnection attempt
                      await new Promise(resolve => setTimeout(resolve, 2000));
                      router.push('/platform/settings');
                    } catch (err) {
                      setToast({ message: 'Failed to navigate. Please try again.', type: 'error' });
                    } finally {
                      setIsReconnecting(false);
                    }
                  }}
                  disabled={isReconnecting}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isReconnecting ? (
                    <><Loader2 className="w-5 h-5 animate-spin" /> Connecting...</>
                  ) : (
                    <><Cloud className="w-5 h-5" /> Connect to {providerInfo.name}</>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </motion.div>
      )}

      {/* KPIs - Improved Grid Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
        
        {/* Cloud Connection Status - Redesigned */}
        <div className={`rounded-xl border p-5 h-[120px] relative overflow-hidden group hover:shadow-md transition-shadow ${
          project.service_account_loaded 
            ? 'bg-gradient-to-br from-green-50 to-emerald-50 border-green-200' 
            : 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200'
        }`}>
          <div className="absolute top-4 left-4">
            {project.service_account_loaded 
              ? <Wifi className="w-6 h-6 text-green-500" /> 
              : <WifiOff className="w-6 h-6 text-amber-500" />
            }
          </div>
          <div className="pt-8">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${project.service_account_loaded ? 'bg-green-500' : 'bg-amber-500 animate-pulse'}`} />
              <p className={`text-lg font-bold ${project.service_account_loaded ? 'text-green-700' : 'text-amber-700'}`}>
                {project.service_account_loaded ? 'Connected' : 'Not Connected'}
              </p>
            </div>
            <p className="text-sm text-slate-500 mt-1">{providerInfo.name}</p>
          </div>
          {project.service_account_loaded && lastSyncTime && (
            <p className="absolute bottom-3 right-4 text-xs text-green-600">Synced {formatTimeAgo(lastSyncTime.toISOString())}</p>
          )}
        </div>
      </div>

      {/* Second Row KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
        
        {/* Closing Date */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">{isProjectActive ? 'Created Date' : 'Closed Date'}</span>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-lg font-bold text-slate-900">
            {isProjectActive 
              ? new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              : project.closed_at 
                ? new Date(project.closed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                : 'N/A'
            }
          </p>
          <p className="text-xs text-slate-500 mt-1">{isProjectActive ? 'Project start' : 'Project end'}</p>
        </div>
        
        {/* Last Update */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Last Updated</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-lg font-bold text-slate-900">
            {project.updated_at 
              ? new Date(project.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              : new Date(project.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
            }
          </p>
          <p className="text-xs text-slate-500 mt-1">Latest activity</p>
        </div>
      </div>

      {/* Quick Actions - Redesigned Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {features.map((feature, index) => (
          <motion.div 
            key={feature.title} 
            initial={{ opacity: 0, y: 20 }} 
            animate={{ opacity: 1, y: 0 }} 
            transition={{ delay: index * 0.1 }}
            whileHover={{ scale: 1.02 }}
            className="h-[180px]"
          >
            <Link href={feature.path} className="block h-full">
              <div className={`${feature.bgColor} rounded-xl p-6 border ${feature.borderColor} hover:shadow-lg transition-all duration-300 cursor-pointer group h-full flex flex-col justify-between relative overflow-hidden`}>
                {/* Background Pattern */}
                <div className="absolute top-0 right-0 w-32 h-32 opacity-10">
                  <feature.icon className="w-full h-full" />
                </div>
                
                <div>
                  <div className={`w-12 h-12 ${feature.iconBg} rounded-xl flex items-center justify-center mb-4 shadow-sm`}>
                    <feature.icon className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-bold text-lg text-slate-900 group-hover:text-slate-700">{feature.title}</h3>
                  <p className="text-sm text-slate-600 mt-1 line-clamp-2">{feature.description}</p>
                </div>
                
                <div className="flex items-center justify-between mt-auto pt-3">
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {feature.time}
                  </span>
                  <div className="flex items-center gap-1 text-sm font-medium text-slate-700 group-hover:text-slate-900 transition-colors">
                    Get Started
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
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

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-slate-900">Share with Client</h2>
              <button onClick={() => { setShowShareModal(false); setShareUrl(null); setCopied(false); }} className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><span className="text-2xl text-slate-400">×</span></button>
            </div>
            <p className="text-slate-600 mb-6">Generate a secure link to share this project's presales data with <strong>{project.client_name}</strong>. The link will expire in 30 days.</p>
            {!shareUrl ? (
              <button onClick={handleGenerateShareLink} disabled={generatingLink} className="w-full py-3 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                {generatingLink ? <><RefreshCw className="w-4 h-4 animate-spin" />Generating Link...</> : <><Share2 className="w-4 h-4" />Generate Secure Link</>}
              </button>
            ) : (
              <div className="space-y-4">
                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200"><p className="text-xs text-slate-500 mb-2">Shareable Link</p><p className="text-sm text-slate-900 break-all font-mono">{shareUrl}</p></div>
                <button onClick={handleCopyLink} className="w-full py-3 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-2">
                  {copied ? <><Check className="w-4 h-4" />Copied!</> : <><Copy className="w-4 h-4" />Copy Link</>}
                </button>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4"><p className="text-xs text-blue-900 font-medium mb-1">🔒 Secure & Private</p><p className="text-xs text-blue-700">This link is unique and expires in 30 days.</p></div>
              </div>
            )}
          </motion.div>
        </div>
      )}
      {/* Toast Notification */}
      {toast && (
        <Toast 
          message={toast.message} 
          type={toast.type} 
          onClose={() => setToast(null)} 
        />
      )}
    </div>
  );
}
