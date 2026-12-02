"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy, XCircle, Clock, Beaker, Search,
  Building2, DollarSign, Cloud, AlertTriangle, Lightbulb, X,
  Tag, Users, FileText, Plus, Loader2, Save
} from 'lucide-react';

const API_BASE_URL = '';

const OUTCOME_OPTIONS = [
  { id: 'won', label: 'Won', icon: Trophy, color: '#10b981', bg: '#d1fae5' },
  { id: 'lost', label: 'Lost', icon: XCircle, color: '#ef4444', bg: '#fee2e2' },
  { id: 'postponed', label: 'Postponed', icon: Clock, color: '#f59e0b', bg: '#fef3c7' },
  { id: 'poc_requested', label: 'POC Requested', icon: Beaker, color: '#6366f1', bg: '#e0e7ff' },
];

const INDUSTRIES = [
  'Banking & Finance', 'Healthcare', 'Retail & E-commerce', 'Manufacturing',
  'Telecommunications', 'Government', 'Education', 'Media & Entertainment',
  'Energy & Utilities', 'Transportation & Logistics', 'Insurance', 'Technology',
  'Real Estate', 'Agriculture', 'Pharma & Life Sciences',
];

const CUSTOMER_SIZES = [
  { id: 'startup', label: 'Startup', desc: '< 50 employees' },
  { id: 'smb', label: 'SMB', desc: '50-250 employees' },
  { id: 'mid_market', label: 'Mid-Market', desc: '250-1000 employees' },
  { id: 'enterprise', label: 'Enterprise', desc: '1000+ employees' },
];

const CLOUD_SERVICES_OPTIONS = [
  // GCP
  'Compute Engine', 'GKE', 'Cloud Run', 'Cloud Functions', 'Cloud SQL', 'BigQuery',
  'Cloud Storage', 'Pub/Sub', 'Cloud CDN', 'Cloud Armor', 'Vertex AI', 'Dataflow',
  'Cloud Spanner', 'Memorystore', 'Cloud Load Balancing', 'Apigee', 'Cloud Build',
  // AWS
  'EC2', 'EKS', 'Lambda', 'RDS', 'DynamoDB', 'S3', 'CloudFront', 'SQS', 'SNS',
  'SageMaker', 'Fargate', 'ECS', 'ElastiCache', 'API Gateway', 'Route 53',
  // Azure
  'Azure VM', 'AKS', 'Azure Functions', 'Azure SQL', 'Cosmos DB', 'Blob Storage',
  'Azure CDN', 'Azure Service Bus', 'Azure ML', 'Azure App Service',
];

interface Deal {
  id: string;
  name: string;
  client_name: string;
  value: number;
  stage: string;
  outcome?: string;
  industry?: string;
  customer_size?: string;
  cloud_services?: string[];
  estimated_monthly_cost?: number;
  lessons_learned?: string;
  technical_requirements?: string;
  business_problem?: string;
  risks_constraints?: string;
  proposed_architecture?: string;
  competitors?: string[];
  win_reasons?: string[];
  loss_reasons?: string[];
  tags?: string[];
  closed_at?: string;
  created_at?: string;
}

interface PresalesOutcomesProps {
  userEmail: string;
  projectId: number;
  deals: Deal[];
  onRefresh: () => void;
}

