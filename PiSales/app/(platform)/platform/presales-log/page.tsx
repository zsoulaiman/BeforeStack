"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus, Clock, Calendar, FileText, Tag, CheckCircle, AlertTriangle,
  Loader2, Trash2, Edit3, Filter, Search, ChevronDown, X, Save,
  Briefcase, Users, TrendingUp, BarChart3, Target
} from "lucide-react";

interface PresalesActivity {
  id: number;
  tenant_id: string;
  project_id: number | null;
  user_email: string;
  user_name: string;
  activity_type: string;
  title: string;
  description: string | null;
  hours_spent: number;
  outcome: string | null;
  status: string;
  tags: string[];
  activity_date: string;
  created_at: string;
  project_name?: string;
}

interface Project {
  id: number;
  name: string;
  client_name: string;
}

const ACTIVITY_TYPES = [
  { id: 'discovery_call', label: 'Discovery Call', icon: '📞', color: 'bg-blue-100 text-blue-700' },
  { id: 'demo', label: 'Demo / Presentation', icon: '🎯', color: 'bg-purple-100 text-purple-700' },
  { id: 'proposal_writing', label: 'Proposal Writing', icon: '📝', color: 'bg-amber-100 text-amber-700' },
  { id: 'architecture_design', label: 'Architecture Design', icon: '🏗️', color: 'bg-indigo-100 text-indigo-700' },
  { id: 'rfp_response', label: 'RFP Response', icon: '📋', color: 'bg-green-100 text-green-700' },
  { id: 'poc', label: 'POC / Prototype', icon: '🧪', color: 'bg-pink-100 text-pink-700' },
  { id: 'client_meeting', label: 'Client Meeting', icon: '🤝', color: 'bg-cyan-100 text-cyan-700' },
  { id: 'internal_review', label: 'Internal Review', icon: '👥', color: 'bg-orange-100 text-orange-700' },
  { id: 'cost_estimation', label: 'Cost Estimation', icon: '💰', color: 'bg-emerald-100 text-emerald-700' },
  { id: 'research', label: 'Research / Analysis', icon: '🔍', color: 'bg-slate-100 text-slate-700' },
  { id: 'documentation', label: 'Documentation', icon: '📄', color: 'bg-gray-100 text-gray-700' },
  { id: 'other', label: 'Other', icon: '📌', color: 'bg-stone-100 text-stone-700' },
];

const OUTCOMES = [
  { id: 'positive', label: 'Positive', icon: '✅', color: 'text-green-600' },
  { id: 'neutral', label: 'Neutral', icon: '➡️', color: 'text-gray-600' },
  { id: 'negative', label: 'Needs Attention', icon: '⚠️', color: 'text-amber-600' },
  { id: 'blocked', label: 'Blocked', icon: '🚫', color: 'text-red-600' },
];

const getActivityTypeConfig = (type: string) => ACTIVITY_TYPES.find(t => t.id === type) || ACTIVITY_TYPES[ACTIVITY_TYPES.length - 1];

