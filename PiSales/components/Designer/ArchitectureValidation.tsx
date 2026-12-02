"use client";

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  AlertTriangle, 
  CheckCircle, 
  Shield, 
  Activity, 
  Database,
  Eye,
  Zap
} from 'lucide-react';

interface ValidationRule {
  id: string;
  name: string;
  description: string;
  category: 'security' | 'reliability' | 'performance' | 'cost';
  severity: 'error' | 'warning' | 'info';
  check: (services: string[], connections: { from: string; to: string }[]) => boolean;
  recommendation: string;
  suggestedServices?: string[];
}

const VALIDATION_RULES: ValidationRule[] = [
  // Security Rules
  {
    id: 'no-iam',
    name: 'Missing IAM Configuration',
    description: 'No Identity and Access Management service detected',
    category: 'security',
    severity: 'warning',
    check: (services) => !services.some(s => s.includes('iam') || s.includes('identity')),
    recommendation: 'Add Cloud IAM for proper access control and authentication',
    suggestedServices: ['identity_and_access_management'],
  },
  {
    id: 'no-secrets',
    name: 'No Secret Management',
    description: 'No secret management service for sensitive data',
    category: 'security',
    severity: 'warning',
    check: (services) => !services.some(s => s.includes('secret') || s.includes('kms')),
    recommendation: 'Add Secret Manager or Cloud KMS for secure credential storage',
    suggestedServices: ['secret_manager', 'key_management_service'],
  },
  {
    id: 'no-waf',
    name: 'No Web Application Firewall',
    description: 'No Cloud Armor or WAF protection detected',
    category: 'security',
    severity: 'info',
    check: (services) => 
      services.some(s => s.includes('load_balancing') || s.includes('cloud_run')) && 
      !services.some(s => s.includes('armor')),
    recommendation: 'Consider adding Cloud Armor for DDoS protection and WAF',
    suggestedServices: ['cloud_armor'],
  },
  
  // Reliability Rules
  {
    id: 'no-monitoring',
    name: 'Missing Monitoring',
    description: 'No monitoring service for observability',
    category: 'reliability',
    severity: 'error',
    check: (services) => !services.some(s => s.includes('monitoring') || s.includes('stackdriver')),
    recommendation: 'Add Cloud Monitoring for visibility into your infrastructure',
    suggestedServices: ['cloud_monitoring'],
  },
  {
    id: 'no-logging',
    name: 'Missing Logging',
    description: 'No centralized logging service',
    category: 'reliability',
    severity: 'warning',
    check: (services) => !services.some(s => s.includes('logging')),
    recommendation: 'Add Cloud Logging for centralized log management',
    suggestedServices: ['cloud_logging'],
  },
  {
    id: 'single-db',
    name: 'Single Database Instance',
    description: 'Database without redundancy or caching',
    category: 'reliability',
    severity: 'info',
    check: (services) => 
      services.some(s => s.includes('sql') || s.includes('spanner')) && 
      !services.some(s => s.includes('memorystore') || s.includes('cache')),
    recommendation: 'Consider adding Memorystore for caching to reduce database load',
    suggestedServices: ['memorystore'],
  },
  
  // Performance Rules
  {
    id: 'no-cdn',
    name: 'No CDN for Static Content',
    description: 'No Cloud CDN for content delivery',
    category: 'performance',
    severity: 'info',
    check: (services) => 
      services.some(s => s.includes('storage') || s.includes('load_balancing')) && 
      !services.some(s => s.includes('cdn')),
    recommendation: 'Add Cloud CDN for faster content delivery globally',
    suggestedServices: ['cloud_cdn'],
  },
  {
    id: 'no-lb',
    name: 'No Load Balancer',
    description: 'Multiple compute services without load balancing',
    category: 'performance',
    severity: 'warning',
    check: (services) => {
      const computeServices = services.filter(s => 
        s.includes('run') || s.includes('gke') || s.includes('compute') || s.includes('functions')
      );
      return computeServices.length > 1 && !services.some(s => s.includes('load_balancing'));
    },
    recommendation: 'Add Cloud Load Balancing for traffic distribution',
    suggestedServices: ['cloud_load_balancing'],
  },
  
  // Cost Rules
  {
    id: 'expensive-compute',
    name: 'Consider Serverless Options',
    description: 'Using GKE when serverless might be more cost-effective',
    category: 'cost',
    severity: 'info',
    check: (services, connections) => {
      const hasGKE = services.some(s => s.includes('gke') || s.includes('kubernetes'));
      const hasLowConnections = connections.length < 5;
      return hasGKE && hasLowConnections;
    },
    recommendation: 'For simpler architectures, Cloud Run might be more cost-effective than GKE',
    suggestedServices: ['cloud_run'],
  },
];

