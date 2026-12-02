'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { 
  TrendingUp, 
  DollarSign, 
  Target, 
  Activity,
  Calendar,
  User,
  AlertCircle,
  CheckCircle,
  Clock,
  Eye
} from 'lucide-react';

interface Project {
  id: number;
  name: string;
  client_name: string;
  provider: string;
  purpose: string;
  description: string;
  created_at: string;
}

interface Deal {
  id: number;
  name: string;
  value: number;
  stage: string;
  priority: string;
  win_probability: number;
  due_date: string;
  description: string;
  created_at: string;
}

interface KPIs {
  total_pipeline: number;
  active_deals: number;
  avg_win_prob: number;
}

interface ShareData {
  project: Project;
  deals: Deal[];
  kpis: KPIs;
  view_count: number;
}

const API_BASE_URL = typeof window !== 'undefined' && window.location.port === '3000' 
  ? 'http://localhost:8000' 
  : '';

export default function ClientView() {
  const params = useParams();
  const token = params.token as string;
  const [data, setData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/presales/share/${token}`);
        
        if (res.status === 404) {
          setError('Share link not found');
        } else if (res.status === 410) {
          setError('Share link has expired');
        } else if (res.ok) {
          const shareData = await res.json();
          setData(shareData);
        } else {
          setError('Failed to load project data');
        }
      } catch (err) {
        console.error('Error fetching share data:', err);
        setError('Failed to load project data');
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchData();
    }
  }, [token]);

  const getStageColor = (stage: string) => {
    const colors: Record<string, string> = {
      'sales': 'bg-blue-100 text-blue-700',
      'proposal': 'bg-purple-100 text-purple-700',
      'negotiation': 'bg-yellow-100 text-yellow-700',
      'closed_won': 'bg-green-100 text-green-700',
      'closed_lost': 'bg-red-100 text-red-700',
    };
    return colors[stage] || 'bg-slate-100 text-slate-700';
  };

  const getPriorityColor = (priority: string) => {
    const colors: Record<string, string> = {
      'high': 'text-red-600',
      'medium': 'text-yellow-600',
      'low': 'text-green-600',
    };
    return colors[priority] || 'text-slate-600';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-slate-300 border-t-slate-900 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">Loading project data...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Access Error</h1>
          <p className="text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">{data.project.name}</h1>
              <p className="text-slate-600 mt-1">Client Portal - {data.project.client_name}</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Eye className="w-4 h-4" />
              <span>Viewed {data.view_count} times</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Project Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6"
        >
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Project Overview</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-slate-500 mb-1">Purpose</p>
              <p className="text-slate-900 font-medium">{data.project.purpose}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500 mb-1">Cloud Provider</p>
              <p className="text-slate-900 font-medium uppercase">{data.project.provider}</p>
            </div>
            {data.project.description && (
              <div className="md:col-span-2">
                <p className="text-sm text-slate-500 mb-1">Description</p>
                <p className="text-slate-900">{data.project.description}</p>
              </div>
            )}
          </div>
        </motion.div>

        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-500">Total Pipeline Value</span>
              <DollarSign className="w-5 h-5 text-green-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900">
              ${data.kpis.total_pipeline.toLocaleString()}
            </p>
            <p className="text-sm text-slate-500 mt-2">{data.kpis.active_deals} active opportunities</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-500">Average Win Probability</span>
              <Target className="w-5 h-5 text-blue-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900">{data.kpis.avg_win_prob}%</p>
            <p className="text-sm text-slate-500 mt-2">Across all deals</p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-500">Active Deals</span>
              <Activity className="w-5 h-5 text-purple-600" />
            </div>
            <p className="text-3xl font-bold text-slate-900">{data.kpis.active_deals}</p>
            <p className="text-sm text-slate-500 mt-2">In progress</p>
          </motion.div>
        </div>

        {/* Deals */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900">Active Opportunities</h2>
          </div>
          
          {data.deals.length === 0 ? (
            <div className="p-12 text-center">
              <Activity className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500">No active deals at the moment</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.deals.map((deal, index) => (
                <motion.div
                  key={deal.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + index * 0.1 }}
                  className="p-6 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-slate-900 mb-1">{deal.name}</h3>
                      {deal.description && (
                        <p className="text-sm text-slate-600 mb-3">{deal.description}</p>
                      )}
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStageColor(deal.stage)}`}>
                      {deal.stage.replace('_', ' ').toUpperCase()}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Value</p>
                      <p className="text-sm font-semibold text-slate-900">
                        ${deal.value.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Win Probability</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-green-500 rounded-full transition-all"
                            style={{ width: `${deal.win_probability}%` }}
                          />
                        </div>
                        <span className="text-sm font-semibold text-slate-900">
                          {deal.win_probability}%
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 mb-1">Priority</p>
                      <p className={`text-sm font-semibold ${getPriorityColor(deal.priority)}`}>
                        {deal.priority.toUpperCase()}
                      </p>
                    </div>
                    {deal.due_date && (
                      <div>
                        <p className="text-xs text-slate-500 mb-1">Due Date</p>
                        <p className="text-sm font-semibold text-slate-900">
                          {new Date(deal.due_date).toLocaleDateString()}
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Footer */}
        <div className="text-center py-6">
          <p className="text-sm text-slate-500">
            This is a secure client portal. Data is updated in real-time.
          </p>
        </div>
      </div>
    </div>
  );
}
