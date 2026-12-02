"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useRouter } from "next/navigation";
import { 
  Library, Plus, Search, Filter, RefreshCw, X,
  Lightbulb, MessageSquare, TrendingUp, Users, DollarSign, Brain
} from "lucide-react";
import CategorySidebar from "@/components/KnowledgeBank/CategorySidebar";
import SearchBar from "@/components/KnowledgeBank/SearchBar";
import FilterBar from "@/components/KnowledgeBank/FilterBar";
import StatsBar from "@/components/KnowledgeBank/StatsBar";
import ViewToggle from "@/components/KnowledgeBank/ViewToggle";
import EntryCard from "@/components/KnowledgeBank/EntryCard";
import EntryListItem from "@/components/KnowledgeBank/EntryListItem";
import EntryDetailPanel from "@/components/KnowledgeBank/EntryDetailPanel";
import CreateEditModal from "@/components/KnowledgeBank/CreateEditModal";
import AIMatcherPanel from "@/components/KnowledgeBank/AIMatcherPanel";
import BulkImportModal from "@/components/KnowledgeBank/BulkImportModal";
import SolutionPatternCard, { SolutionPattern } from "@/components/KnowledgeBank/SolutionPatternCard";
import SolutionPatternDetail from "@/components/KnowledgeBank/SolutionPatternDetail";
import SolutionPatternModal from "@/components/KnowledgeBank/SolutionPatternModal";
import {
  KnowledgeEntry,
  KnowledgeCategory,
  KnowledgeStats,
  KnowledgeVariation,
  KnowledgePricingLink,
  ViewMode,
  getFreshnessStatus,
} from "@/lib/database/schemas/knowledge-bank-enhanced";

type MainTab = 'solutions' | 'qa';

