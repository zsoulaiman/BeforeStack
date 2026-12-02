"use client";

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lightbulb, Plus, ArrowRight, Sparkles } from 'lucide-react';

interface Suggestion {
  id: string;
  title: string;
  description: string;
  reason: string;
  services: string[];
  priority: 'high' | 'medium' | 'low';
  category: 'security' | 'performance' | 'reliability' | 'cost' | 'feature';
}

// Suggestion rules based on existing services
const SUGGESTION_RULES: {
  condition: (services: string[]) => boolean;
  suggestion: Omit<Suggestion, 'id'>;
}[] = [
  // Security suggestions
  {
    condition: (services) => 
      services.some(s => s.includes('sql') || s.includes('firestore')) && 
      !services.some(s => s.includes('secret')),
    suggestion: {
      title: 'Add Secret Manager',
      description: 'Store database credentials securely',
      reason: 'You have a database but no secret management',
      services: ['secret_manager'],
      priority: 'high',
      category: 'security',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('load_balancing')) && 
      !services.some(s => s.includes('armor')),
    suggestion: {
      title: 'Add Cloud Armor',
      description: 'Protect against DDoS and web attacks',
      reason: 'Your load balancer is exposed without WAF protection',
      services: ['cloud_armor'],
      priority: 'high',
      category: 'security',
    },
  },
  
  // Performance suggestions
  {
    condition: (services) => 
      services.some(s => s.includes('sql')) && 
      !services.some(s => s.includes('memorystore')),
    suggestion: {
      title: 'Add Redis Cache',
      description: 'Reduce database load with caching',
      reason: 'Caching can reduce database queries by 80%+',
      services: ['memorystore'],
      priority: 'medium',
      category: 'performance',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('storage')) && 
      !services.some(s => s.includes('cdn')),
    suggestion: {
      title: 'Add Cloud CDN',
      description: 'Serve static content faster globally',
      reason: 'CDN reduces latency and egress costs',
      services: ['cloud_cdn'],
      priority: 'medium',
      category: 'performance',
    },
  },
  
  // Reliability suggestions
  {
    condition: (services) => 
      services.length > 2 && 
      !services.some(s => s.includes('monitoring')),
    suggestion: {
      title: 'Add Cloud Monitoring',
      description: 'Get visibility into your infrastructure',
      reason: 'Essential for production workloads',
      services: ['cloud_monitoring'],
      priority: 'high',
      category: 'reliability',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('run') || s.includes('gke')) && 
      !services.some(s => s.includes('logging')),
    suggestion: {
      title: 'Add Cloud Logging',
      description: 'Centralize logs from all services',
      reason: 'Critical for debugging and compliance',
      services: ['cloud_logging'],
      priority: 'high',
      category: 'reliability',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('run') || s.includes('functions')) && 
      !services.some(s => s.includes('trace')),
    suggestion: {
      title: 'Add Cloud Trace',
      description: 'Track request latency across services',
      reason: 'Helps identify performance bottlenecks',
      services: ['cloud_trace'],
      priority: 'low',
      category: 'reliability',
    },
  },
  
  // Feature suggestions
  {
    condition: (services) => 
      services.some(s => s.includes('storage') || s.includes('bigquery')) && 
      !services.some(s => s.includes('dataflow')),
    suggestion: {
      title: 'Add Dataflow',
      description: 'Process data in batch or real-time',
      reason: 'Great for ETL pipelines with your data services',
      services: ['dataflow'],
      priority: 'low',
      category: 'feature',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('run') || s.includes('functions')) && 
      !services.some(s => s.includes('pubsub')),
    suggestion: {
      title: 'Add Pub/Sub',
      description: 'Enable async communication between services',
      reason: 'Decouples services for better scalability',
      services: ['pubsub'],
      priority: 'medium',
      category: 'feature',
    },
  },
  {
    condition: (services) => 
      services.some(s => s.includes('bigquery')) && 
      !services.some(s => s.includes('looker') || s.includes('data_studio')),
    suggestion: {
      title: 'Add Looker Studio',
      description: 'Visualize your BigQuery data',
      reason: 'Create dashboards from your analytics data',
      services: ['looker'],
      priority: 'low',
      category: 'feature',
    },
  },
  
  // Cost optimization
  {
    condition: (services) => 
      services.some(s => s.includes('gke')) && 
      services.length < 5,
    suggestion: {
      title: 'Consider Cloud Run',
      description: 'Simpler and more cost-effective for small workloads',
      reason: 'GKE has overhead costs; Cloud Run scales to zero',
      services: ['cloud_run'],
      priority: 'low',
      category: 'cost',
    },
  },
];