export default function PresalesOutcomes({ userEmail, deals, onRefresh }: PresalesOutcomesProps) {
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [showOutcomeForm, setShowOutcomeForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterOutcome, setFilterOutcome] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Outcome form state
  const [outcomeForm, setOutcomeForm] = useState({
    outcome: '',
    industry: '',
    customer_size: '',
    cloud_services: [] as string[],
    estimated_monthly_cost: '',
    lessons_learned: '',
    technical_requirements: '',
    business_problem: '',
    risks_constraints: '',
    proposed_architecture: '',
    competitors: [] as string[],
    win_reasons: [] as string[],
    loss_reasons: [] as string[],
    tags: [] as string[],
  });

  const [newCompetitor, setNewCompetitor] = useState('');
  const [newReason, setNewReason] = useState('');
  const [newTag, setNewTag] = useState('');

  // Deals with outcomes (closed deals)
  const closedDeals = deals.filter(d => d.outcome);
  const openDeals = deals.filter(d => !d.outcome);

  const filteredDeals = closedDeals.filter(d => {
    if (filterOutcome !== 'all' && d.outcome !== filterOutcome) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        d.name.toLowerCase().includes(q) ||
        d.client_name?.toLowerCase().includes(q) ||
        d.industry?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleOpenOutcomeForm = (deal: Deal) => {
    setSelectedDeal(deal);
    setOutcomeForm({
      outcome: deal.outcome || '',
      industry: deal.industry || '',
      customer_size: deal.customer_size || '',
      cloud_services: deal.cloud_services || [],
      estimated_monthly_cost: deal.estimated_monthly_cost?.toString() || '',
      lessons_learned: deal.lessons_learned || '',
      technical_requirements: deal.technical_requirements || '',
      business_problem: deal.business_problem || '',
      risks_constraints: deal.risks_constraints || '',
      proposed_architecture: deal.proposed_architecture || '',
      competitors: deal.competitors || [],
      win_reasons: deal.win_reasons || [],
      loss_reasons: deal.loss_reasons || [],
      tags: deal.tags || [],
    });
    setShowOutcomeForm(true);
  };

  const handleSaveOutcome = async () => {
    if (!selectedDeal || !outcomeForm.outcome) return;
    setSaving(true);
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/presales/deals/${selectedDeal.id}/outcome?user_email=${encodeURIComponent(userEmail)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...outcomeForm,
            estimated_monthly_cost: outcomeForm.estimated_monthly_cost
              ? Number.parseFloat(outcomeForm.estimated_monthly_cost)
              : null,
          }),
        }
      );
      if (res.ok) {
        setShowOutcomeForm(false);
        setSelectedDeal(null);
        onRefresh();
      } else {
        const err = await res.text();
        alert(`Failed to save outcome: ${err}`);
      }
    } catch (err) {
      console.error('Failed to save outcome:', err);
    } finally {
      setSaving(false);
    }
  };

  const toggleCloudService = (service: string) => {
    setOutcomeForm(prev => ({
      ...prev,
      cloud_services: prev.cloud_services.includes(service)
        ? prev.cloud_services.filter(s => s !== service)
        : [...prev.cloud_services, service],
    }));
  };

  const addListItem = (field: 'competitors' | 'win_reasons' | 'loss_reasons' | 'tags', value: string) => {
    if (!value.trim()) return;
    setOutcomeForm(prev => ({
      ...prev,
      [field]: [...(prev[field] || []), value.trim()],
    }));
  };

  const removeListItem = (field: 'competitors' | 'win_reasons' | 'loss_reasons' | 'tags', idx: number) => {
    setOutcomeForm(prev => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== idx),
    }));
  };

  const outcomeColor = (outcome: string) =>
    OUTCOME_OPTIONS.find(o => o.id === outcome)?.color || '#64748b';
  const outcomeBg = (outcome: string) =>
    OUTCOME_OPTIONS.find(o => o.id === outcome)?.bg || '#f1f5f9';
  const outcomeLabel = (outcome: string) =>
    OUTCOME_OPTIONS.find(o => o.id === outcome)?.label || outcome;

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);

  return (
    <div className="space-y-6">
      {/* Header Stats */}
      <div className="grid grid-cols-4 gap-4">
        {OUTCOME_OPTIONS.map(opt => {
          const count = closedDeals.filter(d => d.outcome === opt.id).length;
          const value = closedDeals.filter(d => d.outcome === opt.id).reduce((sum, d) => sum + (d.value || 0), 0);
          return (
            <motion.div
              key={opt.id}
              whileHover={{ scale: 1.02 }}
              onClick={() => setFilterOutcome(filterOutcome === opt.id ? 'all' : opt.id)}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                filterOutcome === opt.id ? 'ring-2 shadow-md' : ''
              }`}
              style={{
                borderColor: filterOutcome === opt.id ? opt.color : '#e2e8f0',
                backgroundColor: filterOutcome === opt.id ? opt.bg : 'white',
                ['--tw-ring-color' as any]: opt.color,
              }}
            >
              <div className="flex items-center gap-2 mb-2">
                <opt.icon className="w-5 h-5" style={{ color: opt.color }} />
                <span className="text-sm font-semibold" style={{ color: opt.color }}>{opt.label}</span>
              </div>
              <p className="text-2xl font-bold text-slate-900">{count}</p>
              <p className="text-xs text-slate-500 mt-1">{formatCurrency(value)}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Open Deals to Record Outcome */}
      {openDeals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-amber-800 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            {openDeals.length} deal{openDeals.length > 1 ? 's' : ''} pending outcome
          </h3>
          <div className="flex flex-wrap gap-2">
            {openDeals.map(deal => (
              <button
                key={deal.id}
                onClick={() => handleOpenOutcomeForm(deal)}
                className="flex items-center gap-2 px-3 py-2 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors text-sm"
              >
                <Plus className="w-3 h-3 text-amber-600" />
                <span className="font-medium text-slate-900">{deal.name}</span>
                <span className="text-slate-500">({formatCurrency(deal.value)})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search outcomes by name, client, industry..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        {filterOutcome !== 'all' && (
          <button
            onClick={() => setFilterOutcome('all')}
            className="px-3 py-2 text-xs font-medium bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 flex items-center gap-1"
          >
            Clear filter <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Outcome Records List */}
      <div className="space-y-3">
        {filteredDeals.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
            <FileText className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="text-slate-500 text-sm">No outcome records yet</p>
            <p className="text-slate-400 text-xs mt-1">Close deals and record their outcomes to build your presales intelligence</p>
          </div>
        ) : (
          filteredDeals.map(deal => (
            <motion.div
              key={deal.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-xl border border-slate-200 p-5 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => handleOpenOutcomeForm(deal)}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <span
                      className="px-2.5 py-1 rounded-full text-xs font-semibold"
                      style={{ color: outcomeColor(deal.outcome!), backgroundColor: outcomeBg(deal.outcome!) }}
                    >
                      {outcomeLabel(deal.outcome!)}
                    </span>
                    <h3 className="text-base font-bold text-slate-900">{deal.name}</h3>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Building2 className="w-3 h-3" />{deal.client_name}</span>
                    {deal.industry && <span className="flex items-center gap-1"><Tag className="w-3 h-3" />{deal.industry}</span>}
                    {deal.customer_size && <span className="flex items-center gap-1"><Users className="w-3 h-3" />{deal.customer_size.replace('_', ' ')}</span>}
                    <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />{formatCurrency(deal.value)}</span>
                    {deal.estimated_monthly_cost && (
                      <span className="flex items-center gap-1"><Cloud className="w-3 h-3" />{formatCurrency(deal.estimated_monthly_cost)}/mo</span>
                    )}
                  </div>
                  {deal.cloud_services && deal.cloud_services.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {deal.cloud_services.slice(0, 6).map((svc, i) => (
                        <span key={i} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-medium">{svc}</span>
                      ))}
                      {deal.cloud_services.length > 6 && (
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded text-[10px]">+{deal.cloud_services.length - 6} more</span>
                      )}
                    </div>
                  )}
                  {deal.lessons_learned && (
                    <p className="text-xs text-slate-600 mt-2 flex items-start gap-1">
                      <Lightbulb className="w-3 h-3 text-amber-500 mt-0.5 flex-shrink-0" />
                      <span className="line-clamp-2">{deal.lessons_learned}</span>
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Outcome Form Modal */}
      <AnimatePresence>
        {showOutcomeForm && selectedDeal && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowOutcomeForm(false)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setShowOutcomeForm(false); }} />
            <motion.div
              className="relative bg-white rounded-2xl shadow-2xl w-[800px] max-h-[90vh] overflow-y-auto"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
            >
              <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 rounded-t-2xl z-10">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Record Presales Outcome</h2>
                    <p className="text-sm text-slate-500">{selectedDeal.name} — {selectedDeal.client_name}</p>
                  </div>
                  <button onClick={() => setShowOutcomeForm(false)} className="p-2 hover:bg-slate-100 rounded-lg">
                    <X className="w-5 h-5 text-slate-500" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-6">
                {/* Outcome Selection */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-2 block">Outcome *</label>
                  <div className="grid grid-cols-4 gap-3">
                    {OUTCOME_OPTIONS.map(opt => (
                      <button
                        key={opt.id}
                        onClick={() => setOutcomeForm({ ...outcomeForm, outcome: opt.id })}
                        className={`p-3 rounded-xl border-2 text-center transition-all ${
                          outcomeForm.outcome === opt.id
                            ? 'shadow-md'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                        style={{
                          borderColor: outcomeForm.outcome === opt.id ? opt.color : undefined,
                          backgroundColor: outcomeForm.outcome === opt.id ? opt.bg : undefined,
                        }}
                      >
                        <opt.icon className="w-6 h-6 mx-auto mb-1" style={{ color: opt.color }} />
                        <span className="text-sm font-medium" style={{ color: outcomeForm.outcome === opt.id ? opt.color : '#475569' }}>
                          {opt.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Industry & Customer Size */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold text-slate-700 mb-1 block">Industry</label>
                    <select
                      value={outcomeForm.industry}
                      onChange={e => setOutcomeForm({ ...outcomeForm, industry: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">Select industry...</option>
                      {INDUSTRIES.map(ind => <option key={ind} value={ind}>{ind}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-slate-700 mb-1 block">Customer Size</label>
                    <select
                      value={outcomeForm.customer_size}
                      onChange={e => setOutcomeForm({ ...outcomeForm, customer_size: e.target.value })}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">Select size...</option>
                      {CUSTOMER_SIZES.map(cs => (
                        <option key={cs.id} value={cs.id}>{cs.label} ({cs.desc})</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Business Problem */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block">Business Problem</label>
                  <textarea
                    value={outcomeForm.business_problem}
                    onChange={e => setOutcomeForm({ ...outcomeForm, business_problem: e.target.value })}
                    placeholder="What business problem was the customer trying to solve?"
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[80px] resize-y"
                  />
                </div>

                {/* Technical Requirements */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block">Technical Requirements</label>
                  <textarea
                    value={outcomeForm.technical_requirements}
                    onChange={e => setOutcomeForm({ ...outcomeForm, technical_requirements: e.target.value })}
                    placeholder="Key technical requirements and specifications..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[80px] resize-y"
                  />
                </div>

                {/* Cloud Services */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-2 block">Cloud Services Used</label>
                  <div className="flex flex-wrap gap-2 max-h-[120px] overflow-y-auto p-2 bg-slate-50 rounded-xl">
                    {CLOUD_SERVICES_OPTIONS.map(svc => (
                      <button
                        key={svc}
                        onClick={() => toggleCloudService(svc)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                          outcomeForm.cloud_services.includes(svc)
                            ? 'bg-blue-500 text-white shadow-sm'
                            : 'bg-white text-slate-600 border border-slate-200 hover:border-blue-300'
                        }`}
                      >
                        {svc}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cost */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-semibold text-slate-700 mb-1 block">Estimated Monthly Cost ($)</label>
                    <input
                      type="number"
                      value={outcomeForm.estimated_monthly_cost}
                      onChange={e => setOutcomeForm({ ...outcomeForm, estimated_monthly_cost: e.target.value })}
                      placeholder="e.g. 15000"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-slate-700 mb-1 block">Proposed Architecture</label>
                    <input
                      type="text"
                      value={outcomeForm.proposed_architecture}
                      onChange={e => setOutcomeForm({ ...outcomeForm, proposed_architecture: e.target.value })}
                      placeholder="e.g. Event-driven microservices"
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>

                {/* Competitors */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block">Competitors Involved</label>
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      type="text"
                      value={newCompetitor}
                      onChange={e => setNewCompetitor(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { addListItem('competitors', newCompetitor); setNewCompetitor(''); } }}
                      placeholder="Add competitor..."
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button onClick={() => { addListItem('competitors', newCompetitor); setNewCompetitor(''); }}
                      className="px-3 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 text-sm">Add</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {outcomeForm.competitors.map((c, i) => (
                      <span key={i} className="flex items-center gap-1 px-2 py-1 bg-red-50 text-red-700 rounded text-xs font-medium">
                        {c} <button onClick={() => removeListItem('competitors', i)}><X className="w-3 h-3" /></button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Win/Loss Reasons */}
                {(outcomeForm.outcome === 'won' || outcomeForm.outcome === 'lost') && (
                  <div>
                    <label className="text-sm font-semibold text-slate-700 mb-1 block">
                      {outcomeForm.outcome === 'won' ? 'Win Factors' : 'Loss Reasons'}
                    </label>
                    <div className="flex items-center gap-2 mb-2">
                      <input
                        type="text"
                        value={newReason}
                        onChange={e => setNewReason(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            addListItem(outcomeForm.outcome === 'won' ? 'win_reasons' : 'loss_reasons', newReason);
                            setNewReason('');
                          }
                        }}
                        placeholder={outcomeForm.outcome === 'won' ? 'What drove the win?' : 'What caused the loss?'}
                        className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                      />
                      <button onClick={() => {
                        addListItem(outcomeForm.outcome === 'won' ? 'win_reasons' : 'loss_reasons', newReason);
                        setNewReason('');
                      }} className="px-3 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 text-sm">Add</button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(outcomeForm.outcome === 'won' ? outcomeForm.win_reasons : outcomeForm.loss_reasons).map((r, i) => (
                        <span key={i} className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                          outcomeForm.outcome === 'won' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                        }`}>
                          {r}
                          <button onClick={() => removeListItem(outcomeForm.outcome === 'won' ? 'win_reasons' : 'loss_reasons', i)}>
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Risks & Constraints */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block">Risks & Constraints</label>
                  <textarea
                    value={outcomeForm.risks_constraints}
                    onChange={e => setOutcomeForm({ ...outcomeForm, risks_constraints: e.target.value })}
                    placeholder="Data governance concerns, migration complexity, budget constraints..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[60px] resize-y"
                  />
                </div>

                {/* Lessons Learned */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block flex items-center gap-1">
                    <Lightbulb className="w-4 h-4 text-amber-500" /> Lessons Learned
                  </label>
                  <textarea
                    value={outcomeForm.lessons_learned}
                    onChange={e => setOutcomeForm({ ...outcomeForm, lessons_learned: e.target.value })}
                    placeholder="Key takeaways from this engagement..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 min-h-[80px] resize-y"
                  />
                </div>

                {/* Tags */}
                <div>
                  <label className="text-sm font-semibold text-slate-700 mb-1 block">Tags</label>
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      type="text"
                      value={newTag}
                      onChange={e => setNewTag(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { addListItem('tags', newTag); setNewTag(''); } }}
                      placeholder="Add tag..."
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button onClick={() => { addListItem('tags', newTag); setNewTag(''); }}
                      className="px-3 py-2 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 text-sm">Add</button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {outcomeForm.tags.map((t, i) => (
                      <span key={i} className="flex items-center gap-1 px-2 py-1 bg-indigo-50 text-indigo-700 rounded text-xs font-medium">
                        {t} <button onClick={() => removeListItem('tags', i)}><X className="w-3 h-3" /></button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="sticky bottom-0 bg-white border-t border-slate-200 px-6 py-4 rounded-b-2xl flex items-center justify-end gap-3">
                <button
                  onClick={() => setShowOutcomeForm(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveOutcome}
                  disabled={!outcomeForm.outcome || saving}
                  className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl hover:from-orange-600 hover:to-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium shadow-sm"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {saving ? 'Saving...' : 'Save Outcome'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