export default function PresalesLogPage() {
  const { user, currentTenantId } = useAuth();
  const [activities, setActivities] = useState<PresalesActivity[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filterType, setFilterType] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [totalCount, setTotalCount] = useState(0);

  // Form state
  const [formData, setFormData] = useState({
    activity_type: '',
    title: '',
    description: '',
    hours_spent: '',
    outcome: '',
    project_id: '',
    tags: '',
    activity_date: new Date().toISOString().split('T')[0],
  });
  const [isSaving, setIsSaving] = useState(false);

  const fetchActivities = useCallback(async () => {
    if (!user?.email || !currentTenantId) return;
    setIsLoading(true);
    try {
      let url = `/api/presales-activities?tenant_id=${encodeURIComponent(currentTenantId)}&user_email=${encodeURIComponent(user.email)}&limit=100`;
      if (filterType) url += `&activity_type=${encodeURIComponent(filterType)}`;
      if (filterProject) url += `&project_id=${filterProject}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setActivities(data.activities || []);
        setTotalCount(data.total || 0);
      }
    } catch (e) {
      console.error('Failed to fetch activities:', e);
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, currentTenantId, filterType, filterProject]);

  const fetchProjects = useCallback(async () => {
    if (!user?.email) return;
    try {
      const res = await fetch(`/api/projects?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setProjects(Array.isArray(data) ? data : data.projects || []);
      }
    } catch {}
  }, [user?.email]);

  useEffect(() => { fetchActivities(); }, [fetchActivities]);
  useEffect(() => { fetchProjects(); }, [fetchProjects]);

  const resetForm = () => {
    setFormData({
      activity_type: '',
      title: '',
      description: '',
      hours_spent: '',
      outcome: '',
      project_id: '',
      tags: '',
      activity_date: new Date().toISOString().split('T')[0],
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async () => {
    if (!formData.activity_type || !formData.title || !user?.email || !currentTenantId) return;
    setIsSaving(true);
    try {
      const payload = {
        tenant_id: currentTenantId,
        user_email: user.email,
        user_name: user.name || user.email,
        activity_type: formData.activity_type,
        title: formData.title,
        description: formData.description || null,
        hours_spent: Number.parseFloat(formData.hours_spent) || 0,
        outcome: formData.outcome || null,
        project_id: formData.project_id ? Number.parseInt(formData.project_id, 10) : null,
        tags: formData.tags ? formData.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        activity_date: formData.activity_date,
        status: 'completed',
      };

      let res;
      if (editingId) {
        res = await fetch('/api/presales-activities', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editingId, ...payload }),
        });
      } else {
        res = await fetch('/api/presales-activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (res.ok) {
        resetForm();
        fetchActivities();
      }
    } catch (e) {
      console.error('Failed to save activity:', e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (activity: PresalesActivity) => {
    setFormData({
      activity_type: activity.activity_type,
      title: activity.title,
      description: activity.description || '',
      hours_spent: activity.hours_spent?.toString() || '',
      outcome: activity.outcome || '',
      project_id: activity.project_id?.toString() || '',
      tags: activity.tags?.join(', ') || '',
      activity_date: activity.activity_date?.split('T')[0] || new Date().toISOString().split('T')[0],
    });
    setEditingId(activity.id);
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this activity?')) return;
    try {
      await fetch(`/api/presales-activities?id=${id}&user_email=${encodeURIComponent(user!.email)}&tenant_id=${encodeURIComponent(currentTenantId!)}`, { method: 'DELETE' });
      fetchActivities();
    } catch {}
  };

  // Summary stats
  const totalHours = activities.reduce((sum, a) => sum + (Number(a.hours_spent) || 0), 0);
  const thisWeek = activities.filter(a => {
    const d = new Date(a.activity_date);
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return d >= weekAgo;
  });

  const filteredActivities = activities.filter(a =>
    !searchQuery || a.title.toLowerCase().includes(searchQuery.toLowerCase()) || (a.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5 text-indigo-600" />
            </div>
            Presales Activity Log
          </h1>
          <p className="text-sm text-gray-500 mt-1">Document your presales work, track hours, and record outcomes</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium text-sm shadow-sm"
        >
          <Plus className="w-4 h-4" /> Log Activity
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Activities', value: totalCount, icon: BarChart3, color: 'text-blue-600 bg-blue-50' },
          { label: 'Total Hours', value: `${totalHours.toFixed(1)}h`, icon: Clock, color: 'text-purple-600 bg-purple-50' },
          { label: 'This Week', value: thisWeek.length, icon: TrendingUp, color: 'text-green-600 bg-green-50' },
          { label: 'Projects', value: new Set(activities.map(a => a.project_id).filter(Boolean)).size, icon: Target, color: 'text-amber-600 bg-amber-50' },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${stat.color}`}>
              <stat.icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
              <p className="text-xs text-gray-500">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search activities..."
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={filterType}
          onChange={e => setFilterType(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Types</option>
          {ACTIVITY_TYPES.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
        </select>
        <select
          value={filterProject}
          onChange={e => setFilterProject(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Projects</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      {/* Activity Form Modal */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => resetForm()}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-gray-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-gray-900">
                    {editingId ? 'Edit Activity' : 'Log New Activity'}
                  </h2>
                  <button onClick={resetForm} className="p-1.5 hover:bg-gray-100 rounded-lg">
                    <X className="w-5 h-5 text-gray-500" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-5">
                {/* Activity Type Grid */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Activity Type *</label>
                  <div className="grid grid-cols-3 gap-2">
                    {ACTIVITY_TYPES.map(type => (
                      <button
                        key={type.id}
                        onClick={() => setFormData(p => ({ ...p, activity_type: type.id }))}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all border ${
                          formData.activity_type === type.id
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-200'
                            : 'border-gray-200 hover:border-gray-300 text-gray-600'
                        }`}
                      >
                        <span>{type.icon}</span>
                        <span className="truncate">{type.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={e => setFormData(p => ({ ...p, title: e.target.value }))}
                    placeholder="e.g., Discovery call with ACME Corp"
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                  <textarea
                    value={formData.description}
                    onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
                    placeholder="What did you do? Key takeaways, next steps..."
                    rows={3}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                  />
                </div>

                {/* Row: Project, Date, Hours */}
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
                    <select
                      value={formData.project_id}
                      onChange={e => setFormData(p => ({ ...p, project_id: e.target.value }))}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Select...</option>
                      {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={formData.activity_date}
                      onChange={e => setFormData(p => ({ ...p, activity_date: e.target.value }))}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hours Spent</label>
                    <input
                      type="number"
                      step="0.25"
                      min="0"
                      value={formData.hours_spent}
                      onChange={e => setFormData(p => ({ ...p, hours_spent: e.target.value }))}
                      placeholder="0.0"
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* Outcome */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Outcome</label>
                  <div className="flex gap-2">
                    {OUTCOMES.map(o => (
                      <button
                        key={o.id}
                        onClick={() => setFormData(p => ({ ...p, outcome: p.outcome === o.id ? '' : o.id }))}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-all ${
                          formData.outcome === o.id
                            ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-200'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}
                      >
                        <span>{o.icon}</span> {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={e => setFormData(p => ({ ...p, tags: e.target.value }))}
                    placeholder="e.g., urgent, follow-up, technical"
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
                <button onClick={resetForm} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg transition-colors">
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!formData.activity_type || !formData.title || isSaving}
                  className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {editingId ? 'Update' : 'Save Activity'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Activity List */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="text-center py-16">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-500 mb-3" />
            <p className="text-sm text-gray-500">Loading activities...</p>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
            <Briefcase className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <h3 className="text-lg font-medium text-gray-900 mb-1">No activities yet</h3>
            <p className="text-sm text-gray-500 mb-4">Start logging your presales work to track progress</p>
            <button
              onClick={() => { resetForm(); setShowForm(true); }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
            >
              <Plus className="w-4 h-4" /> Log Your First Activity
            </button>
          </div>
        ) : (
          filteredActivities.map((activity) => {
            const typeConfig = getActivityTypeConfig(activity.activity_type);
            const outcome = OUTCOMES.find(o => o.id === activity.outcome);
            return (
              <motion.div
                key={activity.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-all group"
              >
                <div className="flex items-start gap-4">
                  {/* Type Badge */}
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg flex-shrink-0 ${typeConfig.color}`}>
                    {typeConfig.icon}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-semibold text-gray-900 text-sm">{activity.title}</h3>
                        <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {new Date(activity.activity_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                          {activity.hours_spent > 0 && (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {activity.hours_spent}h
                            </span>
                          )}
                          {activity.project_name && (
                            <span className="px-2 py-0.5 bg-gray-100 rounded-full text-gray-600">
                              {activity.project_name}
                            </span>
                          )}
                          {outcome && (
                            <span className={`flex items-center gap-1 ${outcome.color}`}>
                              {outcome.icon} {outcome.label}
                            </span>
                          )}
                        </div>
                      </div>
                      {/* Actions */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => handleEdit(activity)} className="p-1.5 hover:bg-gray-100 rounded-lg" title="Edit">
                          <Edit3 className="w-4 h-4 text-gray-500" />
                        </button>
                        <button onClick={() => handleDelete(activity.id)} className="p-1.5 hover:bg-red-50 rounded-lg" title="Delete">
                          <Trash2 className="w-4 h-4 text-red-400" />
                        </button>
                      </div>
                    </div>
                    {activity.description && (
                      <p className="text-sm text-gray-600 mt-2 line-clamp-2">{activity.description}</p>
                    )}
                    {activity.tags && activity.tags.length > 0 && (
                      <div className="flex gap-1.5 mt-2">
                        {activity.tags.map((tag, i) => (
                          <span key={i} className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded text-xs font-medium">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}