const PRIORITY_COLORS = {
  high: 'bg-red-100 text-red-700 border-red-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-blue-100 text-blue-700 border-blue-200',
};

const CATEGORY_COLORS = {
  security: 'text-red-600',
  performance: 'text-blue-600',
  reliability: 'text-amber-600',
  cost: 'text-green-600',
  feature: 'text-purple-600',
};

interface SmartSuggestionsProps {
  services: string[];
  isOpen: boolean;
  onClose: () => void;
  onAddService?: ((serviceKey: string) => void) | undefined;
}

export default function SmartSuggestions({ services, isOpen, onClose, onAddService }: SmartSuggestionsProps) {
  
  const suggestions = useMemo(() => {
    return SUGGESTION_RULES
      .filter(rule => rule.condition(services))
      .map((rule, index) => ({
        ...rule.suggestion,
        id: `suggestion-${index}`,
      }));
  }, [services]);

  const groupedSuggestions = useMemo(() => {
    const groups = {
      high: [] as Suggestion[],
      medium: [] as Suggestion[],
      low: [] as Suggestion[],
    };
    suggestions.forEach(s => {
      if (s.priority === 'high') groups.high.push(s);
      else if (s.priority === 'medium') groups.medium.push(s);
      else groups.low.push(s);
    });
    return groups;
  }, [suggestions]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="bg-white rounded-2xl shadow-2xl w-[600px] max-h-[80vh] overflow-hidden"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-amber-500 to-amber-400">
              <div className="flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-white" />
                <div>
                  <h2 className="text-lg font-bold text-white">Smart Suggestions</h2>
                  <p className="text-sm text-amber-100">AI-powered recommendations for your architecture</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-80px)]">
              {suggestions.length === 0 ? (
                <div className="text-center py-12">
                  <Lightbulb className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-slate-700">No Suggestions</h3>
                  <p className="text-sm text-slate-500 mt-2">
                    Your architecture looks good! Add more services to get recommendations.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* High Priority */}
                  {groupedSuggestions.high.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-red-600 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 bg-red-500 rounded-full" />
                        High Priority ({groupedSuggestions.high.length})
                      </h3>
                      <div className="space-y-3">
                        {groupedSuggestions.high.map(suggestion => (
                          <SuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onAdd={onAddService}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Medium Priority */}
                  {groupedSuggestions.medium.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-amber-600 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 bg-amber-500 rounded-full" />
                        Recommended ({groupedSuggestions.medium.length})
                      </h3>
                      <div className="space-y-3">
                        {groupedSuggestions.medium.map(suggestion => (
                          <SuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onAdd={onAddService}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Low Priority */}
                  {groupedSuggestions.low.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-blue-600 mb-3 flex items-center gap-2">
                        <span className="w-2 h-2 bg-blue-500 rounded-full" />
                        Nice to Have ({groupedSuggestions.low.length})
                      </h3>
                      <div className="space-y-3">
                        {groupedSuggestions.low.map(suggestion => (
                          <SuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onAdd={onAddService}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SuggestionCard({ 
  suggestion, 
  onAdd 
}: { 
  suggestion: Suggestion; 
  onAdd?: ((service: string) => void) | undefined;
}) {
  return (
    <motion.div
      className="p-4 bg-slate-50 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors"
      whileHover={{ scale: 1.01 }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <Lightbulb className={`w-4 h-4 ${CATEGORY_COLORS[suggestion.category]}`} />
            <h4 className="font-semibold text-slate-800">{suggestion.title}</h4>
            <span className={`px-2 py-0.5 rounded text-xs font-medium border ${PRIORITY_COLORS[suggestion.priority]}`}>
              {suggestion.priority}
            </span>
          </div>
          <p className="text-sm text-slate-600">{suggestion.description}</p>
          <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
            <ArrowRight className="w-3 h-3" />
            {suggestion.reason}
          </p>
        </div>
        
        {onAdd && (
          <div className="flex flex-col gap-1">
            {suggestion.services.map(service => (
              <button
                key={service}
                onClick={() => onAdd(service)}
                className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
