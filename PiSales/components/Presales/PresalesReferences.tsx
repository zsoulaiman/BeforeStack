"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Plus, Building2,
  DollarSign, Cloud, Server, Lightbulb, X,
  Sparkles, Loader2, Target, BookOpen,
  Zap, AlertTriangle, CheckCircle
} from 'lucide-react';

const API_BASE_URL = '';

interface ProposalReference {
  id: number;
  project_id: number;
  deal_id: number | null;
  title: string;
  industry: string | null;
  use_case: string | null;
  customer_size: string | null;
  cloud_provider: string;
  cloud_services: string[] | null;
  monthly_cost: number | null;
  outcome: string | null;
  deal_value: number | null;
  win_factors: string[] | null;
  loss_factors: string[] | null;
  lessons_learned: string | null;
  architecture_pattern_type: string | null;
  tags: string[] | null;
  created_at: string;
  deal_name?: string;
  client_name?: string;
  // from similarity search
  similarity_score?: number;
  success_probability?: number;
}

interface PresalesReferencesProps {
  userEmail: string;
  projectId: number;
}

const OUTCOME_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  won: { color: '#10b981', bg: '#d1fae5', label: 'Won' },
  lost: { color: '#ef4444', bg: '#fee2e2', label: 'Lost' },
  postponed: { color: '#f59e0b', bg: '#fef3c7', label: 'Postponed' },
  poc_requested: { color: '#6366f1', bg: '#e0e7ff', label: 'POC' },
};

