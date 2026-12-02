"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Bot, PenTool, Map, MessageSquare, Activity, ArrowRight, Calendar,
  Cloud, RefreshCw, ChevronRight, Share2, Copy, Check, FileText, TestTube,
  Wifi, WifiOff, User, CheckCircle, XCircle, Clock
} from "lucide-react";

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
  id: string;
  type: 'chat' | 'architecture' | 'infrastructure';
  title: string;
  time: string;
}

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '🔴' };
    case 'aws': return { name: 'AWS', icon: '🟠' };
    case 'azure': return { name: 'Azure', icon: '🔵' };
  }
};

const features = [
  { title: "Chat with Diana", description: "Ask questions about architecture, costs, and best practices", icon: Bot, path: "/enterprise-platform/presales-bot", stats: "AI Assistant" },
  { title: "Design Architecture", description: "Create and manage architecture diagrams", icon: PenTool, path: "/enterprise-platform/design-architecture", stats: "Visual Designer" },
  { title: "View Infrastructure", description: "Monitor deployed cloud resources", icon: Map, path: "/enterprise-platform/project-mapping", stats: "Live Sync" },
];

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

  useEffect(() => {
    const loadProject = async () => {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      if (!projectIdStr || !user?.email) {
        router.push('/enterprise-platform');
        return;
      }

      const projectId = Number.parseInt(projectIdStr, 10);
      try {
        const projectRes = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
        if (projectRes.ok) {
          const projectData = await projectRes.json();
          setProject(projectData);
          
          const kpisRes = await fetch(`${API_BASE_URL}/api/presales/kpis?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
          if (kpisRes.ok) {
            const kpisData = await kpisRes.json();
            setKpis(kpisData);
          }
          
          setActivities([]);
          setIsLoading(false);
        } else {
          localStorage.removeItem('selectedProjectId');
          router.push('/enterprise-platform');
        }
      } catch (err) {
        console.error('Failed to load project:', err);
        router.push('/enterprise-platform');
      }
    };

    if (user?.email) loadProject();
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
      case 'chat': return <MessageSquare className="w-4 h-4" />;
      case 'architecture': return <PenTool className="w-4 h-4" />;
      case 'infrastructure': return <Cloud className="w-4 h-4" />;
      default: return <Activity className="w-4 h-4" />;
    }
  };

  if (isLoading || !project) {
    return <div className="flex items-center justify-center h-96"><RefreshCw className="w-8 h-8 text-slate-600 animate-spin" /></div>;
  }

  const providerInfo = getProviderInfo(project.provider);
  const isProjectActive = project.status !== 'closed';

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-slate-100 rounded-xl flex items-center justify-center text-3xl">{providerInfo.icon}</div>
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

      {/* KPIs - New Layout */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Number of Deals */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Number of Deals</span>
            <FileText className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{kpis?.active_deals || 0}</p>
          <p className="text-xs text-slate-500 mt-1">Active deals in pipeline</p>
        </div>
        
        {/* Number of Recommendations */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Recommendations</span>
            <Bot className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{kpis?.ai_insights || 0}</p>
          <p className="text-xs text-slate-500 mt-1">Diana AI suggestions</p>
        </div>
        
        {/* Number of Tests */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Solution Tests</span>
            <TestTube className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{kpis?.tests_count || 0}</p>
          <p className="text-xs text-slate-500 mt-1">Tests performed</p>
        </div>
        
        {/* Cloud Connection Status */}
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-500">Cloud Connection</span>
            {project.service_account_loaded ? <Wifi className="w-4 h-4 text-green-500" /> : <WifiOff className="w-4 h-4 text-red-400" />}
          </div>
          <p className={`text-2xl font-bold ${project.service_account_loaded ? 'text-green-600' : 'text-red-500'}`}>
            {project.service_account_loaded ? 'Connected' : 'Disconnected'}
          </p>
          <p className="text-xs text-slate-500 mt-1">{providerInfo.name} status</p>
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
          <p className="text-lg font-bold text-slate-900 truncate">{project.architects || 'Not assigned'}</p>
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

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {features.map((feature, index) => (
          <motion.div key={feature.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.1 }}>
            <Link href={feature.path}>
              <div className="bg-white rounded-xl p-5 border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all cursor-pointer group h-full">
                <div className="w-12 h-12 bg-slate-900 rounded-lg flex items-center justify-center mb-4"><feature.icon className="w-6 h-6 text-white" /></div>
                <h3 className="font-semibold text-slate-900 group-hover:text-slate-700">{feature.title}</h3>
                <p className="text-sm text-slate-500 mt-1 mb-3">{feature.description}</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{feature.stats}</span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" />
                </div>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>

      {/* Recent Activity & Help */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center gap-2"><Activity className="w-5 h-5 text-slate-700" /><h2 className="font-semibold text-slate-900">Recent Activity</h2></div>
          </div>
          <div className="divide-y divide-slate-100">
            {activities.length > 0 ? activities.map((activity) => (
              <div key={activity.id} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center">{getActivityIcon(activity.type)}</div>
                  <div><p className="text-sm font-medium text-slate-900">{activity.title}</p><p className="text-xs text-slate-500">{activity.time}</p></div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            )) : (
              <div className="p-8 text-center text-slate-500"><Activity className="w-8 h-8 mx-auto mb-2 text-slate-300" /><p className="text-sm">No recent activity</p></div>
            )}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="bg-slate-900 rounded-xl p-6 text-white">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center"><Bot className="w-5 h-5" /></div>
            <h3 className="font-semibold">Ask Diana</h3>
          </div>
          <p className="text-slate-300 text-sm mb-4">Get instant answers about your {providerInfo.name} infrastructure, costs, or architecture recommendations.</p>
          <Link href="/enterprise-platform/presales-bot">
            <button className="w-full py-2.5 bg-white text-slate-900 rounded-lg font-medium hover:bg-slate-100 transition-colors flex items-center justify-center gap-2">Start Conversation <ArrowRight className="w-4 h-4" /></button>
          </Link>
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
    </div>
  );
}
