"use client";

import { useState } from "react";
import { 
  X, TrendingUp, Users, AlertTriangle, Award, 
  DollarSign, Clock, Lightbulb, ChevronRight,
  Edit2, Trash2, CheckCircle, XCircle
} from "lucide-react";
import { SolutionPattern } from "./SolutionPatternCard";

interface Props {
  pattern: SolutionPattern | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const complexityColors: Record<string, string> = {
  low: 'bg-green-100 text-green-700 border-green-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  high: 'bg-red-100 text-red-700 border-red-200',
};

type TabId = 'solution' | 'commercial' | 'delivery' | 'opportunity' | 'experts';

export default function SolutionPatternDetail({ pattern, isOpen, onClose, onEdit, onDelete }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('solution');

  if (!isOpen || !pattern) return null;

  const formatCurrency = (val: number | undefined | null, currency?: string) => {
    if (!val) return '—';
    const c = currency || pattern.currency || '€';
    if (val >= 1000000) return `${c}${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${c}${(val / 1000).toFixed(0)}K`;
    return `${c}${val}`;
  };

  const teamSize = pattern.team_composition?.reduce((sum, t) => sum + (t.count || 0), 0) || 0;
  const totalCost = Object.values(pattern.cost_breakdown || {}).reduce((sum, v) => sum + (v || 0), 0);

  const tabs: { id: TabId; label: string; icon: any }[] = [
    { id: 'solution', label: 'Solution', icon: Lightbulb },
    { id: 'commercial', label: 'Commercial', icon: DollarSign },
    { id: 'delivery', label: 'Delivery', icon: Users },
    { id: 'opportunity', label: 'Opportunity', icon: TrendingUp },
    { id: 'experts', label: 'Experts', icon: Award },
  ];

  return (
    <div className={`fixed inset-y-0 right-0 w-[520px] bg-white shadow-2xl border-l border-slate-200 z-50 transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-amber-50 to-orange-50">
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1 min-w-0 pr-4">
              <h2 className="text-lg font-bold text-slate-900">{pattern.name}</h2>
              <div className="flex items-center gap-2 mt-1">
                {pattern.industry && <span className="text-xs text-slate-500">{pattern.industry}</span>}
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${complexityColors[pattern.complexity_level] || ''}`}>
                  {pattern.complexity_level} complexity
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={onEdit} className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
              <button onClick={onDelete} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
              <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
          </div>

          {/* Quick stats */}
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-white/80 rounded-lg p-2 text-center">
              <p className="text-sm font-bold text-green-700">{pattern.win_rate ? `${pattern.win_rate}%` : '—'}</p>
              <p className="text-[10px] text-slate-500">Win Rate</p>
            </div>
            <div className="bg-white/80 rounded-lg p-2 text-center">
              <p className="text-sm font-bold text-blue-700">{teamSize || '—'}</p>
              <p className="text-[10px] text-slate-500">Team Size</p>
            </div>
            <div className="bg-white/80 rounded-lg p-2 text-center">
              <p className="text-sm font-bold text-purple-700">{pattern.total_duration || '—'}</p>
              <p className="text-[10px] text-slate-500">Duration</p>
            </div>
            <div className="bg-white/80 rounded-lg p-2 text-center">
              <p className="text-sm font-bold text-amber-700">{pattern.margin_target ? `${pattern.margin_target}%` : '—'}</p>
              <p className="text-[10px] text-slate-500">Margin</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-2">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-amber-500 text-amber-700'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* Solution Intelligence */}
          {activeTab === 'solution' && (
            <div className="space-y-5">
              {pattern.description && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Business Context</h4>
                  <p className="text-sm text-slate-700 leading-relaxed">{pattern.description}</p>
                </div>
              )}

              {pattern.typical_triggers?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Typical Triggers</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {pattern.typical_triggers.map((t, i) => (
                      <span key={i} className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded-lg">{t}</span>
                    ))}
                  </div>
                </div>
              )}

              {pattern.technology_stack?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Technology Stack</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {pattern.technology_stack.map((t, i) => (
                      <span key={i} className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded-lg font-mono">{t}</span>
                    ))}
                  </div>
                </div>
              )}

              {pattern.cloud_providers?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Cloud Providers</h4>
                  <div className="flex gap-2">
                    {pattern.cloud_providers.map((p, i) => (
                      <span key={i} className="text-xs font-medium bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg">{p.toUpperCase()}</span>
                    ))}
                  </div>
                </div>
              )}