export default function KnowledgeBankPage() {
  const { user, subscription } = useAuth();
  const router = useRouter();

  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);
  const [mainTab, setMainTab] = useState<MainTab>('solutions');

  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) {
        setTenantSubscriptionTier(null);
        return;
      }
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const isEnterprise = (subscription?.status === 'active' && subscription?.plan === 'enterprise') || tenantSubscriptionTier === 'enterprise';

  // ==========================================
  // Q&A KNOWLEDGE STATE (existing)
  // ==========================================
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [stats, setStats] = useState<KnowledgeStats>({
    total: 0, approved: 0, draft: 0, coverage: 0, newThisWeek: 0, staleCount: 0, avgWinRate: 0, topCategories: []
  });
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState<'text' | 'semantic'>('text');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [activeFilters, setActiveFilters] = useState<Record<string, any>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<KnowledgeEntry | null>(null);
  const [selectedVariations, setSelectedVariations] = useState<KnowledgeVariation[]>([]);
  const [selectedPricingLinks, setSelectedPricingLinks] = useState<KnowledgePricingLink[]>([]);
  const [showDetailPanel, setShowDetailPanel] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAIMatcher, setShowAIMatcher] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnowledgeEntry | null>(null);

  // ==========================================
  // SOLUTION PATTERNS STATE (new)
  // ==========================================
  const [patterns, setPatterns] = useState<SolutionPattern[]>([]);
  const [patternsLoading, setPatternsLoading] = useState(true);
  const [patternSearch, setPatternSearch] = useState('');
  const [selectedPattern, setSelectedPattern] = useState<SolutionPattern | null>(null);
  const [showPatternDetail, setShowPatternDetail] = useState(false);
  const [showPatternModal, setShowPatternModal] = useState(false);
  const [editingPattern, setEditingPattern] = useState<SolutionPattern | null>(null);
  const [patternFilter, setPatternFilter] = useState<{ industry?: string; complexity?: string }>({});

  const getTenantId = useCallback(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('currentTenantId') || 'default';
    }
    return 'default';
  }, []);

  // ==========================================
  // SOLUTION PATTERNS CRUD
  // ==========================================
  const fetchPatterns = useCallback(async () => {
    setPatternsLoading(true);
    try {
      const params = new URLSearchParams();
      if (patternSearch) params.append('search', patternSearch);
      if (patternFilter.industry) params.append('industry', patternFilter.industry);
      if (patternFilter.complexity) params.append('complexity', patternFilter.complexity);
      const res = await fetch(`/api/knowledge-bank/solution-patterns?${params}`);
      if (res.ok) {
        const data = await res.json();
        setPatterns(data.patterns || []);
      }
    } catch (err) {
      console.error('Failed to fetch solution patterns:', err);
    } finally {
      setPatternsLoading(false);
    }
  }, [patternSearch, patternFilter]);

  const handleCreatePattern = async (data: Partial<SolutionPattern>) => {
    if (!user?.email) return;
    try {
      const res = await fetch('/api/knowledge-bank/solution-patterns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, created_by: user.email }),
      });
      if (res.ok) fetchPatterns();
    } catch (err) {
      console.error('Failed to create pattern:', err);
    }
  };

  const handleUpdatePattern = async (data: Partial<SolutionPattern>) => {
    if (!editingPattern) return;
    try {
      const res = await fetch(`/api/knowledge-bank/solution-patterns/${editingPattern.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        fetchPatterns();
        if (selectedPattern?.id === editingPattern.id) {
          const updated = await res.json();
          setSelectedPattern(updated);
        }
      }
    } catch (err) {
      console.error('Failed to update pattern:', err);
    }
  };

  const handleDeletePattern = async () => {
    if (!selectedPattern || !confirm('Delete this solution pattern?')) return;
    try {
      const res = await fetch(`/api/knowledge-bank/solution-patterns/${selectedPattern.id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchPatterns();
        setShowPatternDetail(false);
        setSelectedPattern(null);
      }
    } catch (err) {
      console.error('Failed to delete pattern:', err);
    }
  };

  useEffect(() => {
    if (mainTab === 'solutions') fetchPatterns();
  }, [mainTab, patternSearch, patternFilter]);

  // ==========================================
  // Q&A KNOWLEDGE CRUD (existing)
  // ==========================================
  const fetchEntries = useCallback(async () => {
    if (!user?.email) return;
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ user_email: user.email });
      if (searchQuery) params.append('search', searchQuery);
      if (selectedCategoryId && selectedCategoryId > 0) {
        const cat = categories.find(c => c.id === selectedCategoryId);
        if (cat) params.append('category', cat.name);
      }
      if (activeFilters.approved) params.append('approved', 'true');

      const res = await fetch(`/api/knowledge-bank?${params}`);
      if (res.ok) {
        const data = await res.json();
        const entriesWithFreshness = (data.entries || []).map((entry: KnowledgeEntry) => ({
          ...entry,
          freshness: getFreshnessStatus(entry.updated_at),
        }));
        setEntries(entriesWithFreshness);
        const cats: KnowledgeCategory[] = (data.categories || []).map((cat: { category: string; count: number }, idx: number) => ({
          id: idx + 1,
          tenant_id: getTenantId(),
          name: cat.category,
          slug: cat.category.toLowerCase().replace(/\s+/g, '-'),
          color: ['#6A5ACD', '#2E8B57', '#CD853F', '#4682B4', '#9370DB'][idx % 5],
          icon: 'folder',
          sort_order: idx,
          entry_count: cat.count,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }));
        setCategories(cats);
        const total = entriesWithFreshness.length;
        const approved = entriesWithFreshness.filter((e: KnowledgeEntry) => e.approved).length;
        const staleCount = entriesWithFreshness.filter((e: KnowledgeEntry) => e.freshness === 'stale').length;
        const newThisWeek = entriesWithFreshness.filter((e: KnowledgeEntry) => {
          const created = new Date(e.created_at);
          const weekAgo = new Date();
          weekAgo.setDate(weekAgo.getDate() - 7);
          return created > weekAgo;
        }).length;
        setStats({
          total, approved, draft: total - approved,
          coverage: total > 0 ? Math.round((approved / total) * 100) : 0,
          newThisWeek, staleCount, avgWinRate: 0,
          topCategories: cats.slice(0, 5).map(c => ({ name: c.name, count: c.entry_count })),
        });
      }
    } catch (err) {
      console.error('Failed to fetch knowledge bank:', err);
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, searchQuery, selectedCategoryId, activeFilters, categories, getTenantId]);

  const fetchEntryDetails = async (entryId: number) => {
    if (!user?.email) return;
    try {
      const res = await fetch(`/api/knowledge-bank/${entryId}?user_email=${user.email}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedEntry(data);
        setSelectedVariations(data.variations || []);
        setSelectedPricingLinks(data.pricing_links || []);
        setShowDetailPanel(true);
      }
    } catch (err) {
      console.error('Failed to fetch entry details:', err);
    }
  };

  useEffect(() => {
    if (mainTab === 'qa') fetchEntries();
  }, [user?.email, searchQuery, selectedCategoryId, activeFilters, mainTab]);

  const handleCreateEntry = async (data: Partial<KnowledgeEntry>) => {
    if (!user?.email) return;
    try {
      const res = await fetch('/api/knowledge-bank', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: getTenantId(), ...data }),
      });
      if (res.ok) fetchEntries();
    } catch (err) {
      console.error('Failed to create entry:', err);
    }
  };

  const handleDeleteEntry = async (entryId: number) => {
    if (!user?.email || !confirm('Are you sure you want to delete this entry?')) return;
    try {
      const res = await fetch(`/api/knowledge-bank/${entryId}?user_email=${user.email}`, { method: 'DELETE' });
      if (res.ok) {
        fetchEntries();
        if (selectedEntry?.id === entryId) { setShowDetailPanel(false); setSelectedEntry(null); }
      }
    } catch (err) {
      console.error('Failed to delete entry:', err);
    }
  };

  const handleCopyEntry = (entry: KnowledgeEntry) => {
    navigator.clipboard.writeText(entry.answer.replace(/<[^>]*>/g, ''));
  };

  const handleAIMatch = async (questions: string[]) => {
    try {
      const res = await fetch('/api/knowledge-bank/ai-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questions, tenant_id: getTenantId() }),
      });
      if (res.ok) return await res.json();
      return { matches: [], summary: { totalQuestions: 0, questionsWithMatches: 0, gaps: 0, coveragePercent: 0 } };
    } catch (err) {
      console.error('AI match failed:', err);
      return { matches: [], summary: { totalQuestions: 0, questionsWithMatches: 0, gaps: 0, coveragePercent: 0 } };
    }
  };

  const handleBulkImport = async (importEntries: { question: string; answer: string; category?: string; tags?: string[] }[]) => {
    let success = 0;
    let failed = 0;
    for (const entry of importEntries) {
      try {
        const res = await fetch('/api/knowledge-bank', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tenant_id: getTenantId(), ...entry }),
        });
        if (res.ok) success++;
        else failed++;
      } catch { failed++; }
    }
    fetchEntries();
    return { success, failed };
  };

  // ==========================================
  // RENDER
  // ==========================================

  const mainTabs = [
    { id: 'solutions' as MainTab, label: 'Solution Patterns', icon: Lightbulb, desc: 'Repeatable architecture & business solutions' },
    { id: 'qa' as MainTab, label: 'Q&A Knowledge', icon: MessageSquare, desc: 'Question & answer repository' },
  ];

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col bg-white">
      {/* TOP NAVIGATION: Intelligence Tabs */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-500 rounded-lg flex items-center justify-center">
            <Brain className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white">Presales Intelligence Engine</h1>
            <p className="text-[10px] text-slate-400">Shared across all projects & organizations</p>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-slate-800/50 rounded-lg p-1">
          {mainTabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setMainTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium transition-all ${
                mainTab === tab.id
                  ? 'bg-amber-500 text-white shadow-lg'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
        {/* Quick stats */}
        <div className="flex items-center gap-4 text-[10px] text-slate-400">
          <span className="flex items-center gap-1"><Lightbulb className="w-3 h-3" />{patterns.length} Patterns</span>
          <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{stats.total} Q&A</span>
        </div>
      </div>

      {/* ============= SOLUTION PATTERNS TAB ============= */}
      {mainTab === 'solutions' && (() => {
        const activePatterns = patterns.filter(p => p.status === 'active').length;
        const draftPatterns = patterns.filter(p => p.status === 'draft').length;
        const avgWinRate = patterns.length > 0
          ? Math.round(patterns.filter(p => p.win_rate).reduce((s, p) => s + (p.win_rate || 0), 0) / Math.max(patterns.filter(p => p.win_rate).length, 1))
          : 0;
        const totalExperts = patterns.reduce((s, p) => s + (p.experts?.length || 0), 0);
        const industries = patterns.reduce((acc, p) => {
          if (p.industry) acc[p.industry] = (acc[p.industry] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
        const complexities = { low: patterns.filter(p => p.complexity_level === 'low').length, medium: patterns.filter(p => p.complexity_level === 'medium').length, high: patterns.filter(p => p.complexity_level === 'high').length };
        const providers = patterns.reduce((acc, p) => { (p.cloud_providers || []).forEach(pr => { acc[pr] = (acc[pr] || 0) + 1; }); return acc; }, {} as Record<string, number>);

        return (
        <div className="flex-1 flex overflow-hidden">
          {/* Smart Sidebar */}
          <aside className="w-64 border-r border-slate-200 bg-gradient-to-b from-slate-50 to-white flex-shrink-0 hidden lg:flex flex-col overflow-y-auto">
            {/* Pattern Stats */}
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-3">Pattern Overview</h2>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-lg p-2.5 border border-amber-100">
                  <p className="text-lg font-bold text-amber-700">{patterns.length}</p>
                  <p className="text-[10px] text-amber-600">Total</p>
                </div>
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg p-2.5 border border-green-100">
                  <p className="text-lg font-bold text-green-700">{activePatterns}</p>
                  <p className="text-[10px] text-green-600">Active</p>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg p-2.5 border border-blue-100">
                  <p className="text-lg font-bold text-blue-700">{avgWinRate}%</p>
                  <p className="text-[10px] text-blue-600">Avg Win Rate</p>
                </div>
                <div className="bg-gradient-to-br from-purple-50 to-fuchsia-50 rounded-lg p-2.5 border border-purple-100">
                  <p className="text-lg font-bold text-purple-700">{totalExperts}</p>
                  <p className="text-[10px] text-purple-600">Experts</p>
                </div>
              </div>
            </div>

            {/* Intelligence Layers */}
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Intelligence Layers</h2>
              <div className="space-y-0.5">
                {[
                  { icon: Lightbulb, label: 'Solution', color: 'text-amber-600', bg: 'bg-amber-50', desc: 'Architecture & context' },
                  { icon: DollarSign, label: 'Commercial', color: 'text-green-600', bg: 'bg-green-50', desc: 'Pricing & margins' },
                  { icon: Users, label: 'Delivery', color: 'text-blue-600', bg: 'bg-blue-50', desc: 'Teams & effort' },
                  { icon: TrendingUp, label: 'Opportunity', color: 'text-purple-600', bg: 'bg-purple-50', desc: 'Win/loss history' },
                  { icon: Brain, label: 'Expert', color: 'text-red-600', bg: 'bg-red-50', desc: 'People & skills' },
                ].map((layer, i) => (
                  <div key={i} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg hover:${layer.bg} transition-colors group cursor-default`}>
                    <div className={`w-6 h-6 rounded-md ${layer.bg} flex items-center justify-center`}>
                      <layer.icon className={`w-3.5 h-3.5 ${layer.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700">{layer.label}</p>
                      <p className="text-[10px] text-slate-400">{layer.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Industry Breakdown */}
            {Object.keys(industries).length > 0 && (
              <div className="p-4 border-b border-slate-100">
                <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">By Industry</h2>
                <div className="space-y-1.5">
                  {Object.entries(industries).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([ind, count]) => (
                    <button key={ind} onClick={() => setPatternFilter(f => f.industry === ind ? { ...f, industry: undefined } : { ...f, industry: ind })}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors ${patternFilter.industry === ind ? 'bg-amber-100 text-amber-800 font-medium' : 'text-slate-600 hover:bg-slate-100'}`}>
                      <span className="truncate">{ind}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${patternFilter.industry === ind ? 'bg-amber-200' : 'bg-slate-100'}`}>{count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Complexity Distribution */}
            <div className="p-4 border-b border-slate-100">
              <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Complexity</h2>
              <div className="flex gap-1.5">
                {([['low', 'green', complexities.low], ['medium', 'amber', complexities.medium], ['high', 'red', complexities.high]] as [string, string, number][]).map(([level, color, count]) => (
                  <button key={level} onClick={() => setPatternFilter(f => f.complexity === level ? { ...f, complexity: undefined } : { ...f, complexity: level })}
                    className={`flex-1 text-center py-2 rounded-lg border text-xs font-medium transition-all ${
                      patternFilter.complexity === level
                        ? `bg-${color}-100 border-${color}-300 text-${color}-800`
                        : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                    }`}>
                    <p className="text-sm font-bold">{count}</p>
                    <p className="text-[10px] capitalize">{level}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Cloud Providers */}
            {Object.keys(providers).length > 0 && (
              <div className="p-4 border-b border-slate-100">
                <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Cloud Providers</h2>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(providers).sort((a, b) => b[1] - a[1]).map(([pr, count]) => (
                    <span key={pr} className={`text-[10px] font-medium px-2 py-1 rounded-md ${
                      pr.toLowerCase() === 'gcp' ? 'bg-blue-50 text-blue-700 border border-blue-100' :
                      pr.toLowerCase() === 'aws' ? 'bg-orange-50 text-orange-700 border border-orange-100' :
                      'bg-sky-50 text-sky-700 border border-sky-100'
                    }`}>
                      {pr.toUpperCase()} ({count})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Actions */}
            <div className="p-4">
              <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Quick Actions</h2>
              <div className="space-y-1.5">
                <button onClick={() => { setEditingPattern(null); setShowPatternModal(true); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-amber-700 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors font-medium">
                  <Plus className="w-3.5 h-3.5" /> New Pattern
                </button>
                <button onClick={() => { setPatternFilter({}); setPatternSearch(''); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-600 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors">
                  <RefreshCw className="w-3.5 h-3.5" /> Reset Filters
                </button>
              </div>
            </div>
          </aside>

          {/* Main content */}
          <main className="flex-1 flex flex-col overflow-hidden bg-slate-50/50">
            {/* Search + Actions Header */}
            <header className="bg-white border-b border-slate-200 px-5 py-3">
              <div className="flex items-center gap-3">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={patternSearch}
                    onChange={e => setPatternSearch(e.target.value)}
                    placeholder="Search patterns by name, industry, technology..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-400 bg-slate-50 placeholder:text-slate-400"
                  />
                </div>
                <select
                  value={patternFilter.complexity || ''}
                  onChange={e => setPatternFilter(f => ({ ...f, complexity: e.target.value || undefined }))}
                  className="px-3 py-2.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                >
                  <option value="">All Complexity</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
                <button
                  onClick={() => { setEditingPattern(null); setShowPatternModal(true); }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl hover:from-amber-600 hover:to-orange-600 transition-all font-medium text-sm shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  New Pattern
                </button>
              </div>
              {/* Active filters */}
              {(patternFilter.industry || patternFilter.complexity || patternSearch) && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10px] text-slate-400">Active filters:</span>
                  {patternFilter.industry && (
                    <button onClick={() => setPatternFilter(f => ({ ...f, industry: undefined }))}
                      className="text-[10px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full flex items-center gap-1 hover:bg-amber-200">
                      {patternFilter.industry} <X className="w-3 h-3" />
                    </button>
                  )}
                  {patternFilter.complexity && (
                    <button onClick={() => setPatternFilter(f => ({ ...f, complexity: undefined }))}
                      className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full flex items-center gap-1 hover:bg-blue-200">
                      {patternFilter.complexity} <X className="w-3 h-3" />
                    </button>
                  )}
                  {patternSearch && (
                    <button onClick={() => setPatternSearch('')}
                      className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full flex items-center gap-1 hover:bg-slate-200">
                      &quot;{patternSearch}&quot; <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </header>

            {/* Summary Stats Bar */}
            {patterns.length > 0 && (
              <div className="bg-white border-b border-slate-100 px-5 py-2.5">
                <div className="flex items-center gap-6 text-[11px] text-slate-500">
                  <span><strong className="text-slate-800">{patterns.length}</strong> patterns</span>
                  <span className="text-slate-300">|</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-green-400" /><strong className="text-slate-800">{activePatterns}</strong> active</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /><strong className="text-slate-800">{draftPatterns}</strong> draft</span>
                  {avgWinRate > 0 && (<><span className="text-slate-300">|</span><span>Avg win rate: <strong className="text-green-700">{avgWinRate}%</strong></span></>)}
                </div>
              </div>
            )}

            {/* Content Grid */}
            <div className="flex-1 overflow-y-auto p-5">
              {patternsLoading ? (
                <div className="flex items-center justify-center h-64">
                  <div className="w-8 h-8 border-2 border-slate-300 border-t-amber-600 rounded-full animate-spin" />
                </div>
              ) : patterns.length === 0 ? (
                <div className="max-w-lg mx-auto mt-16">
                  <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-100 p-10 text-center">
                    <div className="w-16 h-16 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-lg shadow-amber-200/50">
                      <Lightbulb className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">Build Your Solution Library</h3>
                    <p className="text-sm text-slate-600 mb-1">Solution patterns capture repeatable architecture & business solutions.</p>
                    <p className="text-xs text-slate-400 mb-6 leading-relaxed">
                      Each pattern stores 5 intelligence layers: solution context, commercial benchmarks,
                      delivery models, opportunity history, and expert contacts — everything your presales team needs.
                    </p>
                    <button
                      onClick={() => { setEditingPattern(null); setShowPatternModal(true); }}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl hover:from-amber-600 hover:to-orange-600 text-sm font-medium shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Pattern
                    </button>
                  </div>
                  {/* Tips */}
                  <div className="grid grid-cols-3 gap-3 mt-5">
                    {[
                      { icon: Lightbulb, title: 'Architecture', desc: 'Define tech stack, cloud services, and integration model' },
                      { icon: DollarSign, title: 'Pricing', desc: 'Set deal ranges, margins, and competitor benchmarks' },
                      { icon: Users, title: 'Team', desc: 'Specify roles, skills, effort estimation, and duration' },
                    ].map((tip, i) => (
                      <div key={i} className="bg-white rounded-xl border border-slate-200 p-4 text-center">
                        <tip.icon className="w-5 h-5 text-slate-400 mx-auto mb-2" />
                        <p className="text-xs font-semibold text-slate-700">{tip.title}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">{tip.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {patterns.map(p => (
                    <SolutionPatternCard
                      key={p.id}
                      pattern={p}
                      isSelected={selectedPattern?.id === p.id}
                      onClick={() => { setSelectedPattern(p); setShowPatternDetail(true); }}
                    />
                  ))}
                </div>
              )}
            </div>
          </main>

          {/* Detail Panel */}
          <SolutionPatternDetail
            pattern={selectedPattern}
            isOpen={showPatternDetail}
            onClose={() => { setShowPatternDetail(false); setSelectedPattern(null); }}
            onEdit={() => { setEditingPattern(selectedPattern); setShowPatternModal(true); }}
            onDelete={handleDeletePattern}
          />

          {/* Create/Edit Modal */}
          <SolutionPatternModal
            pattern={editingPattern}
            isOpen={showPatternModal}
            onClose={() => { setShowPatternModal(false); setEditingPattern(null); }}
            onSave={editingPattern ? handleUpdatePattern : handleCreatePattern}
          />
        </div>
        );
      })()}

      {/* ============= Q&A KNOWLEDGE TAB ============= */}
      {mainTab === 'qa' && (
        <div className="flex-1 flex overflow-hidden">
          <aside className="w-64 border-r border-slate-200 bg-slate-50 flex-shrink-0 hidden lg:block">
            <CategorySidebar
              categories={categories}
              selectedId={selectedCategoryId}
              onSelect={setSelectedCategoryId}
              totalEntries={stats.total}
            />
          </aside>

          <main className="flex-1 flex flex-col overflow-hidden">
            <header className="bg-white border-b border-slate-200 p-4">
              <div className="flex items-center gap-2 mb-3">
                <SearchBar
                  value={searchQuery}
                  onChange={setSearchQuery}
                  mode={searchMode}
                  onModeChange={setSearchMode}
                />
                <ViewToggle mode={viewMode} onChange={setViewMode} />
                <button
                  onClick={() => setShowFilters(!showFilters)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-colors ${
                    showFilters ? 'bg-orange-50 border-orange-300 text-orange-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="w-4 h-4" />
                </button>
                <button
                  onClick={() => { setEditingEntry(null); setShowCreateModal(true); }}
                  className="flex items-center gap-2 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors font-medium"
                >
                  <Plus className="w-4 h-4" />
                  <span className="hidden sm:inline">Add Entry</span>
                </button>
              </div>
              <StatsBar stats={stats} isLoading={isLoading} />
            </header>

            {showFilters && <FilterBar filters={activeFilters} onChange={setActiveFilters} />}

            <div className="flex-1 overflow-y-auto p-4">
              {isLoading ? (
                <div className="flex items-center justify-center h-64">
                  <div className="w-8 h-8 border-2 border-slate-300 border-t-amber-600 rounded-full animate-spin" />
                </div>
              ) : entries.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
                  <Library className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-slate-900 mb-2">No entries found</h3>
                  <p className="text-slate-500 mb-4">
                    {searchQuery || selectedCategoryId ? "Try adjusting your filters" : "Start building your knowledge base by adding Q&A entries"}
                  </p>
                  <button
                    onClick={() => { setEditingEntry(null); setShowCreateModal(true); }}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700"
                  >
                    <Plus className="w-4 h-4" />
                    Add First Entry
                  </button>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {entries.map((entry) => (
                    <EntryCard
                      key={entry.id}
                      entry={entry}
                      isSelected={selectedEntry?.id === entry.id}
                      onClick={() => fetchEntryDetails(entry.id)}
                      onCopy={() => handleCopyEntry(entry)}
                      onEdit={() => { setEditingEntry(entry); setShowCreateModal(true); }}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {entries.map((entry) => (
                    <EntryListItem
                      key={entry.id}
                      entry={entry}
                      isSelected={selectedEntry?.id === entry.id}
                      onClick={() => fetchEntryDetails(entry.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </main>

          <EntryDetailPanel
            entry={selectedEntry}
            variations={selectedVariations}
            pricingLinks={selectedPricingLinks}
            isOpen={showDetailPanel}
            onClose={() => { setShowDetailPanel(false); setSelectedEntry(null); }}
            onEdit={() => { setEditingEntry(selectedEntry); setShowCreateModal(true); }}
            onDelete={() => selectedEntry && handleDeleteEntry(selectedEntry.id)}
            onCopy={() => selectedEntry && handleCopyEntry(selectedEntry)}
          />

          <CreateEditModal
            entry={editingEntry}
            categories={categories}
            isOpen={showCreateModal}
            onClose={() => { setShowCreateModal(false); setEditingEntry(null); }}
            onSave={handleCreateEntry}
          />
          <AIMatcherPanel
            isOpen={showAIMatcher}
            onClose={() => setShowAIMatcher(false)}
            onMatch={handleAIMatch}
            onCreateEntry={(question) => { setEditingEntry({ question } as KnowledgeEntry); setShowCreateModal(true); setShowAIMatcher(false); }}
          />
          <BulkImportModal
            isOpen={showBulkImport}
            onClose={() => setShowBulkImport(false)}
            onImport={handleBulkImport}
          />
        </div>
      )}
    </div>
  );
}