export default function PresalesReferences({ userEmail, projectId }: PresalesReferencesProps) {
  const [references, setReferences] = useState<ProposalReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOutcome, setFilterOutcome] = useState<string>('all');
  const [filterIndustry, setFilterIndustry] = useState<string>('all');
  const [selectedRef, setSelectedRef] = useState<ProposalReference | null>(null);

  // Similarity search
  const [showSimilaritySearch, setShowSimilaritySearch] = useState(false);
  const [similarResults, setSimilarResults] = useState<ProposalReference[]>([]);
  const [searchingSimlar, setSearchingSimilar] = useState(false);
  const [similarForm, setSimilarForm] = useState({
    industry: '',
    use_case: '',
    customer_size: '',
    cloud_services: [] as string[],
    budget_range: '',
  });

  // New reference form
  const [showNewForm, setShowNewForm] = useState(false);
  const [savingRef, setSavingRef] = useState(false);
  const [newRefForm, setNewRefForm] = useState({
    title: '', industry: '', use_case: '', customer_size: '',
    cloud_services: [] as string[], monthly_cost: '', outcome: '',
    deal_value: '', win_factors: [] as string[], loss_factors: [] as string[],
    lessons_learned: '', architecture_pattern_type: '', tags: [] as string[],
  });

  const fetchReferences = useCallback(async () => {
    setLoading(true);
    try {
      let url = `${API_BASE_URL}/api/presales/references?user_email=${encodeURIComponent(userEmail)}`;
      if (searchQuery) url += `&search=${encodeURIComponent(searchQuery)}`;
      if (filterOutcome !== 'all') url += `&outcome=${filterOutcome}`;
      if (filterIndustry !== 'all') url += `&industry=${encodeURIComponent(filterIndustry)}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setReferences(Array.isArray(data) ? data : []);
        setError(null);
      } else {
        // Keep any previously loaded references on screen instead of blanking
        // the list (which looked like data loss). Surface the failure instead.
        const body = await res.json().catch(() => ({}));
        setError(body?.error || `Failed to load references (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed to fetch references:', err);
      setError('Network error while loading references. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, [userEmail, searchQuery, filterOutcome, filterIndustry]);

  useEffect(() => {
    // Debounce so rapid typing in the search box does not fire a request per
    // keystroke (which also avoids out-of-order/stale responses).
    const t = setTimeout(() => { fetchReferences(); }, 300);
    return () => clearTimeout(t);
  }, [fetchReferences]);

  const handleSimilaritySearch = async () => {
    setSearchingSimilar(true);
    setActionError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/similar?user_email=${encodeURIComponent(userEmail)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...similarForm,
          budget_range: similarForm.budget_range ? Number.parseFloat(similarForm.budget_range) : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSimilarResults(Array.isArray(data) ? data : []);
      } else {
        const body = await res.json().catch(() => ({}));
        setActionError(body?.error || `Similarity search failed (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed similarity search:', err);
      setActionError('Network error during similarity search.');
    } finally {
      setSearchingSimilar(false);
    }
  };

  const handleCreateReference = async () => {
    if (!newRefForm.title) return;
    setSavingRef(true);
    setActionError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/references?user_email=${encodeURIComponent(userEmail)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newRefForm,
          project_id: projectId,
          monthly_cost: newRefForm.monthly_cost ? Number.parseFloat(newRefForm.monthly_cost) : null,
          deal_value: newRefForm.deal_value ? Number.parseFloat(newRefForm.deal_value) : null,
        }),
      });
      if (res.ok) {
        setShowNewForm(false);
        setNewRefForm({
          title: '', industry: '', use_case: '', customer_size: '',
          cloud_services: [], monthly_cost: '', outcome: '',
          deal_value: '', win_factors: [], loss_factors: [],
          lessons_learned: '', architecture_pattern_type: '', tags: [],
        });
        fetchReferences();
      } else {
        // Keep the form open so the user does not lose their input.
        const body = await res.json().catch(() => ({}));
        setActionError(body?.error || `Failed to create reference (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed to create reference:', err);
      setActionError('Network error while creating the reference.');
    } finally {
      setSavingRef(false);
    }
  };

  const handleDeleteReference = async (id: number) => {
    if (!confirm('Delete this reference?')) return;
    setActionError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/references?id=${id}&user_email=${encodeURIComponent(userEmail)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (selectedRef?.id === id) setSelectedRef(null);
        fetchReferences();
      } else {
        const body = await res.json().catch(() => ({}));
        setActionError(body?.error || `Failed to delete reference (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error('Failed to delete:', err);
      setActionError('Network error while deleting the reference.');
    }
  };

  const industries = [...new Set(references.map(r => r.industry).filter(Boolean))] as string[];
  const formatCurrency = (v: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(v);

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search proposals by title, industry, use case..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
          <select
            value={filterOutcome}
            onChange={e => setFilterOutcome(e.target.value)}
            className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All outcomes</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="postponed">Postponed</option>
            <option value="poc_requested">POC</option>
          </select>
          {industries.length > 0 && (
            <select
              value={filterIndustry}
              onChange={e => setFilterIndustry(e.target.value)}
              className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">All industries</option>
              {industries.map(ind => <option key={ind} value={ind}>{ind}</option>)}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowSimilaritySearch(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-500 to-purple-600 text-white rounded-xl hover:from-violet-600 hover:to-purple-700 text-sm font-medium shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            Find Similar
          </button>
          <button
            onClick={() => setShowNewForm(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl hover:from-orange-600 hover:to-orange-700 text-sm font-medium shadow-sm"
          >
            <Plus className="w-4 h-4" />
            New Reference
          </button>
        </div>
      </div>

      {/* Error banners */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}</span>
          <button onClick={() => fetchReferences()} className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700">Retry</button>
        </div>
      )}
      {actionError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 flex-shrink-0" />{actionError}</span>
          <button onClick={() => setActionError(null)} className="p-1 rounded hover:bg-amber-100"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Stats Bar */}
      <div className="grid grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-3 text-center">
          <p className="text-2xl font-bold text-slate-900">{references.length}</p>
          <p className="text-xs text-slate-500">Total References</p>
        </div>
        <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-3 text-center">
          <p className="text-2xl font-bold text-emerald-700">{references.filter(r => r.outcome === 'won').length}</p>
          <p className="text-xs text-emerald-600">Won Proposals</p>
        </div>
        <div className="bg-red-50 rounded-xl border border-red-200 p-3 text-center">
          <p className="text-2xl font-bold text-red-700">{references.filter(r => r.outcome === 'lost').length}</p>
          <p className="text-xs text-red-600">Lost Proposals</p>
        </div>
        <div className="bg-blue-50 rounded-xl border border-blue-200 p-3 text-center">
          <p className="text-2xl font-bold text-blue-700">{industries.length}</p>
          <p className="text-xs text-blue-600">Industries</p>
        </div>
        <div className="bg-purple-50 rounded-xl border border-purple-200 p-3 text-center">
          <p className="text-2xl font-bold text-purple-700">
            {references.length > 0
              ? `${Math.round((references.filter(r => r.outcome === 'won').length / Math.max(1, references.filter(r => r.outcome === 'won' || r.outcome === 'lost').length)) * 100)}%`
              : '0%'}
          </p>
          <p className="text-xs text-purple-600">Win Rate</p>
        </div>
      </div>

      {/* Reference Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      ) : references.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
          <BookOpen className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p className="text-lg font-medium text-slate-700">No proposal references yet</p>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Close deals with outcomes to automatically build your reference library, or add references manually.
          </p>
          <button
            onClick={() => setShowNewForm(true)}
            className="mt-4 px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600"
          >
            Add First Reference
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {references.map(ref => {
            const style = OUTCOME_STYLES[ref.outcome || ''];
            return (
              <motion.div
                key={ref.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -2 }}
                className="bg-white rounded-xl border border-slate-200 p-5 cursor-pointer hover:shadow-md transition-all"
                onClick={() => setSelectedRef(ref)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {style && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{ color: style.color, backgroundColor: style.bg }}>
                          {style.label}
                        </span>
                      )}
                      {ref.industry && (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full text-[10px] font-medium">
                          {ref.industry}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{ref.title}</h3>
                    {ref.client_name && <p className="text-xs text-slate-500">{ref.client_name}</p>}
                  </div>
                  {ref.deal_value && (
                    <span className="text-sm font-bold text-slate-700">{formatCurrency(ref.deal_value)}</span>
                  )}
                </div>

                {ref.use_case && (
                  <p className="text-xs text-slate-600 mb-2 line-clamp-2">{ref.use_case}</p>
                )}

                {ref.cloud_services && ref.cloud_services.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-2">
                    {ref.cloud_services.slice(0, 4).map((svc, i) => (
                      <span key={i} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-medium">{svc}</span>
                    ))}
                    {ref.cloud_services.length > 4 && (
                      <span className="text-[10px] text-slate-400">+{ref.cloud_services.length - 4}</span>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] text-slate-400 pt-2 border-t border-slate-100">
                  {ref.monthly_cost && <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{formatCurrency(ref.monthly_cost)}/mo</span>}
                  {ref.architecture_pattern_type && <span className="flex items-center gap-1"><Server className="w-3 h-3" />{ref.architecture_pattern_type}</span>}
                  <span>{new Date(ref.created_at).toLocaleDateString()}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Detail Panel */}
      <AnimatePresence>
        {selectedRef && (
          <motion.div className="fixed inset-0 z-50 flex justify-end"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setSelectedRef(null)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setSelectedRef(null); }} />
            <motion.div
              className="relative bg-white shadow-2xl w-[560px] h-full overflow-y-auto"
              initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            >
              <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 z-10 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">{selectedRef.title}</h2>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleDeleteReference(selectedRef.id)}
                    className="p-2 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><X className="w-4 h-4" /></button>
                  <button onClick={() => setSelectedRef(null)} className="p-2 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5 text-slate-500" /></button>
                </div>
              </div>
              <div className="p-6 space-y-5">
                {/* Outcome badge */}
                {selectedRef.outcome && (
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1.5 rounded-full text-sm font-semibold"
                      style={{ color: OUTCOME_STYLES[selectedRef.outcome]?.color, backgroundColor: OUTCOME_STYLES[selectedRef.outcome]?.bg }}>
                      {OUTCOME_STYLES[selectedRef.outcome]?.label}
                    </span>
                    {selectedRef.deal_value && <span className="text-lg font-bold text-slate-900">{formatCurrency(selectedRef.deal_value)}</span>}
                    {selectedRef.monthly_cost && <span className="text-sm text-slate-500">{formatCurrency(selectedRef.monthly_cost)}/mo</span>}
                  </div>
                )}

                {/* Meta */}
                <div className="grid grid-cols-2 gap-3">
                  {selectedRef.industry && (
                    <div className="p-3 bg-slate-50 rounded-xl">
                      <p className="text-[10px] text-slate-500 uppercase font-semibold">Industry</p>
                      <p className="text-sm font-medium text-slate-900">{selectedRef.industry}</p>
                    </div>
                  )}
                  {selectedRef.customer_size && (
                    <div className="p-3 bg-slate-50 rounded-xl">
                      <p className="text-[10px] text-slate-500 uppercase font-semibold">Customer Size</p>
                      <p className="text-sm font-medium text-slate-900">{selectedRef.customer_size.replace('_', ' ')}</p>
                    </div>
                  )}
                  {selectedRef.architecture_pattern_type && (
                    <div className="p-3 bg-slate-50 rounded-xl">
                      <p className="text-[10px] text-slate-500 uppercase font-semibold">Architecture</p>
                      <p className="text-sm font-medium text-slate-900">{selectedRef.architecture_pattern_type}</p>
                    </div>
                  )}
                  {selectedRef.client_name && (
                    <div className="p-3 bg-slate-50 rounded-xl">
                      <p className="text-[10px] text-slate-500 uppercase font-semibold">Client</p>
                      <p className="text-sm font-medium text-slate-900">{selectedRef.client_name}</p>
                    </div>
                  )}
                </div>

                {/* Use Case */}
                {selectedRef.use_case && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase mb-1">Use Case / Business Problem</h4>
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{selectedRef.use_case}</p>
                  </div>
                )}

                {/* Cloud Services */}
                {selectedRef.cloud_services && selectedRef.cloud_services.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Cloud Services</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedRef.cloud_services.map((svc, i) => (
                        <span key={i} className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium">{svc}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Win/Loss Factors */}
                {selectedRef.win_factors && selectedRef.win_factors.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-emerald-600 uppercase mb-2">Win Factors</h4>
                    <div className="space-y-1">
                      {selectedRef.win_factors.map((f, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-slate-700">
                          <CheckCircle className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {selectedRef.loss_factors && selectedRef.loss_factors.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-red-600 uppercase mb-2">Loss Factors</h4>
                    <div className="space-y-1">
                      {selectedRef.loss_factors.map((f, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-slate-700">
                          <AlertTriangle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Lessons */}
                {selectedRef.lessons_learned && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                    <h4 className="text-xs font-semibold text-amber-700 uppercase mb-1 flex items-center gap-1">
                      <Lightbulb className="w-3 h-3" /> Lessons Learned
                    </h4>
                    <p className="text-sm text-amber-900 whitespace-pre-wrap">{selectedRef.lessons_learned}</p>
                  </div>
                )}

                {/* Tags */}
                {selectedRef.tags && selectedRef.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedRef.tags.map((t, i) => (
                      <span key={i} className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded text-xs font-medium">{t}</span>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Similarity Search Modal */}
      <AnimatePresence>
        {showSimilaritySearch && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowSimilaritySearch(false)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setShowSimilaritySearch(false); }} />
            <motion.div
              className="relative bg-white rounded-2xl shadow-2xl w-[900px] max-h-[85vh] overflow-y-auto"
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="sticky top-0 bg-gradient-to-r from-violet-500 to-purple-600 px-6 py-5 rounded-t-2xl z-10">
                <div className="flex items-center justify-between">
                  <div className="text-white">
                    <h2 className="text-lg font-bold flex items-center gap-2"><Sparkles className="w-5 h-5" /> Smart Proposal Finder</h2>
                    <p className="text-sm text-white/80">Describe your new opportunity and find similar past proposals</p>
                  </div>
                  <button onClick={() => setShowSimilaritySearch(false)} className="p-2 hover:bg-white/20 rounded-lg text-white"><X className="w-5 h-5" /></button>
                </div>
              </div>

              <div className="p-6">
                {/* Search Form */}
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Industry</label>
                    <input
                      type="text"
                      value={similarForm.industry}
                      onChange={e => setSimilarForm({ ...similarForm, industry: e.target.value })}
                      placeholder="e.g. Banking & Finance"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Customer Size</label>
                    <select
                      value={similarForm.customer_size}
                      onChange={e => setSimilarForm({ ...similarForm, customer_size: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    >
                      <option value="">Any size</option>
                      <option value="startup">Startup</option>
                      <option value="smb">SMB</option>
                      <option value="mid_market">Mid-Market</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Use Case / Description</label>
                    <textarea
                      value={similarForm.use_case}
                      onChange={e => setSimilarForm({ ...similarForm, use_case: e.target.value })}
                      placeholder="e.g. AI fraud detection platform for a mid-size bank processing 1M transactions/day"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20 min-h-[70px]"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Monthly Budget ($)</label>
                    <input
                      type="number"
                      value={similarForm.budget_range}
                      onChange={e => setSimilarForm({ ...similarForm, budget_range: e.target.value })}
                      placeholder="e.g. 25000"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      onClick={handleSimilaritySearch}
                      disabled={searchingSimlar}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-violet-500 to-purple-600 text-white rounded-xl hover:from-violet-600 hover:to-purple-700 disabled:opacity-50 text-sm font-medium"
                    >
                      {searchingSimlar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      {searchingSimlar ? 'Searching...' : 'Find Similar Proposals'}
                    </button>
                  </div>
                </div>

                {/* Results */}
                {similarResults.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                      <Target className="w-4 h-4 text-purple-500" />
                      Top Similar References ({similarResults.length})
                    </h3>
                    <div className="space-y-3">
                      {similarResults.map((ref, idx) => {
                        const style = OUTCOME_STYLES[ref.outcome || ''];
                        return (
                          <div key={ref.id} className="bg-white border border-slate-200 rounded-xl p-4 hover:shadow-md transition-shadow">
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
                                {idx + 1}
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <h4 className="text-sm font-bold text-slate-900">{ref.title}</h4>
                                  {style && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                      style={{ color: style.color, backgroundColor: style.bg }}>{style.label}</span>
                                  )}
                                </div>
                                {ref.client_name && <p className="text-xs text-slate-500">{ref.client_name}</p>}
                                {ref.use_case && <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ref.use_case}</p>}

                                <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                                  {ref.industry && <span className="flex items-center gap-1"><Building2 className="w-3 h-3" />{ref.industry}</span>}
                                  {ref.deal_value && <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{formatCurrency(ref.deal_value)}</span>}
                                  {ref.monthly_cost && <span className="flex items-center gap-1"><Cloud className="w-3 h-3" />{formatCurrency(ref.monthly_cost)}/mo</span>}
                                </div>

                                {ref.cloud_services && ref.cloud_services.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-2">
                                    {ref.cloud_services.slice(0, 5).map((s, i) => (
                                      <span key={i} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px]">{s}</span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="text-right flex-shrink-0">
                                {ref.success_probability && (
                                  <div className={`text-lg font-bold ${ref.success_probability >= 60 ? 'text-emerald-600' : ref.success_probability >= 40 ? 'text-amber-600' : 'text-red-600'}`}>
                                    {ref.success_probability}%
                                  </div>
                                )}
                                <p className="text-[10px] text-slate-400">Success prob.</p>
                                <div className="mt-1 w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full" style={{
                                    width: `${ref.similarity_score || 0}%`,
                                    backgroundColor: (ref.similarity_score || 0) > 50 ? '#10b981' : '#f59e0b'
                                  }} />
                                </div>
                                <p className="text-[10px] text-slate-400 mt-0.5">Match: {ref.similarity_score || 0}%</p>
                              </div>
                            </div>
                            {ref.lessons_learned && (
                              <div className="mt-2 p-2 bg-amber-50 rounded-lg text-xs text-amber-800 flex items-start gap-1">
                                <Lightbulb className="w-3 h-3 mt-0.5 flex-shrink-0" />
                                <span className="line-clamp-2">{ref.lessons_learned}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!searchingSimlar && similarResults.length === 0 && similarForm.use_case && (
                  <div className="text-center py-8 text-slate-500">
                    <Search className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="text-sm">No similar proposals found. Try broadening your search criteria.</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Reference Form Modal */}
      <AnimatePresence>
        {showNewForm && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowNewForm(false)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setShowNewForm(false); }} />
            <motion.div
              className="relative bg-white rounded-2xl shadow-2xl w-[600px] max-h-[80vh] overflow-y-auto"
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 rounded-t-2xl z-10">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">New Proposal Reference</h2>
                  <button onClick={() => setShowNewForm(false)} className="p-2 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5 text-slate-500" /></button>
                </div>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Title *</label>
                  <input type="text" value={newRefForm.title}
                    onChange={e => setNewRefForm({ ...newRefForm, title: e.target.value })}
                    placeholder="e.g. Banking Fraud Detection System"
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Industry</label>
                    <input type="text" value={newRefForm.industry}
                      onChange={e => setNewRefForm({ ...newRefForm, industry: e.target.value })}
                      placeholder="e.g. Banking"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Outcome</label>
                    <select value={newRefForm.outcome}
                      onChange={e => setNewRefForm({ ...newRefForm, outcome: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20">
                      <option value="">Select...</option>
                      <option value="won">Won</option>
                      <option value="lost">Lost</option>
                      <option value="postponed">Postponed</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Use Case</label>
                  <textarea value={newRefForm.use_case}
                    onChange={e => setNewRefForm({ ...newRefForm, use_case: e.target.value })}
                    placeholder="Describe the use case..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[60px]" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Deal Value ($)</label>
                    <input type="number" value={newRefForm.deal_value}
                      onChange={e => setNewRefForm({ ...newRefForm, deal_value: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Monthly Cost ($)</label>
                    <input type="number" value={newRefForm.monthly_cost}
                      onChange={e => setNewRefForm({ ...newRefForm, monthly_cost: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Architecture Pattern</label>
                  <input type="text" value={newRefForm.architecture_pattern_type}
                    onChange={e => setNewRefForm({ ...newRefForm, architecture_pattern_type: e.target.value })}
                    placeholder="e.g. Event-driven microservices"
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Lessons Learned</label>
                  <textarea value={newRefForm.lessons_learned}
                    onChange={e => setNewRefForm({ ...newRefForm, lessons_learned: e.target.value })}
                    placeholder="Key takeaways..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[60px]" />
                </div>
              </div>
              <div className="sticky bottom-0 bg-white border-t border-slate-200 px-6 py-4 rounded-b-2xl flex justify-end gap-3">
                <button onClick={() => setShowNewForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl">Cancel</button>
                <button onClick={handleCreateReference} disabled={!newRefForm.title || savingRef}
                  className="flex items-center gap-2 px-6 py-2.5 bg-orange-500 text-white rounded-xl hover:bg-orange-600 disabled:opacity-50 text-sm font-medium">
                  {savingRef ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  {savingRef ? 'Saving...' : 'Create Reference'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
