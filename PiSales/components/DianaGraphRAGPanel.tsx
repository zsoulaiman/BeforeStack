"use client";

import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '@/app/context/AuthContext';
import {
  Network,
  FileText,
  CheckCircle,
  XCircle,
  Loader2,
  Brain,
  TrendingUp,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Play,
  BarChart3,
} from 'lucide-react';

interface TextChunk {
  id: string;
  text: string;
  source: string;
  page?: number;
  score?: number;
}

interface GraphEntity {
  id: string;
  type: string;
  name: string;
  properties: Record<string, any>;
  confidence: number;
}

interface GraphRelationship {
  id: string;
  type: string;
  from_id: string;
  to_id: string;
  confidence: number;
}

interface IngestProposal {
  proposal_id: string;
  entities: GraphEntity[];
  relationships: GraphRelationship[];
  chunks: TextChunk[];
  confidence: number;
  created_at: string;
  source: string;
  status: 'pending' | 'approved' | 'rejected';
}

interface SimulationScenario {
  name: string;
  assumptions: Record<string, number>;
}

interface SimulationMetric {
  name: string;
  unit: string;
  p10: number;
  p50: number;
  p90: number;
}

interface SimulationResult {
  scenario: string;
  metrics: SimulationMetric[];
  narrative: string;
}

interface DianaGraphRAGPanelProps {
  isOpen: boolean;
  onClose: () => void;
  platform: 'custom_platform' | 'enterprise_platform';
}

