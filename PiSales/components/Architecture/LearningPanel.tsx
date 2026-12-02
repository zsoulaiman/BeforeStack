"use client";

import React, { useState, useMemo } from 'react';
import { 
  getServiceMetadata,
  SERVICE_CATEGORIES,
  COST_TIERS,
  BUILD_PHASES,
  getServicesByPhase,
  detectArchitecturePatterns,
  ARCHITECTURE_PATTERNS,
  type BuildPhase
} from '@/lib/serviceMetadata';
import { ChevronDown } from 'lucide-react';

interface LearningPanelProps {
  serviceKeys: string[];
  isBuilding?: boolean;
}

export default function LearningPanel({
  serviceKeys,
  isBuilding = false
}: LearningPanelProps) {
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  
  void isBuilding;
  
  const services = useMemo(() => {
    return serviceKeys.map(key => getServiceMetadata(key)).filter(Boolean);
  }, [serviceKeys]);
  
  const servicesByPhase = useMemo(() => {
    return getServicesByPhase(serviceKeys);
  }, [serviceKeys]);
  
  const patterns = useMemo(() => {
    return detectArchitecturePatterns(serviceKeys);
  }, [serviceKeys]);
  
  const stats = useMemo(() => {
    const categories = new Set(services.map(s => s?.category));
    const allCompliance = new Set(services.flatMap(s => s?.compliance || []));
    const costScores = { free: 0, low: 1, medium: 2, high: 3, variable: 2 };
    const avgCost = services.reduce((sum, s) => sum + (costScores[s?.costTier || 'low'] || 0), 0) / (services.length || 1);
    const estimatedCostTier = avgCost < 1 ? 'low' : avgCost < 2 ? 'medium' : 'high';
    
    return {
      totalServices: services.length,
      categories: categories.size,
      compliance: Array.from(allCompliance),
      estimatedCostTier,
    };
  }, [services]);
  
  if (serviceKeys.length === 0) {
    return <span className="text-sm text-slate-500">Insights will appear as you build</span>;
  }
  
  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };
  
  return (
    <div className="flex items-center gap-6">
      {/* Stats */}
      <div className="flex items-center gap-4 flex-shrink-0">
        <div className="text-center">
          <div className="text-xl font-bold text-blue-600">{stats.totalServices}</div>
          <div className="text-[10px] text-slate-500">Services</div>
        </div>
        <div className="text-center border-l border-slate-200 pl-4">
          <div className="text-xl font-bold text-slate-700">{stats.categories}</div>
          <div className="text-[10px] text-slate-500">Categories</div>
        </div>
        <div className="text-center border-l border-slate-200 pl-4">
          <div className="text-xl font-bold text-green-600">{stats.compliance.length}</div>
          <div className="text-[10px] text-slate-500">Compliant</div>
        </div>
        <div className="text-center border-l border-slate-200 pl-4">
          <div className={`text-xl font-bold ${stats.estimatedCostTier === 'low' ? 'text-green-600' : stats.estimatedCostTier === 'medium' ? 'text-amber-500' : 'text-red-500'}`}>
            {stats.estimatedCostTier === 'low' ? '$' : stats.estimatedCostTier === 'medium' ? '$$' : '$$$'}
          </div>
          <div className="text-[10px] text-slate-500">Est. Cost</div>
        </div>
      </div>

      {/* Dropdown Buttons */}
      <div className="flex items-center gap-2 flex-1">
        <DropdownButton
          title="Build Phases"
          isOpen={expandedSection === 'phases'}
          onToggle={() => toggleSection('phases')}
        >
          <div className="space-y-1">
            {Object.entries(BUILD_PHASES).map(([phaseKey, phase]) => {
              const phaseServices = servicesByPhase[phaseKey as BuildPhase];
              if (phaseServices.length === 0) return null;
              return (
                <div key={phaseKey} className="flex items-center gap-2 p-1.5 rounded bg-slate-50">
                  <span>{phase.icon}</span>
                  <span className="text-xs text-slate-700">{phase.name}</span>
                  <span className="text-[10px] text-blue-600 ml-auto">{phaseServices.length}</span>
                </div>
              );
            })}
          </div>
        </DropdownButton>

        <DropdownButton
          title="Patterns"
          isOpen={expandedSection === 'patterns'}
          onToggle={() => toggleSection('patterns')}
        >
          <div className="space-y-1">
            {patterns.map((patternKey) => {
              const pattern = ARCHITECTURE_PATTERNS[patternKey];
              return (
                <div key={patternKey} className="flex items-center gap-2 p-1.5 rounded bg-slate-50">
                  <span>{pattern.icon}</span>
                  <span className="text-xs text-slate-700">{pattern.name}</span>
                </div>
              );
            })}
          </div>
        </DropdownButton>

        <DropdownButton
          title={`Services (${services.length})`}
          isOpen={expandedSection === 'services'}
          onToggle={() => toggleSection('services')}
        >
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {services.map((service) => {
              if (!service) return null;
              const category = SERVICE_CATEGORIES[service.category];
              return (
                <div key={service.key} className="flex items-center gap-2 p-1.5 rounded bg-slate-50">
                  <span style={{ backgroundColor: category.bgColor }} className="w-5 h-5 rounded flex items-center justify-center text-xs">{category.icon}</span>
                  <span className="text-xs text-slate-700 truncate">{service.name}</span>
                </div>
              );
            })}
          </div>
        </DropdownButton>

        <DropdownButton
          title="Best Practices"
          isOpen={expandedSection === 'practices'}
          onToggle={() => toggleSection('practices')}
        >
          <div className="space-y-1">
            {services.slice(0, 4).map((service) => {
              if (!service || !service.bestPractices[0]) return null;
              return (
                <div key={service.key} className="p-1.5 rounded bg-green-50 text-xs text-slate-700">
                  <span className="font-medium">{service.name}:</span> {service.bestPractices[0].slice(0, 60)}...
                </div>
              );
            })}
          </div>
        </DropdownButton>

        <DropdownButton
          title="Costs"
          isOpen={expandedSection === 'costs'}
          onToggle={() => toggleSection('costs')}
        >
          <div className="space-y-1">
            {Object.entries(COST_TIERS).map(([tier, info]) => {
              const count = services.filter(s => s?.costTier === tier).length;
              if (count === 0) return null;
              return (
                <div key={tier} className="flex items-center justify-between p-1.5 rounded bg-slate-50">
                  <span className="text-xs text-slate-700">{info.label}</span>
                  <span className="text-xs font-bold" style={{ color: info.color }}>{count}</span>
                </div>
              );
            })}
          </div>
        </DropdownButton>
      </div>
    </div>
  );
}

function DropdownButton({ title, isOpen, onToggle, children }: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <button
        onClick={onToggle}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
          isOpen ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
        }`}
      >
        {title}
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2 w-64 bg-white rounded-lg shadow-xl border border-slate-200 p-2 z-50">
          {children}
        </div>
      )}
    </div>
  );
}