              {pattern.risks?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Risks</h4>
                  <div className="space-y-2">
                    {pattern.risks.map((r, i) => (
                      <div key={i} className="bg-red-50 rounded-lg p-3 border border-red-100">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                          <span className="text-xs font-semibold text-red-800">{r.name}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                            r.severity === 'high' ? 'bg-red-200 text-red-800' :
                            r.severity === 'medium' ? 'bg-amber-200 text-amber-800' :
                            'bg-green-200 text-green-800'
                          }`}>{r.severity}</span>
                        </div>
                        {r.mitigation && <p className="text-xs text-red-700 pl-5">{r.mitigation}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                {pattern.when_to_use?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-green-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" /> When to Use
                    </h4>
                    <ul className="space-y-1">
                      {pattern.when_to_use.map((w, i) => (
                        <li key={i} className="text-xs text-slate-700 flex items-start gap-1.5">
                          <ChevronRight className="w-3 h-3 text-green-500 mt-0.5 flex-shrink-0" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {pattern.when_to_avoid?.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-red-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> When to Avoid
                    </h4>
                    <ul className="space-y-1">
                      {pattern.when_to_avoid.map((w, i) => (
                        <li key={i} className="text-xs text-slate-700 flex items-start gap-1.5">
                          <ChevronRight className="w-3 h-3 text-red-500 mt-0.5 flex-shrink-0" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Commercial Intelligence */}
          {activeTab === 'commercial' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Deal Size Benchmarks</h4>
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-4 border border-green-100">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-[10px] text-slate-500 mb-1">Typical Deal Range</p>
                      <p className="text-lg font-bold text-green-800">
                        {formatCurrency(pattern.deal_size_low)} – {formatCurrency(pattern.deal_size_high)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 mb-1">Margin Target</p>
                      <p className="text-lg font-bold text-amber-700">{pattern.margin_target ? `${pattern.margin_target}%` : '—'}</p>
                    </div>
                  </div>
                </div>
              </div>

              {Object.keys(pattern.cost_breakdown || {}).length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Cost Structure</h4>
                  <div className="space-y-2">
                    {Object.entries(pattern.cost_breakdown).map(([key, val]) => (
                      <div key={key} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                        <span className="text-xs text-slate-700 capitalize">{key.replace(/_/g, ' ')}</span>
                        <span className="text-xs font-semibold text-slate-900">{formatCurrency(val)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between bg-slate-900 text-white rounded-lg px-3 py-2">
                      <span className="text-xs font-medium">Total Delivery Cost</span>
                      <span className="text-sm font-bold">{formatCurrency(totalCost)}</span>
                    </div>
                  </div>
                </div>
              )}

              {(pattern.competitor_price_low || pattern.competitor_price_high) && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Competitive Intelligence</h4>
                  <div className="bg-orange-50 rounded-xl p-4 border border-orange-100">
                    <p className="text-[10px] text-slate-500 mb-1">Competitor Price Range</p>
                    <p className="text-base font-bold text-orange-800">
                      {formatCurrency(pattern.competitor_price_low)} – {formatCurrency(pattern.competitor_price_high)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Delivery Intelligence */}
          {activeTab === 'delivery' && (
            <div className="space-y-5">
              {pattern.team_composition?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Team Composition</h4>
                  <div className="space-y-2">
                    {pattern.team_composition.map((m, i) => (
                      <div key={i} className="flex items-center justify-between bg-blue-50 rounded-lg px-3 py-2.5 border border-blue-100">
                        <div>
                          <span className="text-xs font-semibold text-blue-900">{m.role}</span>
                          {m.skills && <p className="text-[10px] text-blue-600 mt-0.5">{m.skills}</p>}
                        </div>
                        <span className="text-sm font-bold text-blue-700 bg-blue-100 w-7 h-7 rounded-full flex items-center justify-center">{m.count}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between bg-blue-900 text-white rounded-lg px-3 py-2">
                      <span className="text-xs font-medium">Total Team Size</span>
                      <span className="text-sm font-bold">{teamSize}</span>
                    </div>
                  </div>
                </div>
              )}

              {Object.keys(pattern.effort_estimation || {}).length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Effort Estimation</h4>
                  <div className="space-y-2">
                    {Object.entries(pattern.effort_estimation).map(([phase, duration]) => (
                      <div key={phase} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                        <span className="text-xs text-slate-700 capitalize">{phase.replace(/_/g, ' ')}</span>
                        <span className="text-xs font-semibold text-slate-900 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {duration}
                        </span>
                      </div>
                    ))}
                    {pattern.total_duration && (
                      <div className="flex items-center justify-between bg-purple-900 text-white rounded-lg px-3 py-2">
                        <span className="text-xs font-medium">Total Duration</span>
                        <span className="text-sm font-bold">{pattern.total_duration}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {pattern.required_skills?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Required Skills</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {pattern.required_skills.map((s, i) => (
                      <span key={i} className="text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded-lg">{s}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Opportunity Intelligence */}
          {activeTab === 'opportunity' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-green-50 rounded-xl p-4 border border-green-100 text-center">
                  <p className="text-2xl font-bold text-green-700">{pattern.won_deals || 0}</p>
                  <p className="text-[10px] text-green-600">Won</p>
                </div>
                <div className="bg-red-50 rounded-xl p-4 border border-red-100 text-center">
                  <p className="text-2xl font-bold text-red-700">{pattern.lost_deals || 0}</p>
                  <p className="text-[10px] text-red-600">Lost</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-center">
                  <p className="text-lg font-bold text-slate-800">{pattern.total_deals || 0}</p>
                  <p className="text-[10px] text-slate-500">Total Deals</p>
                </div>
                <div className="bg-amber-50 rounded-xl p-3 border border-amber-100 text-center">
                  <p className="text-lg font-bold text-amber-700">{pattern.win_rate ? `${pattern.win_rate}%` : '—'}</p>
                  <p className="text-[10px] text-amber-600">Win Rate</p>
                </div>
                <div className="bg-blue-50 rounded-xl p-3 border border-blue-100 text-center">
                  <p className="text-lg font-bold text-blue-700">{formatCurrency(pattern.avg_deal_value)}</p>
                  <p className="text-[10px] text-blue-600">Avg Deal</p>
                </div>
              </div>
              <div className="bg-slate-100 rounded-xl p-4 text-center">
                <p className="text-xs text-slate-500">Deal intelligence grows automatically as you link opportunities to this solution pattern.</p>
              </div>
            </div>
          )}

          {/* Expert Intelligence */}
          {activeTab === 'experts' && (
            <div className="space-y-3">
              {pattern.experts?.length > 0 ? (
                pattern.experts.map((e, i) => (
                  <div key={i} className="flex items-center gap-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-full flex items-center justify-center text-white font-bold text-sm">
                      {e.name?.charAt(0) || '?'}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">{e.name}</p>
                      <p className="text-xs text-slate-500">{e.role}</p>
                    </div>
                    {e.email && (
                      <a href={`mailto:${e.email}`} className="text-xs text-blue-600 hover:underline">{e.email}</a>
                    )}
                  </div>
                ))
              ) : (
                <div className="bg-slate-50 rounded-xl p-8 text-center border border-slate-100">
                  <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm text-slate-500">No experts linked yet</p>
                  <p className="text-xs text-slate-400 mt-1">Edit this pattern to add subject-matter experts</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
