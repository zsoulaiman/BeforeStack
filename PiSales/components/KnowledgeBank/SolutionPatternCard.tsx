"use client";

import { TrendingUp, Users, Layers, Award } from "lucide-react";

export interface SolutionPattern {
  id: number;
  name: string;
  description?: string;
  industry?: string;
  company_size?: string;
  maturity_level?: string;
  typical_triggers: string[];
  architecture_diagram_id?: number;
  technology_stack: string[];
  integration_model?: string;
  cloud_providers: string[];
  complexity_level: string;
  risks: { name: string; severity: string; mitigation: string }[];
  when_to_use: string[];
  when_to_avoid: string[];
  deal_size_low?: number;
  deal_size_high?: number;
  currency: string;
  margin_target?: number;
  cost_breakdown: Record<string, number>;
  competitor_price_low?: number;
  competitor_price_high?: number;
  team_composition: { role: string; count: number; skills?: string }[];
  effort_estimation: Record<string, string>;
  total_duration?: string;
  required_skills: string[];
  win_rate?: number;
  total_deals: number;
  won_deals: number;
  lost_deals: number;
  avg_deal_value?: number;
  experts: { name: string; role: string; email?: string }[];
  tags: string[];
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface Props {
  pattern: SolutionPattern;
  onClick: () => void;
  isSelected?: boolean;
}

const complexityColors: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-red-100 text-red-700',
};

const providerColors: Record<string, string> = {
  gcp: 'bg-blue-100 text-blue-700',
  aws: 'bg-orange-100 text-orange-700',
  azure: 'bg-sky-100 text-sky-700',
};

export default function SolutionPatternCard({ pattern, onClick, isSelected }: Props) {
  const teamSize = pattern.team_composition?.reduce((sum, t) => sum + (t.count || 0), 0) || 0;

  const formatCurrency = (val: number) => {
    if (val >= 1000000) return `${pattern.currency || '€'}${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${pattern.currency || '€'}${(val / 1000).toFixed(0)}K`;
    return `${pattern.currency || '€'}${val}`;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
      className={`rounded-xl border p-4 cursor-pointer transition-all hover:shadow-md ${
        isSelected
          ? 'border-amber-400 bg-amber-50/50 shadow-md'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-slate-900 truncate">{pattern.name}</h3>
          {pattern.industry && (
            <p className="text-xs text-slate-500 mt-0.5">{pattern.industry}</p>
          )}
        </div>
        <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${complexityColors[pattern.complexity_level] || 'bg-slate-100 text-slate-600'}`}>
          {pattern.complexity_level}
        </span>
      </div>

      {/* Description */}
      {pattern.description && (
        <p className="text-xs text-slate-600 line-clamp-2 mb-3">{pattern.description}</p>
      )}

      {/* Cloud Providers */}
      {pattern.cloud_providers?.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {pattern.cloud_providers.map(p => (
            <span key={p} className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${providerColors[p.toLowerCase()] || 'bg-slate-100 text-slate-600'}`}>
              {p.toUpperCase()}
            </span>
          ))}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        {(pattern.deal_size_low || pattern.deal_size_high) && (
          <div className="flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
            <span className="text-xs text-slate-700">
              {pattern.deal_size_low && pattern.deal_size_high
                ? `${formatCurrency(pattern.deal_size_low)} – ${formatCurrency(pattern.deal_size_high)}`
                : formatCurrency(pattern.deal_size_low || pattern.deal_size_high || 0)}
            </span>
          </div>
        )}
        {pattern.win_rate !== undefined && pattern.win_rate !== null && (
          <div className="flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
            <span className="text-xs text-slate-700">{pattern.win_rate}% win rate</span>
          </div>
        )}
        {teamSize > 0 && (
          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span className="text-xs text-slate-700">{teamSize} people</span>
          </div>
        )}
        {pattern.total_duration && (
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
            <span className="text-xs text-slate-700">{pattern.total_duration}</span>
          </div>
        )}
      </div>

      {/* Tags */}
      {pattern.tags?.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {pattern.tags.slice(0, 4).map(tag => (
            <span key={tag} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
              {tag}
            </span>
          ))}
          {pattern.tags.length > 4 && (
            <span className="text-[10px] text-slate-400">+{pattern.tags.length - 4}</span>
          )}
        </div>
      )}

      {/* Margin + Status footer */}
      <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
        {pattern.margin_target ? (
          <span className="text-[10px] font-semibold text-green-700">
            {pattern.margin_target}% margin target
          </span>
        ) : (
          <span />
        )}
        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
          pattern.status === 'active' ? 'bg-green-100 text-green-700' :
          pattern.status === 'archived' ? 'bg-slate-100 text-slate-500' :
          'bg-amber-100 text-amber-700'
        }`}>
          {pattern.status}
        </span>
      </div>
    </div>
  );
}
