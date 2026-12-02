"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Layers,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Shield,
  Zap,
  Network,
  Check,
  Info,
  X,
} from 'lucide-react';

interface Pattern {
  id: string;
  name: string;
  category: string;
  description: string;
  whenToUse: string[];
  tradeoffs: Array<{ advantage: string; disadvantage: string }>;
  cloudImplementations: Array<{
    provider: string;
    services: string[];
    description: string;
  }>;
}

interface PatternSelectorProps {
  onApplyPattern: (patternId: string) => void;
  selectedProvider?: 'gcp' | 'aws' | 'azure';
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  ddd: <Layers className="w-4 h-4" />,
  microservices: <Network className="w-4 h-4" />,
  security: <Shield className="w-4 h-4" />,
  eai: <Zap className="w-4 h-4" />,
};

const CATEGORY_COLORS: Record<string, string> = {
  ddd: 'bg-purple-100 text-purple-700 border-purple-200',
  microservices: 'bg-blue-100 text-blue-700 border-blue-200',
  security: 'bg-green-100 text-green-700 border-green-200',
  eai: 'bg-amber-100 text-amber-700 border-amber-200',
};

const CATEGORY_NAMES: Record<string, string> = {
  ddd: 'Domain-Driven Design',
  microservices: 'Microservices',
  security: 'Security',
  eai: 'Enterprise Integration',
};

export default function PatternSelector({
  onApplyPattern,
  selectedProvider = 'gcp',
  isOpen,
  onClose,
}: PatternSelectorProps) {
  const [patterns, setPatterns] = useState<Pattern[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [expandedPattern, setExpandedPattern] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchPatterns();
    }
  }, [isOpen]);

  const fetchPatterns = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/patterns/all');
      const data = await response.json();
      if (data.success) {
        setPatterns(data.data);
      }
    } catch (error) {
      console.error('Failed to fetch patterns:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredPatterns = patterns.filter(pattern => {
    const matchesCategory = selectedCategory === 'all' || pattern.category === selectedCategory;
    const matchesSearch = searchQuery === '' || 
      pattern.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pattern.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const groupedPatterns = filteredPatterns.reduce((acc, pattern) => {
    if (!acc[pattern.category]) {
      acc[pattern.category] = [];
    }
    acc[pattern.category]!.push(pattern);
    return acc;
  }, {} as Record<string, Pattern[]>);

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: 300 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 300 }}
      className="fixed right-0 top-0 h-full w-96 bg-white shadow-2xl z-50 flex flex-col"
    >
      {/* Header */}
      <div className="p-4 border-b bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" />
            <h2 className="font-semibold text-lg">Pattern Library</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-white/20 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Search */}
        <input
          type="text"
          placeholder="Search patterns..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-white/20 placeholder-white/70 text-white text-sm focus:outline-none focus:ring-2 focus:ring-white/50"
        />
      </div>

      {/* Category Filter */}
      <div className="p-3 border-b bg-slate-50">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-800 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 border'
            }`}
          >
            All
          </button>
          {Object.entries(CATEGORY_NAMES).map(([key, name]) => (
            <button
              key={key}
              onClick={() => setSelectedCategory(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                selectedCategory === key
                  ? CATEGORY_COLORS[key]
                  : 'bg-white text-slate-600 hover:bg-slate-100 border'
              }`}
            >
              {CATEGORY_ICONS[key]}
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Pattern List */}
      <div className="flex-1 overflow-y-auto p-3">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
          </div>
        ) : (
          <div className="space-y-4">
            {Object.entries(groupedPatterns).map(([category, categoryPatterns]) => (
              <div key={category}>
                <div className={`flex items-center gap-2 px-2 py-1.5 rounded-lg ${CATEGORY_COLORS[category]} mb-2`}>
                  {CATEGORY_ICONS[category]}
                  <span className="text-sm font-medium">{CATEGORY_NAMES[category]}</span>
                  <span className="text-xs opacity-70">({categoryPatterns.length})</span>
                </div>
                
                <div className="space-y-2">
                  {categoryPatterns.map((pattern) => (
                    <div
                      key={pattern.id}
                      className="bg-white border rounded-lg overflow-hidden hover:shadow-md transition-shadow"
                    >
                      <button
                        onClick={() => setExpandedPattern(expandedPattern === pattern.id ? null : pattern.id)}
                        className="w-full p-3 text-left flex items-center justify-between"
                      >
                        <div>
                          <h3 className="font-medium text-slate-800">{pattern.name}</h3>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {pattern.description}
                          </p>
                        </div>
                        {expandedPattern === pattern.id ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        )}
                      </button>
                      
                      <AnimatePresence>
                        {expandedPattern === pattern.id && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="border-t bg-slate-50"
                          >
                            <div className="p-3 space-y-3">
                              <p className="text-sm text-slate-600">{pattern.description}</p>
                              
                              {/* When to Use */}
                              <div>
                                <h4 className="text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                                  <Info className="w-3 h-3" />
                                  When to Use
                                </h4>
                                <ul className="text-xs text-slate-600 space-y-0.5">
                                  {pattern.whenToUse.slice(0, 3).map((use, idx) => (
                                    <li key={idx} className="flex items-start gap-1">
                                      <Check className="w-3 h-3 text-green-500 mt-0.5 flex-shrink-0" />
                                      {use}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              
                              {/* Cloud Implementation */}
                              {pattern.cloudImplementations && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-700 mb-1">
                                    {selectedProvider.toUpperCase()} Services
                                  </h4>
                                  {pattern.cloudImplementations
                                    .filter(impl => impl.provider === selectedProvider)
                                    .map((impl, idx) => (
                                      <div key={idx} className="text-xs text-slate-600">
                                        <div className="flex flex-wrap gap-1">
                                          {impl.services.map((svc, sIdx) => (
                                            <span
                                              key={sIdx}
                                              className="px-1.5 py-0.5 bg-slate-200 rounded text-slate-700"
                                            >
                                              {svc}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                </div>
                              )}
                              
                              {/* Trade-offs */}
                              {pattern.tradeoffs && pattern.tradeoffs.length > 0 && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-700 mb-1">Trade-offs</h4>
                                  <div className="text-xs space-y-1">
                                    {pattern.tradeoffs.slice(0, 2).map((tradeoff, idx) => (
                                      <div key={idx} className="flex gap-2">
                                        <span className="text-green-600">✓ {tradeoff.advantage}</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              
                              {/* Apply Button */}
                              <button
                                onClick={() => {
                                  onApplyPattern(pattern.id);
                                  onClose();
                                }}
                                className="w-full mt-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                              >
                                <Sparkles className="w-4 h-4" />
                                Apply Pattern
                              </button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            
            {filteredPatterns.length === 0 && (
              <div className="text-center py-8 text-slate-500">
                <Layers className="w-12 h-12 mx-auto mb-2 opacity-30" />
                <p className="text-sm">No patterns found</p>
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
