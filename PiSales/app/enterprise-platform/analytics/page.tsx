"use client";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/app/context/AuthContext";
import { 
  BarChart3, Building2, FolderOpen, FileText, Users, 
  AlertTriangle, Clock, CheckCircle, TrendingUp, Activity,
  Calendar, Bell
} from "lucide-react";

const API_BASE_URL = '';

interface Organization {
  id: number;
  name: string;
  project_count: number;
}

interface Project {
  id: number;
  name: string;
  organization_id: number;
  organization_name?: string;
  status?: string;
  updated_at?: string;
}

interface Deal {
  id: number;
  project_name: string;
  stage: string;
  due_date?: string;
  client_name?: string;
}

interface Activity {
  id: string;
  type: 'project_created' | 'deal_updated' | 'org_created' | 'submission';
  title: string;
  description: string;
  timestamp: string;
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [alerts, setAlerts] = useState<{id: string; message: string; dueDate: string}[]>([]);

  useEffect(() => {
    if (user?.email) {
      fetchData();
    }
  }, [user?.email]);

  const fetchData = async () => {
    if (!user?.email) return;
    setIsLoading(true);
    
    try {
      // Fetch organizations
      const orgsRes = await fetch(`${API_BASE_URL}/api/organizations?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
      if (orgsRes.ok) {
        const orgsData = await orgsRes.json();
        setOrganizations(orgsData);
        
        // Fetch all projects from all organizations
        const allProjects: Project[] = [];
        for (const org of orgsData) {
          const projRes = await fetch(`${API_BASE_URL}/api/projects?user_email=${encodeURIComponent(user.email)}&organization_id=${org.id}&platform=enterprise_platform`);
          if (projRes.ok) {
            const projData = await projRes.json();
            allProjects.push(...projData.map((p: Project) => ({ ...p, organization_name: org.name })));
          }
        }
        setProjects(allProjects);
        
        // Generate activities from projects
        const recentActivities: Activity[] = allProjects.slice(0, 5).map((p, i) => ({
          id: `proj-${p.id}`,
          type: 'project_created' as const,
          title: `Project "${p.name}" updated`,
          description: `In ${p.organization_name || 'Unknown Org'}`,
          timestamp: p.updated_at || new Date().toISOString()
        }));
        setActivities(recentActivities);
      }
      
      // Generate sample alerts for presales submissions
      const sampleAlerts = [
        { id: '1', message: 'Cloud Migration proposal due soon', dueDate: '2025-01-15' },
        { id: '2', message: 'Enterprise Security RFP deadline approaching', dueDate: '2025-01-20' },
      ];
      setAlerts(sampleAlerts);
      
    } catch (err) {
      console.error('Failed to fetch analytics data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const totalPresales = deals.length || projects.length * 2; // Estimate
  const totalOrgs = organizations.length;
  const totalProjects = projects.length;

  // Calculate org distribution for donut
  const orgDistribution = organizations.map(org => ({
    name: org.name,
    value: org.project_count || 1,
    color: `hsl(${Math.random() * 360}, 70%, 50%)`
  }));

  const colors = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ef4444', '#06b6d4'];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-amber-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
          <BarChart3 className="w-7 h-7 text-amber-600" />
          Enterprise Analytics
        </h1>
        <p className="text-slate-600 mt-1">Overview of your presales activities and performance</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-xl border border-slate-200 p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Presales</p>
              <p className="text-3xl font-bold text-slate-900">{totalPresales}</p>
            </div>
            <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-amber-600" />
            </div>
          </div>
          <div className="mt-3 flex items-center text-sm text-green-600">
            <TrendingUp className="w-4 h-4 mr-1" />
            <span>+12% from last month</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-xl border border-slate-200 p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Organizations</p>
              <p className="text-3xl font-bold text-slate-900">{totalOrgs}</p>
            </div>
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
              <Building2 className="w-6 h-6 text-blue-600" />
            </div>
          </div>
          <div className="mt-3 flex items-center text-sm text-slate-500">
            <Users className="w-4 h-4 mr-1" />
            <span>Active workspaces</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-xl border border-slate-200 p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Projects</p>
              <p className="text-3xl font-bold text-slate-900">{totalProjects}</p>
            </div>
            <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center">
              <FolderOpen className="w-6 h-6 text-green-600" />
            </div>
          </div>
          <div className="mt-3 flex items-center text-sm text-slate-500">
            <Activity className="w-4 h-4 mr-1" />
            <span>Across all orgs</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white rounded-xl border border-slate-200 p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Support Tickets</p>
              <p className="text-3xl font-bold text-slate-900">0</p>
            </div>
            <div className="w-12 h-12 bg-purple-100 rounded-xl flex items-center justify-center">
              <CheckCircle className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="mt-3 flex items-center text-sm text-green-600">
            <CheckCircle className="w-4 h-4 mr-1" />
            <span>All resolved</span>
          </div>
        </motion.div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Organizations Donut Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white rounded-xl border border-slate-200 p-6"
        >
          <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-amber-600" />
            Organizations Distribution
          </h2>
          
          {organizations.length > 0 ? (
            <div className="flex flex-col items-center">
              {/* Simple Donut Chart */}
              <div className="relative w-48 h-48">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  {organizations.map((org, index) => {
                    const total = organizations.reduce((sum, o) => sum + (o.project_count || 1), 0);
                    const value = org.project_count || 1;
                    const percentage = (value / total) * 100;
                    const previousPercentages = organizations
                      .slice(0, index)
                      .reduce((sum, o) => sum + ((o.project_count || 1) / total) * 100, 0);
                    const circumference = 2 * Math.PI * 35;
                    const strokeDasharray = `${(percentage / 100) * circumference} ${circumference}`;
                    const strokeDashoffset = -((previousPercentages / 100) * circumference);
                    
                    return (
                      <circle
                        key={org.id}
                        cx="50"
                        cy="50"
                        r="35"
                        fill="none"
                        stroke={colors[index % colors.length]}
                        strokeWidth="20"
                        strokeDasharray={strokeDasharray}
                        strokeDashoffset={strokeDashoffset}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-slate-900">{totalOrgs}</p>
                    <p className="text-xs text-slate-500">Total</p>
                  </div>
                </div>
              </div>
              
              {/* Legend */}
              <div className="mt-4 space-y-2 w-full">
                {organizations.map((org, index) => (
                  <div key={org.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: colors[index % colors.length] }}
                      />
                      <span className="text-slate-700 truncate max-w-[120px]">{org.name}</span>
                    </div>
                    <span className="text-slate-500">{org.project_count || 1} projects</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <Building2 className="w-12 h-12 mx-auto mb-2 text-slate-300" />
              <p>No organizations yet</p>
            </div>
          )}
        </motion.div>

        {/* Submission Alerts */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white rounded-xl border border-slate-200 p-6"
        >
          <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <Bell className="w-5 h-5 text-amber-600" />
            Submission Alerts
          </h2>
          
          {alerts.length > 0 ? (
            <div className="space-y-3">
              {alerts.map((alert) => (
                <div 
                  key={alert.id}
                  className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg"
                >
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900">{alert.message}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                      <Calendar className="w-3 h-3" />
                      Due: {new Date(alert.dueDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-300" />
              <p>No pending submissions</p>
            </div>
          )}

          {/* Projects & Orgs Support Status */}
          <div className="mt-6 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-medium text-slate-700 mb-3">Support Status</h3>
            <div className="space-y-2">
              {organizations.slice(0, 3).map((org) => (
                <div key={org.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-600 truncate max-w-[150px]">{org.name}</span>
                  <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded text-xs">Active</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Recent Activities */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="bg-white rounded-xl border border-slate-200 p-6"
        >
          <h2 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-amber-600" />
            Recent Activities
          </h2>
          
          {activities.length > 0 ? (
            <div className="space-y-4">
              {activities.map((activity) => (
                <div key={activity.id} className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-full flex items-center justify-center flex-shrink-0">
                    {activity.type === 'project_created' && <FolderOpen className="w-4 h-4 text-slate-600" />}
                    {activity.type === 'deal_updated' && <FileText className="w-4 h-4 text-slate-600" />}
                    {activity.type === 'org_created' && <Building2 className="w-4 h-4 text-slate-600" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{activity.title}</p>
                    <p className="text-xs text-slate-500">{activity.description}</p>
                    <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                      <Clock className="w-3 h-3" />
                      {new Date(activity.timestamp).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <Activity className="w-12 h-12 mx-auto mb-2 text-slate-300" />
              <p>No recent activities</p>
            </div>
          )}
        </motion.div>
      </div>

      {/* Projects by Organization Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
        className="mt-6 bg-white rounded-xl border border-slate-200 overflow-hidden"
      >
        <div className="p-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Projects Overview</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Project</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Organization</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projects.length > 0 ? (
                projects.slice(0, 10).map((project) => (
                  <tr key={project.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-amber-500" />
                        <span className="text-sm font-medium text-slate-900">{project.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{project.organization_name || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        project.status === 'closed' 
                          ? 'bg-slate-100 text-slate-600' 
                          : 'bg-green-100 text-green-700'
                      }`}>
                        {project.status || 'Active'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full">
                        Active
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No projects found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
