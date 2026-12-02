"use client";

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Award, Shield, Zap, DollarSign, TrendingUp, CheckCircle, AlertTriangle } from 'lucide-react';

interface ScoreCategory {
  name: string;
  icon: React.ReactNode;
  score: number;
  maxScore: number;
  color: string;
  details: string[];
}

interface ArchitectureScoreProps {
  services: string[];
  connections: { from: string; to: string }[];
  isOpen: boolean;
  onClose: () => void;
}

export default function ArchitectureScore({ services, connections, isOpen, onClose }: ArchitectureScoreProps) {
  
  const scores = useMemo((): ScoreCategory[] => {
    // Security Score
    const securityChecks = [
      { check: services.some(s => s.includes('iam') || s.includes('identity')), points: 20, detail: 'IAM configured' },
      { check: services.some(s => s.includes('secret') || s.includes('kms')), points: 20, detail: 'Secret management' },
      { check: services.some(s => s.includes('armor')), points: 15, detail: 'WAF protection' },
      { check: services.some(s => s.includes('security_command')), points: 15, detail: 'Security monitoring' },
      { check: !services.some(s => s.includes('sql')) || services.some(s => s.includes('private')), points: 15, detail: 'Private networking' },
      { check: services.some(s => s.includes('logging')), points: 15, detail: 'Audit logging' },
    ];
    const securityScore = securityChecks.filter(c => c.check).reduce((sum, c) => sum + c.points, 0);
    const securityDetails = securityChecks.map(c => `${c.check ? '✓' : '✗'} ${c.detail}`);

    // Scalability Score
    const scalabilityChecks = [
      { check: services.some(s => s.includes('load_balancing')), points: 25, detail: 'Load balancing' },
      { check: services.some(s => s.includes('run') || s.includes('functions') || s.includes('gke')), points: 25, detail: 'Auto-scaling compute' },
      { check: services.some(s => s.includes('cdn')), points: 15, detail: 'CDN for caching' },
      { check: services.some(s => s.includes('memorystore') || s.includes('cache')), points: 15, detail: 'Caching layer' },
      { check: services.some(s => s.includes('pubsub')), points: 20, detail: 'Async messaging' },
    ];
    const scalabilityScore = scalabilityChecks.filter(c => c.check).reduce((sum, c) => sum + c.points, 0);
    const scalabilityDetails = scalabilityChecks.map(c => `${c.check ? '✓' : '✗'} ${c.detail}`);

    // Reliability Score
    const reliabilityChecks = [
      { check: services.some(s => s.includes('monitoring')), points: 25, detail: 'Monitoring enabled' },
      { check: services.some(s => s.includes('logging')), points: 20, detail: 'Centralized logging' },
      { check: services.some(s => s.includes('trace')), points: 15, detail: 'Distributed tracing' },
      { check: connections.length >= services.length - 1, points: 20, detail: 'Services connected' },
      { check: services.length >= 3, points: 20, detail: 'Multi-tier architecture' },
    ];
    const reliabilityScore = reliabilityChecks.filter(c => c.check).reduce((sum, c) => sum + c.points, 0);
    const reliabilityDetails = reliabilityChecks.map(c => `${c.check ? '✓' : '✗'} ${c.detail}`);

    // Cost Efficiency Score
    const costChecks = [
      { check: services.some(s => s.includes('run') || s.includes('functions')), points: 30, detail: 'Serverless compute' },
      { check: !services.some(s => s.includes('spanner') || s.includes('bigtable')), points: 20, detail: 'Cost-effective DB' },
      { check: services.some(s => s.includes('cdn')), points: 20, detail: 'CDN reduces egress' },
      { check: services.length <= 10, points: 15, detail: 'Lean architecture' },
      { check: !services.some(s => s.includes('looker')), points: 15, detail: 'No premium BI tools' },
    ];
    const costScore = costChecks.filter(c => c.check).reduce((sum, c) => sum + c.points, 0);
    const costDetails = costChecks.map(c => `${c.check ? '✓' : '✗'} ${c.detail}`);

    return [
      { name: 'Security', icon: <Shield className="w-5 h-5" />, score: securityScore, maxScore: 100, color: 'text-red-600', details: securityDetails },
      { name: 'Scalability', icon: <TrendingUp className="w-5 h-5" />, score: scalabilityScore, maxScore: 100, color: 'text-blue-600', details: scalabilityDetails },
      { name: 'Reliability', icon: <Zap className="w-5 h-5" />, score: reliabilityScore, maxScore: 100, color: 'text-amber-600', details: reliabilityDetails },
      { name: 'Cost Efficiency', icon: <DollarSign className="w-5 h-5" />, score: costScore, maxScore: 100, color: 'text-green-600', details: costDetails },
    ];
  }, [services, connections]);

  const overallScore = useMemo(() => {
    const total = scores.reduce((sum, s) => sum + s.score, 0);
    const max = scores.reduce((sum, s) => sum + s.maxScore, 0);
    return Math.round((total / max) * 100);
  }, [scores]);

  const getGrade = () => {
    if (overallScore >= 90) return { grade: 'A+', color: 'text-green-600', bg: 'bg-green-100' };
    if (overallScore >= 80) return { grade: 'A', color: 'text-green-600', bg: 'bg-green-100' };
    if (overallScore >= 70) return { grade: 'B', color: 'text-blue-600', bg: 'bg-blue-100' };
    if (overallScore >= 60) return { grade: 'C', color: 'text-amber-600', bg: 'bg-amber-100' };
    if (overallScore >= 50) return { grade: 'D', color: 'text-orange-600', bg: 'bg-orange-100' };
    return { grade: 'F', color: 'text-red-600', bg: 'bg-red-100' };
  };

  const grade = getGrade();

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
            className="bg-white rounded-2xl shadow-2xl w-[650px] max-h-[80vh] overflow-hidden"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-purple-600 to-purple-500">
              <div className="flex items-center gap-3">
                <Award className="w-5 h-5 text-white" />
                <div>
                  <h2 className="text-lg font-bold text-white">Architecture Score</h2>
                  <p className="text-sm text-purple-200">Evaluate your architecture quality</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Overall Score */}
            <div className="px-6 py-6 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm text-slate-500">Overall Score</div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-5xl font-bold text-slate-800">{overallScore}</span>
                    <span className="text-2xl text-slate-400">/100</span>
                  </div>
                </div>
                <div className={`w-20 h-20 rounded-full ${grade.bg} flex items-center justify-center`}>
                  <span className={`text-3xl font-bold ${grade.color}`}>{grade.grade}</span>
                </div>
              </div>

              {/* Score Bar */}
              <div className="mt-4">
                <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full bg-gradient-to-r from-purple-500 to-purple-600 rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${overallScore}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
              </div>
            </div>

            {/* Category Scores */}
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-280px)]">
              <div className="space-y-4">
                {scores.map(category => (
                  <div key={category.name} className="p-4 bg-slate-50 rounded-xl">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className={category.color}>{category.icon}</span>
                        <span className="font-semibold text-slate-800">{category.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-2xl font-bold ${category.color}`}>{category.score}</span>
                        <span className="text-slate-400">/{category.maxScore}</span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden mb-3">
                      <motion.div
                        className={`h-full rounded-full ${
                          category.name === 'Security' ? 'bg-red-500' :
                          category.name === 'Scalability' ? 'bg-blue-500' :
                          category.name === 'Reliability' ? 'bg-amber-500' : 'bg-green-500'
                        }`}
                        initial={{ width: 0 }}
                        animate={{ width: `${(category.score / category.maxScore) * 100}%` }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                      />
                    </div>

                    {/* Details */}
                    <div className="grid grid-cols-2 gap-1">
                      {category.details.map((detail, i) => (
                        <div
                          key={i}
                          className={`text-xs flex items-center gap-1 ${
                            detail.startsWith('✓') ? 'text-green-600' : 'text-slate-400'
                          }`}
                        >
                          {detail.startsWith('✓') ? (
                            <CheckCircle className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          {detail.slice(2)}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