const CATEGORY_ICONS = {
  security: <Shield className="w-4 h-4" />,
  reliability: <Activity className="w-4 h-4" />,
  performance: <Zap className="w-4 h-4" />,
  cost: <Database className="w-4 h-4" />,
};

const CATEGORY_COLORS = {
  security: 'text-red-600 bg-red-50 border-red-200',
  reliability: 'text-blue-600 bg-blue-50 border-blue-200',
  performance: 'text-amber-600 bg-amber-50 border-amber-200',
  cost: 'text-green-600 bg-green-50 border-green-200',
};

const SEVERITY_COLORS = {
  error: 'text-red-600',
  warning: 'text-amber-600',
  info: 'text-blue-600',
};

interface ArchitectureValidationProps {
  services: string[];
  connections: { from: string; to: string }[];
  isOpen: boolean;
  onClose: () => void;
  onAddService?: ((serviceKey: string) => void) | undefined;
}

export default function ArchitectureValidation({ 
  services, 
  connections, 
  isOpen, 
  onClose,
  onAddService 
}: ArchitectureValidationProps) {
  
  const validationResults = useMemo(() => {
    return VALIDATION_RULES.map(rule => ({
      ...rule,
      failed: rule.check(services, connections),
    })).filter(r => r.failed);
  }, [services, connections]);

  const passedCount = VALIDATION_RULES.length - validationResults.length;
  const score = Math.round((passedCount / VALIDATION_RULES.length) * 100);

  const getScoreColor = () => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-amber-600';
    return 'text-red-600';
  };

  const groupedResults = useMemo(() => {
    const groups: Record<string, typeof validationResults> = {
      security: [],
      reliability: [],
      performance: [],
      cost: [],
    };
    validationResults.forEach(r => {
      if (groups[r.category]) {
        groups[r.category]!.push(r);
      }
    });
    return groups;
  }, [validationResults]);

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
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-slate-700 to-slate-600">
              <div className="flex items-center gap-3">
                <Eye className="w-5 h-5 text-white" />
                <div>
                  <h2 className="text-lg font-bold text-white">Architecture Validation</h2>
                  <p className="text-sm text-slate-300">Check for missing components and best practices</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Score */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-500">Architecture Score</div>
                  <div className={`text-3xl font-bold ${getScoreColor()}`}>{score}%</div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600">{passedCount}</div>
                    <div className="text-xs text-slate-500">Passed</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-red-600">{validationResults.length}</div>
                    <div className="text-xs text-slate-500">Issues</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Results */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-200px)]">
              {validationResults.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-slate-800">All Checks Passed!</h3>
                  <p className="text-sm text-slate-500 mt-2">Your architecture follows best practices.</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {Object.entries(groupedResults).map(([category, results]) => {
                    if (results.length === 0) return null;
                    return (
                      <div key={category}>
                        <div className="flex items-center gap-2 mb-3">
                          <span className={`p-1.5 rounded ${CATEGORY_COLORS[category as keyof typeof CATEGORY_COLORS]}`}>
                            {CATEGORY_ICONS[category as keyof typeof CATEGORY_ICONS]}
                          </span>
                          <span className="font-semibold text-slate-700 capitalize">{category}</span>
                          <span className="text-xs text-slate-400">({results.length} issues)</span>
                        </div>
                        
                        <div className="space-y-3">
                          {results.map(result => (
                            <div
                              key={result.id}
                              className={`p-4 rounded-lg border ${CATEGORY_COLORS[result.category]}`}
                            >
                              <div className="flex items-start gap-3">
                                <AlertTriangle className={`w-5 h-5 flex-shrink-0 ${SEVERITY_COLORS[result.severity]}`} />
                                <div className="flex-1">
                                  <div className="font-medium text-slate-800">{result.name}</div>
                                  <p className="text-sm text-slate-600 mt-1">{result.description}</p>
                                  <p className="text-sm text-slate-700 mt-2 font-medium">
                                    💡 {result.recommendation}
                                  </p>
                                  
                                  {result.suggestedServices && onAddService && (
                                    <div className="flex gap-2 mt-3">
                                      {result.suggestedServices.map(service => (
                                        <button
                                          key={service}
                                          onClick={() => onAddService(service)}
                                          className="px-3 py-1 bg-white rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 transition-colors"
                                        >
                                          + Add {service.replace(/_/g, ' ')}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
