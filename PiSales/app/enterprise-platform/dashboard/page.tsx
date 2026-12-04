"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import ProjectDatesCard from "@/components/Common/ProjectDatesCard";
import { Bot, PenTool, Map, MessageSquare, Activity, ArrowRight, Cloud, RefreshCw, ChevronRight, FileText, TestTube, User, CheckCircle, XCircle } from "lucide-react";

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
  { title: "View Infrastructure", description: "Monitor deployed cloud resources", icon: Map, path: "/enterprise-platform/project-mapping", stats: "Live Sync" },
];

export default function ProjectDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [kpis, setKpis] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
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

  const isProjectActive = project.status !== 'closed';

  return (
    <div className="space-y-6">
      <h1 className="sr-only">{project.name} dashboard</h1>

      {/* KPIs - New Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
          <p className="text-xs text-slate-500 mt-1">Casper AI suggestions</p>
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
      </div>

      {/* Second Row KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
        
        <ProjectDatesCard project={project} />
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
            <h3 className="font-semibold">Ask Casper</h3>
          </div>
          <p className="text-slate-300 text-sm mb-4">Get instant answers about your cloud infrastructure, costs, or architecture recommendations.</p>
          <Link href="/enterprise-platform/intelligent-studio?view=conversation">
            <button className="w-full py-2.5 bg-white text-slate-900 rounded-lg font-medium hover:bg-slate-100 transition-colors flex items-center justify-center gap-2">Start Conversation <ArrowRight className="w-4 h-4" /></button>
          </Link>
        </motion.div>
      </div>

    </div>
  );
}