export default function DianaGraphRAGPanel({ isOpen, onClose, platform }: DianaGraphRAGPanelProps) {
  const [activeTab, setActiveTab] = useState<'ingest' | 'proposals' | 'simulate'>('ingest');
  const [ingestText, setIngestText] = useState('');
  const [ingestSource, setIngestSource] = useState('');
  const [isIngesting, setIsIngesting] = useState(false);
  const [proposals, setProposals] = useState<IngestProposal[]>([]);
  const [expandedProposal, setExpandedProposal] = useState<string | null>(null);
  const [processingProposal, setProcessingProposal] = useState<string | null>(null);

  // Simulation state
  const [simQuery, setSimQuery] = useState('');
  const [simScenarios, setSimScenarios] = useState<SimulationScenario[]>([
    { name: 'Conservative', assumptions: { base_monthly_cost: 5000, growth_mu: 0.02, growth_sigma: 0.1 } },
    { name: 'Aggressive', assumptions: { base_monthly_cost: 5000, growth_mu: 0.05, growth_sigma: 0.2 } },
  ]);
  const [simResults, setSimResults] = useState<SimulationResult[]>([]);
  const [isSimulating, setIsSimulating] = useState(false);

  const API_BASE_URL = typeof window !== 'undefined'
    ? ((window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
       (window.location.port === '3000' || window.location.port === '3001')
        ? (process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8010')
        : '')
    : '';

  const { token } = useAuth();
  const getAuthHeaders = useCallback(() => {
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token]);

  const handleIngest = async () => {
    if (!ingestText.trim() || !ingestSource.trim()) return;
    setIsIngesting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/graphrag/ingest/text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ text: ingestText, source: ingestSource, platform }),
      });
      if (!res.ok) throw new Error('Ingestion failed');
      const proposal: IngestProposal = await res.json();
      setProposals(prev => [proposal, ...prev]);
      setIngestText('');
      setIngestSource('');
      setActiveTab('proposals');
    } catch (e) {
      console.error('Ingest error:', e);
    } finally {
      setIsIngesting(false);
    }
  };

  const handleApprove = async (proposalId: string) => {
    setProcessingProposal(proposalId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/graphrag/proposals/${proposalId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ apply: true }),
      });
      if (!res.ok) throw new Error('Approval failed');
      setProposals(prev => prev.map(p => p.proposal_id === proposalId ? { ...p, status: 'approved' } : p));
    } catch (e) {
      console.error('Approve error:', e);
    } finally {
      setProcessingProposal(null);
    }
  };

  const handleReject = async (proposalId: string) => {
    setProcessingProposal(proposalId);
    try {
      const res = await fetch(`${API_BASE_URL}/api/graphrag/proposals/${proposalId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ reason: 'User rejected' }),
      });
      if (!res.ok) throw new Error('Rejection failed');
      setProposals(prev => prev.map(p => p.proposal_id === proposalId ? { ...p, status: 'rejected' } : p));
    } catch (e) {
      console.error('Reject error:', e);
    } finally {
      setProcessingProposal(null);
    }
  };

  const handleSimulate = async () => {
    if (!simQuery.trim()) return;
    setIsSimulating(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/worldmodel/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({
          query: simQuery,
          scenarios: simScenarios,
          runs: 200,
          horizon_days: 365,
          platform,
        }),
      });
      if (!res.ok) throw new Error('Simulation failed');
      const data = await res.json();
      setSimResults(data.results || []);
    } catch (e) {
      console.error('Simulate error:', e);
    } finally {
      setIsSimulating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 300 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 300 }}
        className="fixed right-0 top-0 h-full w-[480px] bg-gray-900 border-l border-gray-700 shadow-2xl z-50 flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-400" />
            <span className="font-semibold text-white">Diana GraphRAG + World Model</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white">
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-700">
          {[
            { id: 'ingest', label: 'Ingest', icon: FileText },
            { id: 'proposals', label: 'Proposals', icon: Network },
            { id: 'simulate', label: 'Simulate', icon: BarChart3 },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-purple-400 border-b-2 border-purple-400 bg-gray-800/50'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
              {tab.id === 'proposals' && proposals.filter(p => p.status === 'pending').length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-xs bg-purple-500 text-white rounded-full">
                  {proposals.filter(p => p.status === 'pending').length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'ingest' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Source Name</label>
                <input
                  type="text"
                  value={ingestSource}
                  onChange={e => setIngestSource(e.target.value)}
                  placeholder="e.g., GCP Best Practices Guide"
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Content to Ingest</label>
                <textarea
                  value={ingestText}
                  onChange={e => setIngestText(e.target.value)}
                  placeholder="Paste text content here..."
                  rows={12}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                />
              </div>
              <button
                onClick={handleIngest}
                disabled={isIngesting || !ingestText.trim() || !ingestSource.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {isIngesting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Extract & Create Proposal
                  </>
                )}
              </button>
              <p className="text-xs text-gray-500">
                Content will be chunked, embedded with Jina, and entities/relationships extracted with Claude.
                You'll review the proposal before it's added to the knowledge graph.
              </p>
            </div>
          )}

          {activeTab === 'proposals' && (
            <div className="space-y-3">
              {proposals.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  <Network className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No proposals yet</p>
                  <p className="text-sm">Ingest content to create proposals</p>
                </div>
              ) : (
                proposals.map(proposal => (
                  <div
                    key={proposal.proposal_id}
                    className={`border rounded-lg overflow-hidden ${
                      proposal.status === 'approved'
                        ? 'border-green-600 bg-green-900/20'
                        : proposal.status === 'rejected'
                        ? 'border-red-600 bg-red-900/20'
                        : 'border-gray-600 bg-gray-800'
                    }`}
                  >
                    <div
                      className="flex items-center justify-between p-3 cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedProposal(expandedProposal === proposal.proposal_id ? null : proposal.proposal_id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                    >
                      <div className="flex items-center gap-2">
                        {proposal.status === 'approved' ? (
                          <CheckCircle className="w-4 h-4 text-green-400" />
                        ) : proposal.status === 'rejected' ? (
                          <XCircle className="w-4 h-4 text-red-400" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-yellow-400" />
                        )}
                        <span className="text-sm font-medium text-white">{proposal.source}</span>
                        <span className="text-xs text-gray-400">
                          ({proposal.entities.length} entities, {proposal.relationships.length} rels)
                        </span>
                      </div>
                      {expandedProposal === proposal.proposal_id ? (
                        <ChevronUp className="w-4 h-4 text-gray-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-gray-400" />
                      )}
                    </div>

                    <AnimatePresence>
                      {expandedProposal === proposal.proposal_id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-gray-700"
                        >
                          <div className="p-3 space-y-3">
                            <div>
                              <h4 className="text-xs font-medium text-gray-400 mb-1">Entities</h4>
                              <div className="flex flex-wrap gap-1">
                                {proposal.entities.slice(0, 10).map(e => (
                                  <span
                                    key={e.id}
                                    className="px-2 py-0.5 text-xs bg-purple-900/50 text-purple-300 rounded"
                                  >
                                    {e.type}: {e.name}
                                  </span>
                                ))}
                                {proposal.entities.length > 10 && (
                                  <span className="px-2 py-0.5 text-xs text-gray-500">
                                    +{proposal.entities.length - 10} more
                                  </span>
                                )}
                              </div>
                            </div>

                            <div>
                              <h4 className="text-xs font-medium text-gray-400 mb-1">Relationships</h4>
                              <div className="flex flex-wrap gap-1">
                                {proposal.relationships.slice(0, 5).map(r => (
                                  <span
                                    key={r.id}
                                    className="px-2 py-0.5 text-xs bg-blue-900/50 text-blue-300 rounded"
                                  >
                                    {r.type}
                                  </span>
                                ))}
                                {proposal.relationships.length > 5 && (
                                  <span className="px-2 py-0.5 text-xs text-gray-500">
                                    +{proposal.relationships.length - 5} more
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="text-xs text-gray-400">
                              Confidence: {(proposal.confidence * 100).toFixed(0)}% · {proposal.chunks.length} chunks
                            </div>

                            {proposal.status === 'pending' && (
                              <div className="flex gap-2 pt-2">
                                <button
                                  onClick={() => handleApprove(proposal.proposal_id)}
                                  disabled={processingProposal === proposal.proposal_id}
                                  className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white text-sm rounded-lg transition-colors"
                                >
                                  {processingProposal === proposal.proposal_id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <CheckCircle className="w-3 h-3" />
                                  )}
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleReject(proposal.proposal_id)}
                                  disabled={processingProposal === proposal.proposal_id}
                                  className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white text-sm rounded-lg transition-colors"
                                >
                                  <XCircle className="w-3 h-3" />
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'simulate' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Query / Context</label>
                <input
                  type="text"
                  value={simQuery}
                  onChange={e => setSimQuery(e.target.value)}
                  placeholder="e.g., Migrate 500TB data warehouse to BigQuery"
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Scenarios</label>
                {simScenarios.map((scenario, idx) => (
                  <div key={idx} className="mb-2 p-2 bg-gray-800 border border-gray-700 rounded-lg">
                    <input
                      type="text"
                      value={scenario.name}
                      onChange={e => {
                        const next = [...simScenarios];
                        const target = next[idx];
                        if (target) target.name = e.target.value;
                        setSimScenarios(next);
                      }}
                      className="w-full px-2 py-1 bg-gray-700 border-none rounded text-white text-sm mb-1"
                    />
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-gray-500">Base Cost</label>
                        <input
                          type="number"
                          value={scenario.assumptions.base_monthly_cost}
                          onChange={e => {
                            const next = [...simScenarios];
                            next[idx]!.assumptions.base_monthly_cost = Number(e.target.value);
                            setSimScenarios(next);
                          }}
                          className="w-full px-2 py-1 bg-gray-700 border-none rounded text-white"
                        />
                      </div>
                      <div>
                        <label className="text-gray-500">Growth μ</label>
                        <input
                          type="number"
                          step="0.01"
                          value={scenario.assumptions.growth_mu}
                          onChange={e => {
                            const next = [...simScenarios];
                            next[idx]!.assumptions.growth_mu = Number(e.target.value);
                            setSimScenarios(next);
                          }}
                          className="w-full px-2 py-1 bg-gray-700 border-none rounded text-white"
                        />
                      </div>
                      <div>
                        <label className="text-gray-500">Growth σ</label>
                        <input
                          type="number"
                          step="0.01"
                          value={scenario.assumptions.growth_sigma}
                          onChange={e => {
                            const next = [...simScenarios];
                            next[idx]!.assumptions.growth_sigma = Number(e.target.value);
                            setSimScenarios(next);
                          }}
                          className="w-full px-2 py-1 bg-gray-700 border-none rounded text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                onClick={handleSimulate}
                disabled={isSimulating || !simQuery.trim()}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {isSimulating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Running Monte Carlo...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Run Simulation
                  </>
                )}
              </button>

              {simResults.length > 0 && (
                <div className="space-y-3 mt-4">
                  <h3 className="text-sm font-medium text-gray-300">Results</h3>
                  {simResults.map((result, idx) => (
                    <div key={idx} className="p-3 bg-gray-800 border border-gray-700 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="w-4 h-4 text-purple-400" />
                        <span className="font-medium text-white">{result.scenario}</span>
                      </div>
                      {result.metrics.map((m, midx) => (
                        <div key={midx} className="grid grid-cols-4 gap-2 text-xs mb-2">
                          <span className="text-gray-400">{m.name}</span>
                          <span className="text-green-400">P10: ${m.p10.toLocaleString()}</span>
                          <span className="text-yellow-400">P50: ${m.p50.toLocaleString()}</span>
                          <span className="text-red-400">P90: ${m.p90.toLocaleString()}</span>
                        </div>
                      ))}
                      <p className="text-xs text-gray-500 mt-2">{result.narrative}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
