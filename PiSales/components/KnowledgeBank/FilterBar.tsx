"use client";

import { X, Check, AlertTriangle } from "lucide-react";

interface FilterState {
  approved?: boolean;
  stale?: boolean;
  hasVariations?: boolean;
  hasPricing?: boolean;
  tags?: string[];
}

interface FilterBarProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  availableTags?: string[];
}

export default function FilterBar({ filters, onChange }: FilterBarProps) {
  const toggleFilter = (key: keyof FilterState, value?: any) => {
    const newFilters = { ...filters };
    if (value !== undefined) {
      newFilters[key] = value;
    } else {
      delete newFilters[key];
    }
    onChange(newFilters);
  };

  const clearAll = () => onChange({});

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="bg-slate-50 border-b border-slate-200 px-4 py-3">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm text-slate-500">Filters:</span>

        {/* Approved Only */}
        <button
          onClick={() => toggleFilter('approved', filters.approved ? undefined : true)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            filters.approved
              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          Approved
        </button>

        {/* Stale (needs review) */}
        <button
          onClick={() => toggleFilter('stale', filters.stale ? undefined : true)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            filters.stale
              ? 'bg-amber-100 text-amber-700 border border-amber-200'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          Needs Review
        </button>

        {/* Has Variations */}
        <button
          onClick={() => toggleFilter('hasVariations', filters.hasVariations ? undefined : true)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            filters.hasVariations
              ? 'bg-purple-100 text-purple-700 border border-purple-200'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Has Variations
        </button>

        {/* Has Pricing */}
        <button
          onClick={() => toggleFilter('hasPricing', filters.hasPricing ? undefined : true)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            filters.hasPricing
              ? 'bg-blue-100 text-blue-700 border border-blue-200'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Has Pricing
        </button>

        {/* Clear All */}
        {hasActiveFilters && (
          <button
            onClick={clearAll}
            className="flex items-center gap-1 px-2 py-1.5 text-sm text-slate-500 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}
