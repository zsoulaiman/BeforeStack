"use client";

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/app/context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { layoutTieredPhases } from '@/lib/diana/layout-utils';
import {
  Loader2,
  CheckCircle,
  RotateCcw,
  Shield,
  Zap,
  DollarSign,
  TrendingUp,
  Sparkles,
  Play,
  Save,
  Target,
  Users,
  Clock,
  ThumbsUp,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import DianaGraphRAGPanel from './DianaGraphRAGPanel';
import DianaConfidence from './Diana/DianaConfidence';
import ArchitectureLint, { LintItem, LintFix } from './Diana/ArchitectureLint';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

interface Recommendation {
  id: string;
  category: 'performance' | 'security' | 'cost' | 'reliability';
  severity: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  action: string;
  action_type: 'add' | 'remove' | 'replace' | 'update';
  services_to_add?: string[];
  services_to_remove?: string[];
  services_to_replace?: Record<string, string>;
  connections_to_add?: { from: string; to: string }[];
  connections_to_remove?: { from: string; to: string }[];
}

import Link from 'next/link';
import { studioButton, studioPrimaryButton, type StudioComponent, type StudioProject } from "@/components/Studio/IntelligentStudio";

interface DianaDesignerChatProps {
  currentArchitecture: {
    shapes: any[];
    connections: any[];
  };
  onArchitectureUpdate: (shapes: any[], connections: any[]) => void;
  onPreviewUpdate?: (shapes: any[] | null, connections: any[] | null) => void;
  analyzeRequest?: 'validate' | 'suggestions' | 'score' | null;
  onAnalyzeComplete?: () => void;
  isOpen: boolean;
  onClose: () => void;
  studio?: {
    project: StudioProject;
    email: string | null;
    selected: StudioComponent | undefined;
    prompt: { text: string | undefined } | null;
    review: number;
    historyHref: string;
    onShowPreview: () => void;
  } | undefined;
}

// Pure, deterministic "remove/delete service" detection.
// Returns the shape IDs (and human labels) to remove when the user clearly
// asks ONLY to remove existing service(s). This lets us delete surgically
// WITHOUT calling the LLM, which otherwise tends to regenerate the diagram
// and re-layout every node ("the whole architecture changed").
function detectRemoveTargets(
  message: string,
  shapes: any[]
): { ids: string[]; labels: string[] } {
  const empty = { ids: [] as string[], labels: [] as string[] };
  const m = (message || '').toLowerCase().trim();
  if (!m || !Array.isArray(shapes) || shapes.length === 0) return empty;

  // Must express a removal intent.
  if (!/\b(remove|delete|drop|get ?rid of|take out|eliminate|kill|erase|discard)\b/.test(m)) {
    return empty;
  }

  // Compound edits (also adding / replacing / switching / connecting) are
  // ambiguous — defer to the LLM so the full intent is preserved.
  if (/\b(add|insert|include|create|build|design|generate|provision|replace|swap|switch|instead of|rather than|in place of|connect|wire|link|migrate|convert|rename|upgrade|downgrade)\b/.test(m)) {
    return empty;
  }

  const norm = (s: string) =>
    (s || '').toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const msgNorm = norm(m);

  const ids: string[] = [];
  const labels: string[] = [];
  for (const s of shapes) {
    if (!s || !s.id) continue;
    const ci = s.cloudIcon || {};
    const candidates = [norm(s.text || ''), norm(ci.name || '')].filter(
      (c) => c && c.length >= 3
    );
    if (candidates.some((c) => msgNorm.includes(c))) {
      ids.push(String(s.id));
      labels.push(s.text || ci.name || String(s.id));
    }
  }

  const seen = new Set<string>();
  const uniqIds: string[] = [];
  const uniqLabels: string[] = [];
  ids.forEach((id, i) => {
    if (seen.has(id)) return;
    seen.add(id);
    uniqIds.push(id);
    uniqLabels.push(labels[i] ?? id);
  });
  return { ids: uniqIds, labels: uniqLabels };
}

export default function DianaDesignerChat({
  currentArchitecture,
  onArchitectureUpdate,
  onPreviewUpdate,
  analyzeRequest,
  onAnalyzeComplete,
  isOpen,
  onClose,
  studio,
}: DianaDesignerChatProps) {
  const pathname = usePathname();

  // Detect platform from URL path for DB isolation
  const platform = pathname?.includes('/enterprise-platform') ? 'enterprise_platform' : 'custom_platform';

  const [chatMessages, setChatMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: studio
        ? "Tell me what you want to build or ask about the architecture on your canvas."
        : "Hello! I'm Casper, how can I help?",
      timestamp: new Date()
    }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const studioProjectContext = studio ? {
    project: studio.project,
    selected_component: studio.selected,
  } : undefined;

  const [agentRunId, setAgentRunId] = useState<string | null>(null);
  const [, setAgentTraceSteps] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [agentFindings, setAgentFindings] = useState<Array<{ id: string; category: string; severity: string; title: string; description: string }>>([]);
  const [agentScore, setAgentScore] = useState<any | null>(null);
  // A5: inline architecture lint + one-click autofix.
  const [lintItems, setLintItems] = useState<LintItem[] | null>(null);
  const [lintLoading, setLintLoading] = useState(false);
  const [appliedFixIds, setAppliedFixIds] = useState<Set<string>>(new Set());
  const [, setAgentImpact] = useState<{ present?: string[]; future?: string[] } | null>(null);
  const [agentDraftAfter, setAgentDraftAfter] = useState<{ shapes: any[]; connections: any[] } | null>(null);
  const [agentAwaitingApproval, setAgentAwaitingApproval] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const ignoreDraftEventsRef = useRef(false);
  const appliedDraftLocallyRef = useRef(false);

  // Recommendation state
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [selectedRec, setSelectedRec] = useState<Recommendation | null>(null);
  const [appliedRecs, setAppliedRecs] = useState<Set<string>>(new Set());
  const [applyingRec, setApplyingRec] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [, setShowRecommendations] = useState(false);
  const [showGraphRAGPanel, setShowGraphRAGPanel] = useState(false);
  const [validateNotice, setValidateNotice] = useState<string | null>(null);
  const [recommendNotice, setRecommendNotice] = useState<string | null>(null);

  // Validation form state
  const [showValidationForm, setShowValidationForm] = useState(false);
  const [validationCount, setValidationCount] = useState(0);
  const [validationContext, setValidationContext] = useState({
    purpose: '',
    expectedUsers: '',
    scalePeriod: '1 year',
    requirements: {
      security: false,
      compliance: false,
      highAvailability: false,
      costOptimization: false,
      performance: false,
    },
    additionalNotes: '',
  });
  // Validation history for tracking improvement over time
  const [validationHistory, setValidationHistory] = useState<Array<{
    timestamp: Date;
    score: any;
    findingsCount: number;
    servicesCount: number;
  }>>([]);

  // Smart navigation prompt
  const [showGoToRecommendations, setShowGoToRecommendations] = useState(false);

  // Undo stack for recommendations
  const [changeStack, setChangeStack] = useState<Array<{
    recId: string;
    recTitle: string;
    beforeShapes: any[];
    beforeConnections: any[];
  }>>([]);

  // Real-time hints while drawing
  const [realtimeHint, setRealtimeHint] = useState<string | null>(null);

  // Failure simulation
  const [failureSimulation, setFailureSimulation] = useState<{
    service: string;
    serviceId: string;
    impacts: string[];
  } | null>(null);

  // Compliance framework selection
  const [selectedCompliance, setSelectedCompliance] = useState<string | null>(null);

  // Compliance frameworks
  const complianceFrameworks = [
    { id: 'soc2', name: 'SOC 2', icon: '🔒' },
    { id: 'hipaa', name: 'HIPAA', icon: '🏥' },
    { id: 'gdpr', name: 'GDPR', icon: '🇪🇺' },
    { id: 'pci', name: 'PCI-DSS', icon: '💳' },
  ];

  const draftBaselineRef = useRef<{ shapes: any[]; connections: any[] } | null>(null);
  const committedBaselineRef = useRef<{ shapes: any[]; connections: any[] } | null>(null);
  const draftPreviewActiveRef = useRef(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Use same API detection logic as main presales-bot
  const DEV_BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL;
  const API_BASE_URL = typeof window !== 'undefined'
    ? (
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
        (window.location.port === '3000' || window.location.port === '3001' || window.location.port === '3002')
        ? (DEV_BACKEND_URL || 'http://localhost:8010')
        : ''
    )
    : '';

  const { token: authToken } = useAuth();
  const getAuthHeaders = () => {
    return authToken ? { Authorization: `Bearer ${authToken}` } : {};
  };

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: studio ? 'instant' : 'smooth', block: 'nearest' });
  }, [chatMessages, agentAwaitingApproval, studio !== undefined]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Focus input when opened, reset mode when closed
  useEffect(() => {
    if (isOpen) {
      if (!studio) setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      // If a draft preview is visible but not committed, rollback on close
      if (draftPreviewActiveRef.current && !hasChanges && draftBaselineRef.current) {
        try {
          onArchitectureUpdate(
            JSON.parse(JSON.stringify(draftBaselineRef.current.shapes)),
            JSON.parse(JSON.stringify(draftBaselineRef.current.connections))
          );
        } catch {
          // no-op
        }
      }

      onPreviewUpdate?.(null, null);

      // Reset mode and recommendations when panel closes
      setSelectedMode(null);
      setRecommendations([]);
      setSelectedRec(null);
      setShowRecommendations(false);
      setHasChanges(false);
      setAppliedRecs(new Set());

      setAgentRunId(null);
      setAgentTraceSteps([]);
      setAgentFindings([]);
      setAgentScore(null);
      setAgentImpact(null);
      setAgentDraftAfter(null);
      setAgentAwaitingApproval(false);

      draftBaselineRef.current = null;
      draftPreviewActiveRef.current = false;
      appliedDraftLocallyRef.current = false;

      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    draftPreviewActiveRef.current = draftPreviewActiveRef.current || agentDraftAfter !== null;
  }, [agentDraftAfter]);

  // Smart form defaults: Auto-detect architecture purpose from services on canvas
  useEffect(() => {
    if (showValidationForm && !validationContext.purpose) {
      const services = currentArchitecture.shapes
        .filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon || s.serviceKey)
        .map((s: any) => (s.cloudIcon?.name || s.serviceKey || s.label || '').toLowerCase());

      // Auto-detect purpose from services
      const hasDatabase = services.some((s: string) => s.includes('sql') || s.includes('database') || s.includes('spanner') || s.includes('firestore'));
      const hasStreaming = services.some((s: string) => s.includes('pubsub') || s.includes('dataflow') || s.includes('kafka'));
      const hasServerless = services.some((s: string) => s.includes('run') || s.includes('functions') || s.includes('lambda'));
      const hasKubernetes = services.some((s: string) => s.includes('gke') || s.includes('kubernetes') || s.includes('eks') || s.includes('aks'));
      const hasStorage = services.some((s: string) => s.includes('storage') || s.includes('bucket') || s.includes('s3'));
      const hasLoadBalancer = services.some((s: string) => s.includes('load') || s.includes('balancer') || s.includes('cdn'));
      const hasAI = services.some((s: string) => s.includes('ai') || s.includes('ml') || s.includes('vertex') || s.includes('sagemaker'));

      let detectedPurpose = '';
      if (hasAI) {
        detectedPurpose = 'AI/ML platform';
      } else if (hasStreaming && hasDatabase) {
        detectedPurpose = 'Data pipeline / ETL';
      } else if (hasKubernetes) {
        detectedPurpose = 'Containerized microservices';
      } else if (hasServerless && hasDatabase) {
        detectedPurpose = 'Serverless application';
      } else if (hasLoadBalancer && hasDatabase) {
        detectedPurpose = 'Web application with backend';
      } else if (hasStorage && hasServerless) {
        detectedPurpose = 'Event-driven processing';
      } else if (services.length > 0) {
        detectedPurpose = 'Cloud infrastructure';
      }

      if (detectedPurpose) {
        setValidationContext(prev => ({ ...prev, purpose: detectedPurpose }));
      }
    }
  }, [showValidationForm, currentArchitecture.shapes]);

  // Sort recommendations by priority (severity then category)
  const sortedRecommendations = useMemo(() => {
    const severityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
    const categoryOrder: Record<string, number> = { security: 0, reliability: 1, performance: 2, cost: 3 };

    return [...recommendations].sort((a, b) => {
      // First by severity
      const sevA = severityOrder[a.severity] ?? 3;
      const sevB = severityOrder[b.severity] ?? 3;
      if (sevA !== sevB) return sevA - sevB;

      // Then by category
      const catA = categoryOrder[a.category] ?? 4;
      const catB = categoryOrder[b.category] ?? 4;
      return catA - catB;
    });
  }, [recommendations]);

  // Real-time suggestions while drawing
  useEffect(() => {
    const services = currentArchitecture.shapes.filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon);
    if (services.length === 0) {
      setRealtimeHint(null);
      return;
    }

    const getServiceName = (s: any) => (s.cloudIcon?.name || s.cloudIcon?.id || s.serviceKey || '').toLowerCase();
    const getServiceId = (s: any) => (s.cloudIcon?.id || s.serviceKey || '').toLowerCase();

    const hasDatabase = services.some((s: any) => {
      const name = getServiceName(s);
      return name.includes('sql') || name.includes('database') || name.includes('spanner') || name.includes('firestore');
    });
    const hasCompute = services.some((s: any) => {
      const id = getServiceId(s);
      return ['cloud-run', 'gke', 'compute-engine', 'cloud-functions', 'app-engine'].some(c => id.includes(c));
    });
    const hasLoadBalancer = services.some((s: any) => getServiceName(s).includes('load-balancer'));
    const hasStorage = services.some((s: any) => getServiceName(s).includes('storage'));
    const hasIAM = services.some((s: any) => getServiceName(s).includes('iam'));
    const hasVPC = services.some((s: any) => getServiceName(s).includes('vpc') || getServiceName(s).includes('network'));
    const hasMonitoring = services.some((s: any) => {
      const name = getServiceName(s);
      return name.includes('monitoring') || name.includes('logging') || name.includes('stackdriver');
    });

    // Detect common issues in real-time
    if (hasCompute && !hasLoadBalancer && services.length > 3) {
      setRealtimeHint('💡 Consider adding a Load Balancer for high availability');
    } else if (hasDatabase && !hasCompute) {
      setRealtimeHint('💡 Your database needs compute services to access it');
    } else if (hasCompute && !hasMonitoring && services.length > 2) {
      setRealtimeHint('💡 Consider adding Cloud Monitoring for observability');
    } else if (hasCompute && !hasVPC && services.length > 4) {
      setRealtimeHint('💡 Consider adding VPC for network isolation and security');
    } else if (hasStorage && !hasIAM && services.length > 3) {
      setRealtimeHint('💡 Consider adding IAM for access control to your storage');
    } else if (hasDatabase && hasCompute && !hasStorage) {
      setRealtimeHint('💡 Consider Cloud Storage for backups and static assets');
    } else {
      setRealtimeHint(null);
    }
  }, [currentArchitecture.shapes]);

  // Simulate failure for a service
  const simulateFailure = (serviceName: string, serviceId: string) => {
    const services = currentArchitecture.shapes.filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon);
    const connections = currentArchitecture.connections;

    // Find services that depend on the failed service
    const dependentServices = connections
      .filter((c: any) => c.source === serviceId || c.from === serviceId)
      .map((c: any) => {
        const targetId = c.target || c.to;
        const targetService = services.find((s: any) => s.id === targetId);
        return targetService?.cloudIcon?.name || targetService?.label || 'Unknown service';
      })
      .filter(Boolean);

    // Find services that the failed service depends on
    const upstreamServices = connections
      .filter((c: any) => c.target === serviceId || c.to === serviceId)
      .map((c: any) => {
        const sourceId = c.source || c.from;
        const sourceService = services.find((s: any) => s.id === sourceId);
        return sourceService?.cloudIcon?.name || sourceService?.label || 'Unknown service';
      })
      .filter(Boolean);

    const impacts: string[] = [];

    // Determine impact based on service type
    const lowerName = serviceName.toLowerCase();
    if (lowerName.includes('load-balancer')) {
      impacts.push('All traffic routing will fail');
      impacts.push('Users will experience 503 errors');
      impacts.push('No failover to healthy instances');
    } else if (lowerName.includes('sql') || lowerName.includes('database') || lowerName.includes('spanner')) {
      impacts.push('All data operations will fail');
      impacts.push('Application will enter read-only mode or crash');
      impacts.push('Potential data loss if no replication');
    } else if (lowerName.includes('cloud-run') || lowerName.includes('gke') || lowerName.includes('compute')) {
      impacts.push('Application processing will stop');
      impacts.push('API requests will timeout');
    } else if (lowerName.includes('storage')) {
      impacts.push('Static assets will be unavailable');
      impacts.push('File uploads/downloads will fail');
    } else if (lowerName.includes('pub') || lowerName.includes('queue')) {
      impacts.push('Message delivery will be delayed');
      impacts.push('Event processing will back up');
    }

    if (dependentServices.length > 0) {
      impacts.push(`Downstream services affected: ${dependentServices.join(', ')}`);
    }
    if (upstreamServices.length > 0) {
      impacts.push(`Cannot receive data from: ${upstreamServices.join(', ')}`);
    }

    if (impacts.length === 0) {
      impacts.push('Limited impact - service appears isolated');
    }

    setFailureSimulation({
      service: serviceName,
      serviceId,
      impacts,
    });
  };

  const pushAssistantNotice = (text: string) => {
    if (selectedMode !== 'chat' && selectedMode !== null) {
      return;
    }
    setChatMessages(prev => ([
      ...prev,
      { role: 'assistant', content: text, timestamp: new Date() },
    ]));
  };

  // Merge Diana's draft with current architecture for modification scenarios
  // Instead of showing draft shapes side-by-side, this function:
  // 1. For modifications: keeps existing positions, replaces modified nodes in-place
  // 2. For new architectures: uses dagre layout starting from a reasonable position
  // 3. Marks nodes as added/removed/modified for visual feedback
  const layoutDianaDraft = (draftShapes: any[], draftConnections: any[]) => {
    const draft = Array.isArray(draftShapes) ? draftShapes : [];
    const draftConns = Array.isArray(draftConnections) ? draftConnections : [];
    const baseline = draftBaselineRef.current;
    
    if (!baseline || !baseline.shapes?.length) {
      // No baseline - this is a new architecture: organize into tiered phase
      // columns (clean, professional, non-crossing) with phase header labels.
      return layoutTieredPhases(draft, draftConns);
    }

    const baselineById = new Map(baseline.shapes.map((s: any) => [String(s?.id || ''), s]));
    const draftById = new Map(draft.map((s: any) => [String(s?.id || ''), s]));
    
    // Check if this is a modification (many IDs match) or completely new architecture
    const matchingIds = draft.filter((s: any) => baselineById.has(String(s?.id || '')));
    const isModification = matchingIds.length >= draft.length * 0.3; // 30%+ overlap = modification
    
    if (isModification) {
      // MODIFICATION MODE: Keep positions from baseline, update/add/remove nodes
      const mergedShapes = draft.map((s: any) => {
        const id = String(s?.id || '');
        const baselineShape = baselineById.get(id);
        
        if (baselineShape) {
          // Existing node - keep position, preserve Diana's change type (removed/modified)
          return {
            ...s,
            x: baselineShape.x ?? s.x ?? 0,
            y: baselineShape.y ?? s.y ?? 0,
            width: s.width || baselineShape.width || 120,
            height: s.height || baselineShape.height || 120,
            _changeType: s._changeType || 'unchanged', // Only badge what actually changed
          };
        } else {
          // New node - position near related nodes or at a reasonable spot
          const connectedTo = draftConns.find((c: any) => 
            String(c?.to || c?.target || '') === id || String(c?.from || c?.source || '') === id
          );
          let x = s.x ?? 400;
          let y = s.y ?? 200;
          
          if (connectedTo) {
            const relatedId = String(connectedTo?.from || connectedTo?.source || '') === id 
              ? String(connectedTo?.to || connectedTo?.target || '')
              : String(connectedTo?.from || connectedTo?.source || '');
            const relatedShape = baselineById.get(relatedId) || draftById.get(relatedId);
            if (relatedShape) {
              x = (relatedShape.x ?? 0) + 200;
              y = relatedShape.y ?? 200;
            }
          }
          
          return {
            ...s,
            x,
            y,
            width: s.width || 160,
            height: s.height || 140,
            _changeType: s._changeType || 'added', // Mark for visual feedback
          };
        }
      });
      
      return { shapes: mergedShapes, connections: draftConns };
    } else {
      // NEW ARCHITECTURE MODE: organize into tiered phase columns with headers.
      return layoutTieredPhases(draft, draftConns);
    }
  };

  const rollbackDraftPreview = (reason?: string) => {
    console.log('[Diana] rollbackDraftPreview called, baseline exists:', !!draftBaselineRef.current);

    // Use committedBaseline as fallback if draftBaseline is null
    const baseline = studio ? null : draftBaselineRef.current || committedBaselineRef.current;

    if (!baseline) {
      draftBaselineRef.current = null;
      committedBaselineRef.current = null;
      // Still clear state even if no baseline
      draftPreviewActiveRef.current = false;
      setAgentDraftAfter(null);
      setAgentAwaitingApproval(false);
      onPreviewUpdate?.(null, null);
      if (reason) pushAssistantNotice(reason);
      return;
    }

    try {
      console.log('[Diana] Rolling back to baseline with', baseline.shapes?.length, 'shapes');
      onArchitectureUpdate(
        JSON.parse(JSON.stringify(baseline.shapes || [])),
        JSON.parse(JSON.stringify(baseline.connections || []))
      );
    } catch (e) {
      console.error('[Diana] Rollback failed:', e);
      pushAssistantNotice(`Failed to rollback draft: ${(e as any)?.message || 'Unknown error'}`);
      return;
    }

    draftBaselineRef.current = null;
    draftPreviewActiveRef.current = false;
    setAgentDraftAfter(null);
    setAgentAwaitingApproval(false);
    onPreviewUpdate?.(null, null);
    if (reason) pushAssistantNotice(reason);
  };

  const upsertTraceStep = (incoming: { id: string; title: string; status: string }) => {
    setAgentTraceSteps(prev => {
      const idx = prev.findIndex(s => s.id === incoming.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = incoming;
        return next;
      }
      return [...prev, incoming];
    });
  };

  const updateLastAssistantMessage = (content: string, isStreaming: boolean) => {
    if (selectedMode !== 'chat' && selectedMode !== null) {
      return;
    }
    setChatMessages(prev => {
      const next = [...prev];
      const lastIndex = next.length - 1;
      const last = next[lastIndex];
      if (last && last.role === 'assistant') {
        next[lastIndex] = {
          ...last,
          content,
          isStreaming,
        };
      }
      return next;
    });
  };

  // Drop services Diana marked for removal (and their connections) when applying.
  const stripRemoved = (shapes: any[], connections: any[]) => {
    const removedIds = new Set(
      (shapes || [])
        .filter((s: any) => s && (s.isRemoved === true || s._changeType === 'removed'))
        .map((s: any) => String(s.id))
    );
    if (removedIds.size === 0) return { shapes: shapes || [], connections: connections || [] };
    const keptShapes = (shapes || []).filter((s: any) => !removedIds.has(String(s.id)));
    const keptConns = (connections || []).filter((c: any) => {
      const from = String(c?.from || c?.source || '');
      const to = String(c?.to || c?.target || '');
      return !removedIds.has(from) && !removedIds.has(to);
    });
    return { shapes: keptShapes, connections: keptConns };
  };

  // Deterministic, surgical removal: drop the matched shape(s) and ONLY the
  // edges directly attached to them. Every other node keeps its exact
  // position — no LLM call, no re-layout, no regeneration.
  const applyDeterministicRemoval = (ids: string[], labels: string[]) => {
    const removeSet = new Set(ids.map(String));
    const shapes = currentArchitecture.shapes || [];
    const connections = currentArchitecture.connections || [];

    const keptShapes = shapes.filter((s: any) => !removeSet.has(String(s?.id)));
    let removedConns = 0;
    const keptConns = connections.filter((c: any) => {
      const from = String(c?.from ?? c?.source ?? '');
      const to = String(c?.to ?? c?.target ?? '');
      const touches = removeSet.has(from) || removeSet.has(to);
      if (touches) removedConns += 1;
      return !touches;
    });

    onArchitectureUpdate(
      JSON.parse(JSON.stringify(keptShapes)),
      JSON.parse(JSON.stringify(keptConns))
    );
    setHasChanges(true);

    const removedLabel = labels.join(', ');
    const linkText =
      removedConns > 0
        ? ` and ${removedConns} connected link${removedConns === 1 ? '' : 's'}`
        : '';
    updateLastAssistantMessage(
      `Removed **${removedLabel}**${linkText}. The rest of your architecture is unchanged.`,
      false
    );
  };

  const applyApprovedDraft = () => {
    if (!agentDraftAfter || appliedDraftLocallyRef.current) return;
    const layouted = layoutDianaDraft(
      JSON.parse(JSON.stringify(agentDraftAfter.shapes)),
      JSON.parse(JSON.stringify(agentDraftAfter.connections)),
    );
    const applied = stripRemoved(layouted.shapes, layouted.connections);
    onArchitectureUpdate(applied.shapes, applied.connections);
    appliedDraftLocallyRef.current = true;
    draftBaselineRef.current = null;
    draftPreviewActiveRef.current = false;
    setAgentDraftAfter(null);
    setAgentAwaitingApproval(false);
    setHasChanges(true);
    onPreviewUpdate?.(null, null);
    pushAssistantNotice('Changes applied to your canvas.');
  };

  const sendControl = async (action: 'approve' | 'reject' | 'cancel') => {
    if (action === 'reject' || action === 'cancel') {
      ignoreDraftEventsRef.current = true;
      abortRef.current?.abort();
      rollbackDraftPreview(action === 'reject' ? 'Draft rejected. No changes applied.' : 'Draft canceled. No changes applied.');
      setAgentAwaitingApproval(false);
      setIsLoading(false);
    }

    if (!sessionId || !agentRunId) {
      if (action === 'approve') applyApprovedDraft();
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/agent-ui/diana/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ session_id: sessionId, run_id: agentRunId, action, payload: {} }),
      });
      if (!response.ok) throw new Error(`Control request failed: ${response.status}`);
      if (action === 'approve') applyApprovedDraft();
    } catch (error) {
      console.error('Failed to send control action:', error);
      if (action === 'approve') pushAssistantNotice('Could not apply the proposed change. Try again.');
    }
  };

  // ---- Presales conversation routing --------------------------------------
  // Decide whether the user wants Diana to design/modify the architecture
  // (proposal flow) or is just talking/asking (conversational flow).
  const detectDesignIntent = (message: string): boolean => {
    const m = (message || '').toLowerCase().trim();
    if (!m) return false;
    // Strong design/modify phrases count even when phrased as a question.
    const strongDesign = /\b(design|build me|build a|build an|create a|create an|generate|provision|scaffold|architect|switch|replace|swap|migrate|refactor|re-?architect)\b/;
    const designVerbs = /\b(design|build|create|generate|provision|scaffold|architect|add|insert|include|remove|delete|drop|replace|swap|switch|change|convert|upgrade|downgrade|modify|update|refactor|optimi[sz]e|consolidate|merge|split|move|rename|host|connect|wire|migrate|deploy|set ?up)\b/;
    const archNouns = /\b(architecture|diagram|infrastructure|landing zone|topology|pipeline|stack|solution)\b/;
    const modifyPhrases = /(instead of|rather than|in place of|use .* instead)/;
    const isQuestion = /^(what|why|how|when|who|which|where|explain|tell me|is |are |does |do |should |could you explain|can you explain)\b/.test(m);
    if (strongDesign.test(m)) return true;
    if (modifyPhrases.test(m)) return true;
    if (isQuestion) return false;
    if (designVerbs.test(m)) return true;
    if (archNouns.test(m)) return true;
    return false;
  };

  // Build a Diana-readable view of the current canvas so she "sees" what's there.
  const buildArchitectureContext = () => {
    const shapes = currentArchitecture?.shapes || [];
    const connections = currentArchitecture?.connections || [];
    return {
      nodes: shapes
        .filter((s: any) => s?.type === 'cloud-icon' || s?.cloudIcon)
        .map((s: any) => ({
          id: String(s.id),
          data: {
            label: s.cloudIcon?.name || s.text || 'Service',
            serviceKey: s.cloudIcon?.key || s.cloudIcon?.name || s.serviceKey || '',
            cluster: s.cluster || s.cloudIcon?.category || '',
          },
        })),
      edges: connections.map((c: any) => ({
        id: String(c.id || `${c.from}-${c.to}`),
        source: String(c.from || c.source || ''),
        target: String(c.to || c.target || ''),
      })),
    };
  };

  // A5: run the backend architecture lint over the current canvas and surface
  // structured, one-click-fixable findings alongside the validation score.
  const fetchLint = async () => {
    try {
      setLintLoading(true);
      const arch = buildArchitectureContext();
      const res = await fetch(`${API_BASE_URL}/api/architecture/lint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({ nodes: arch.nodes, edges: arch.edges, provider: 'gcp' }),
      });
      if (res.ok) {
        const data = await res.json();
        setLintItems(Array.isArray(data.items) ? (data.items as LintItem[]) : []);
      }
    } catch {
      /* lint is best-effort — never block the validation flow */
    } finally {
      setLintLoading(false);
    }
  };

  // One-click autofix: ask Diana (via the proven design path) to add the
  // recommended service, and optimistically mark the finding as actioned.
  const handleApplyLintFix = (fix: LintFix, item: LintItem) => {
    setAppliedFixIds(prev => {
      const next = new Set(prev);
      next.add(item.id);
      return next;
    });
    void sendMessage(`Add ${fix.label} to my architecture.`);
  };

  // Strip <action> tags and unwrap a JSON {response} envelope to plain prose.
  const stripActionTags = (text: string): string => {
    if (!text) return '';
    const t = text.replace(/<action[^>]*>[\s\S]*?<\/action>/g, '').trim();
    if (t.startsWith('{')) {
      try {
        const parsed = JSON.parse(t);
        if (parsed && typeof parsed.response === 'string') return parsed.response.trim();
      } catch { /* incomplete JSON while streaming */ }
    }
    return t;
  };

  // Conversational Diana (presales voice). Streams a text answer and never
  // mutates the canvas. Diana receives the current architecture for context.
  const startChatConversation = async (message: string) => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    const history = chatMessages
      .filter(m => m.content && (m.role === 'user' || m.role === 'assistant'))
      .slice(-10)
      .map(m => ({ role: m.role, content: m.content }));
    try {
      const res = await fetch(`${API_BASE_URL}/api/diana/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        signal: abortRef.current.signal,
        body: JSON.stringify({
          message,
          session_id: sessionId,
          user_email: studio ? studio.email : 'designer@mistio.io',
          current_context: studioProjectContext,
          conversation_history: history,
          current_architecture: buildArchitectureContext(),
        }),
      });
      if (studio && res.status === 503) throw new Error('Casper is unavailable in this environment.');
      if (!res.ok || !res.body) throw new Error(`Chat failed: ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';
      let finalText = '';
      const looksLikeJson = () => acc.trimStart().startsWith('{');

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const part of parts) {
          const line = part.split('\n').map(l => l.trim()).find(l => l.startsWith('data:'));
          if (!line) continue;
          try {
            const evt = JSON.parse(line.replace(/^data:\s*/, ''));
            if (evt.type === 'stream.delta' && typeof evt.content === 'string') {
              acc += evt.content;
              // Stream prose live; if Diana emits a JSON envelope, wait for the parsed result.
              if (!looksLikeJson()) {
                updateLastAssistantMessage(stripActionTags(acc), true);
              }
            } else if (evt.type === 'stream.complete') {
              finalText = (evt.result && evt.result.response) || stripActionTags(acc) || acc;
            }
          } catch { /* ignore malformed frame */ }
        }
      }
      const clean = stripActionTags(finalText || acc).trim();
      if (studio && !clean) throw new Error('Casper returned no response.');
      updateLastAssistantMessage(clean || 'Got it.', false);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      updateLastAssistantMessage(studio ? (err?.message || 'Casper could not respond. Try again.') : `Sorry, I ran into an issue: ${err?.message || 'unknown error'}. Please try again.`, false);
    } finally {
      setIsLoading(false);
    }
  };

  const startAgentRun = async (message: string) => {
    if (!sessionId) return;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    ignoreDraftEventsRef.current = false;
    appliedDraftLocallyRef.current = false;

    // Capture baseline for both draft preview rollback AND revert button
    const baselineSnapshot = JSON.parse(JSON.stringify({
      shapes: currentArchitecture.shapes,
      connections: currentArchitecture.connections,
    }));
    draftBaselineRef.current = baselineSnapshot;
    committedBaselineRef.current = baselineSnapshot;
    draftPreviewActiveRef.current = false;

    setAgentRunId(null);
    setAgentTraceSteps([]);
    setAgentFindings([]);
    setAgentScore(null);
    setAgentImpact(null);
    setAgentDraftAfter(null);
    setAgentAwaitingApproval(false);

    try {
      const res = await fetch(`${API_BASE_URL}/api/agent-ui/diana/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        signal: abortRef.current.signal,
        body: JSON.stringify({
          message,
          session_id: sessionId,
          user_email: studio ? studio.email : 'designer@mistio.io',
          project_id: studio?.project.id,
          provider: studio?.project.provider,
          client_goals: studioProjectContext,
          platform,
          mode: selectedMode === 'validate' ? 'validate' : 'design',
          current_architecture: {
            shapes: currentArchitecture.shapes,
            connections: currentArchitecture.connections,
          },
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`Failed to start agent run: ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          const line = part
            .split('\n')
            .map(l => l.trim())
            .find(l => l.startsWith('data:'));

          if (!line) continue;
          const jsonStr = line.replace(/^data:\s*/, '');

          try {
            const evt = JSON.parse(jsonStr);
            const type = evt?.type as string;

            if (type === 'run.started') {
              setAgentRunId(evt.run_id || null);
              updateLastAssistantMessage('Analyzing your architecture…', true);
              continue;
            }

            if (type === 'trace.update' && evt.step) {
              upsertTraceStep(evt.step);
              continue;
            }

            if (type === 'analysis.findings') {
              setAgentFindings(evt.findings || []);
              continue;
            }

            if (type === 'score.report') {
              setAgentScore(evt.score || null);
              continue;
            }

            if (type === 'impact.report') {
              setAgentImpact(evt.impact || null);
              continue;
            }

            if (type === 'draft.preview') {
              // IMPORTANT: Skip canvas updates in Validate mode - validation is analysis only
              if (selectedMode === 'validate') {
                continue;
              }
              if (ignoreDraftEventsRef.current) {
                continue;
              }
              const after = evt.after || null;
              setAgentDraftAfter(after);
              if (after?.shapes && after?.connections) {
                const layouted = layoutDianaDraft(
                  JSON.parse(JSON.stringify(after.shapes)),
                  JSON.parse(JSON.stringify(after.connections))
                );
                if (!studio) onPreviewUpdate?.(layouted.shapes, layouted.connections);
                draftPreviewActiveRef.current = true;
              }
              continue;
            }

            if (type === 'approval.requested') {
              // Skip approval requests in Validate mode
              if (selectedMode === 'validate') {
                continue;
              }
              if (ignoreDraftEventsRef.current) {
                continue;
              }
              const baseline = draftBaselineRef.current;
              if (baseline) {
                committedBaselineRef.current = JSON.parse(JSON.stringify(baseline));
              } else {
                pushAssistantNotice('Warning: missing draft baseline snapshot. Revert may not work as expected.');
              }
              setAgentAwaitingApproval(true);
              updateLastAssistantMessage('I prepared a draft improvement plan. Review it below and approve if you want me to apply it.', false);
              setIsLoading(false);
              continue;
            }

            if (type === 'apply.completed') {
              // Skip apply events in Validate mode
              if (selectedMode === 'validate') {
                continue;
              }
              if (ignoreDraftEventsRef.current) {
                continue;
              }
              const after = evt.after;
              if (after?.shapes) {
                const finalShapes = JSON.parse(JSON.stringify(after.shapes));
                const finalConnections = JSON.parse(
                  JSON.stringify(after.connections || currentArchitecture.connections)
                );
                if (!appliedDraftLocallyRef.current) {
                  const layouted = layoutDianaDraft(finalShapes, finalConnections);
                  const applied = stripRemoved(layouted.shapes, layouted.connections);
                  onArchitectureUpdate(applied.shapes, applied.connections);
                  appliedDraftLocallyRef.current = true;
                  setHasChanges(true);
                }
              }
              onPreviewUpdate?.(null, null);
              setAgentAwaitingApproval(false);
              setAgentDraftAfter(null);
              draftBaselineRef.current = null;
              draftPreviewActiveRef.current = false;
              updateLastAssistantMessage('Applied the approved changes to your canvas.', false);
              setIsLoading(false);
              continue;
            }

            if (type === 'run.completed') {
              if (!draftPreviewActiveRef.current) {
                setAgentAwaitingApproval(false);
                setAgentDraftAfter(null);
                draftBaselineRef.current = null;
                draftPreviewActiveRef.current = false;
                updateLastAssistantMessage(evt.message || 'Done.', false);
              }
              setIsLoading(false);
              continue;
            }

            if (type === 'run.canceled') {
              if (draftPreviewActiveRef.current) {
                rollbackDraftPreview('Canceled. No changes applied.');
              }
              updateLastAssistantMessage('Canceled.', false);
              setIsLoading(false);
              continue;
            }

            if (type === 'run.error') {
              if (draftPreviewActiveRef.current) {
                rollbackDraftPreview('Run failed. No changes applied.');
              }
              updateLastAssistantMessage(evt.message || 'An error occurred.', false);
              setIsLoading(false);
              continue;
            }
          } catch (e) {
            console.error('Failed to parse SSE event:', e);
          }
        }
      }
    } catch (error: any) {
      const name = (error as any)?.name;
      const msg = (error as any)?.message as string | undefined;
      if (name === 'AbortError' || (typeof msg === 'string' && msg.toLowerCase().includes('bodystreambuffer was aborted'))) {
        // expected cancellation (reject/cancel)
        updateLastAssistantMessage('Canceled.', false);
        return;
      }
      const errorMessage = error?.message || 'Unknown error occurred';
      updateLastAssistantMessage(`Sorry, I encountered an error: ${errorMessage}. Please try again.`, false);
    } finally {
      setIsLoading(false);
    }
  };

  // Helper functions for recommendations
  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'performance': return <Zap className="w-4 h-4" />;
      case 'security': return <Shield className="w-4 h-4" />;
      case 'cost': return <DollarSign className="w-4 h-4" />;
      case 'reliability': return <TrendingUp className="w-4 h-4" />;
      default: return <Sparkles className="w-4 h-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'performance': return 'text-purple-600 bg-purple-100';
      case 'security': return 'text-red-600 bg-red-100';
      case 'cost': return 'text-green-600 bg-green-100';
      case 'reliability': return 'text-blue-600 bg-blue-100';
      default: return 'text-slate-600 bg-slate-100';
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
      default: return 'text-slate-600 bg-slate-50 border-slate-200';
    }
  };

  // Fetch recommendations from API
  const fetchRecommendations = async () => {
    setIsLoading(true);
    committedBaselineRef.current = JSON.parse(JSON.stringify({
      shapes: currentArchitecture.shapes,
      connections: currentArchitecture.connections,
    }));

    try {
      const serviceNames = currentArchitecture.shapes
        .filter(s => s.type === 'cloud-icon' && s.cloudIcon)
        .map(s => s.cloudIcon?.name || s.text || 'Unknown');

      const requestBody = {
        user_email: 'designer@mistio.io',
        architecture_id: 'canvas-temp',
        project_description: 'Cloud architecture design',
        canvas_data: {
          shapes: currentArchitecture.shapes,
          connections: currentArchitecture.connections,
          service_names: serviceNames
        }
      };

      const res = await fetch(`${API_BASE_URL}/api/architecture/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      const data = await res.json();

      if (data.success && data.recommendations) {
        setRecommendations(data.recommendations);
        setShowRecommendations(true);
        setRecommendNotice(`I found ${data.recommendations.length} recommendations for your architecture.`);
      } else {
        setRecommendNotice(
          data.needs_description
            ? 'Please add more services to your canvas so I can analyze your architecture.'
            : 'No recommendations were generated.'
        );
      }
    } catch (error) {
      console.error('Failed to fetch recommendations:', error);
      setRecommendNotice('I encountered an error analyzing your architecture. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Apply a recommendation
  const handleApplyRecommendation = async (rec: Recommendation) => {
    setApplyingRec(rec.id);

    // Save state BEFORE applying (for undo)
    setChangeStack(prev => [...prev, {
      recId: rec.id,
      recTitle: rec.title,
      beforeShapes: JSON.parse(JSON.stringify(currentArchitecture.shapes)),
      beforeConnections: JSON.parse(JSON.stringify(currentArchitecture.connections)),
    }]);

    try {
      const requestBody = {
        user_email: 'designer@mistio.io',
        architecture_id: 'canvas-temp',
        recommendation_id: rec.id,
        action_type: rec.action_type || 'add',
        services_to_add: rec.services_to_add,
        services_to_remove: rec.services_to_remove,
        services_to_replace: rec.services_to_replace,
        connections_to_add: rec.connections_to_add,
        connections_to_remove: rec.connections_to_remove,
        canvas_data: {
          shapes: currentArchitecture.shapes,
          connections: currentArchitecture.connections
        }
      };

      const res = await fetch(`${API_BASE_URL}/api/architecture/apply-recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      const data = await res.json();

      if (data.success) {
        if (data.updated_shapes) {
          onArchitectureUpdate(data.updated_shapes, data.updated_connections || currentArchitecture.connections);
        }
        setHasChanges(true);
        setAppliedRecs(prev => new Set([...prev, rec.id]));
        setSelectedRec(null);
      } else {
        alert(`Failed to apply: ${data.message}`);
      }
    } catch (error) {
      console.error('Failed to apply recommendation:', error);
      alert('Failed to apply recommendation');
    } finally {
      setApplyingRec(null);
    }
  };

  // Revert all changes
  const handleRevert = () => {
    if (!committedBaselineRef.current) {
      pushAssistantNotice('Nothing to revert yet.');
      return;
    }
    try {
      onArchitectureUpdate(
        JSON.parse(JSON.stringify(committedBaselineRef.current.shapes)),
        JSON.parse(JSON.stringify(committedBaselineRef.current.connections))
      );
    } catch (e) {
      pushAssistantNotice(`Failed to revert: ${(e as any)?.message || 'Unknown error'}`);
      return;
    }
    setHasChanges(false);
    setAppliedRecs(new Set());
  };

  // Submit changes (just close the panel, changes are already applied)
  const handleSubmit = () => {
    setHasChanges(false);
    committedBaselineRef.current = null;
    onClose();
  };

  // Generate session ID
  useEffect(() => {
    if (!sessionId) {
      const newSessionId = `designer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      setSessionId(newSessionId);
    }
  }, [sessionId]);

  // Handle analyze requests from toolbar
  useEffect(() => {
    if (analyzeRequest && !isLoading && isOpen) {

      const prompts = {
        validate: "Analyze and validate my current architecture. Check for security issues, missing components, and best practices.",
        suggestions: "Give me smart suggestions to improve this architecture. What services am I missing?",
        score: "Score my architecture on security, scalability, reliability, and cost efficiency. Give me a grade."
      };

      setInputValue(prompts[analyzeRequest]);
      // Trigger send after a short delay to allow UI to update
      setTimeout(() => {
        const input = prompts[analyzeRequest];
        if (input) {
          setInputValue('');
          setIsLoading(true);

          // Call the API
          sendAnalysisMessage(input);
        }
      }, 100);

      onAnalyzeComplete?.();
    }
  }, [analyzeRequest]);

  const sendAnalysisMessage = async (message: string) => {
    try {
      await startAgentRun(message);
    } catch (error) {
      console.error('Diana analysis error:', error);
      if (selectedMode === 'validate') {
        setValidateNotice('I encountered an error analyzing your architecture. Please try again.');
      }
      if (selectedMode === 'recommendations') {
        setRecommendNotice('I encountered an error analyzing your architecture. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (typeof overrideText === 'string' ? overrideText : inputValue).trim();
    if (!text || isLoading || (studio && agentAwaitingApproval)) return;

    const lowerInput = text.toLowerCase();

    // Quick validation detection in chat
    if (
      !studio && (lowerInput.includes('validate') ||
      lowerInput.includes('check my') ||
      lowerInput.includes('score') ||
      lowerInput.includes('how good') ||
      lowerInput.includes('analyze') ||
      lowerInput.includes('review my'))
    ) {
      // Suggest switching to Validate tab
      setChatMessages(prev => [...prev,
      { role: 'user', content: text, timestamp: new Date() },
      {
        role: 'assistant',
        content: "It sounds like you want to validate your architecture! Would you like to use the **Validate** tab for a comprehensive analysis with scoring?\n\nThe Validate tab will:\n• Analyze your architecture against best practices\n• Score it across security, reliability, cost, and performance\n• Identify issues and suggest improvements\n\nClick the **Validate** button above to get started!",
        timestamp: new Date()
      }
      ]);
      setInputValue('');
      return;
    }

    const userMessage: Message = {
      role: 'user',
      content: text,
      timestamp: new Date()
    };

    const assistantPlaceholder: Message = {
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true
    };

    setChatMessages(prev => [...prev, userMessage, assistantPlaceholder]);
    setInputValue('');
    setIsLoading(true);

    try {
      // Pure "remove/delete <service>" requests are handled deterministically:
      // surgically drop the matched node(s) + their edges, leaving everything
      // else untouched. This avoids the LLM regenerating / re-laying-out the
      // whole diagram.
      const removal = detectRemoveTargets(userMessage.content, currentArchitecture.shapes);
      if (!studio && removal.ids.length > 0) {
        applyDeterministicRemoval(removal.ids, removal.labels);
        return;
      }

      // Presales behavior: only design/modify intents propose architecture.
      // Greetings and questions get a real conversational answer.
      if (removal.ids.length > 0 || detectDesignIntent(userMessage.content)) {
        await startAgentRun(userMessage.content);
      } else {
        await startChatConversation(userMessage.content);
      }

    } catch (error: any) {
      console.error('Error sending message to Diana:', error);
      const errorMessage = error?.message || 'Unknown error occurred';
      setChatMessages(prev => {
        const updated = [...prev];
        const lastIndex = updated.length - 1;
        const last = updated[lastIndex];
        if (last && last.role === 'assistant') {
          updated[lastIndex] = {
            ...last,
            content: `Sorry, I encountered an error: ${errorMessage}. Please try again.`,
            isStreaming: false
          };
        }
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Mode selection for Diana
  const [selectedMode, setSelectedMode] = useState<'chat' | 'validate' | 'recommendations' | null>(null);
  const studioPrompt = studio?.prompt;
  const studioReview = studio?.review;
  useEffect(() => {
    if (!studioPrompt) return;
    setSelectedMode('chat');
    if (studioPrompt.text) setInputValue(studioPrompt.text);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [studioPrompt]);

  useEffect(() => {
    if (!studioReview) return;
    setSelectedMode('validate');
    setValidateNotice(null);
    setShowValidationForm(true);
  }, [studioReview]);

  // Track validation history when score is updated (must be after selectedMode declaration)
  useEffect(() => {
    if (agentScore && selectedMode === 'validate' && !isLoading) {
      setValidationHistory(prev => {
        const lastEntry = prev[prev.length - 1];
        if (lastEntry && lastEntry.score.overall === agentScore.overall) {
          return prev;
        }
        return [...prev, {
          timestamp: new Date(),
          score: agentScore,
          findingsCount: agentFindings.length,
          servicesCount: currentArchitecture.shapes.filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon).length,
        }];
      });
    }
  }, [agentScore, selectedMode, isLoading, agentFindings.length, currentArchitecture.shapes]);

  // Show "Go to Recommendations" prompt after validation finds issues
  useEffect(() => {
    if (recommendations.length > 0 && selectedMode === 'validate' && !isLoading) {
      setShowGoToRecommendations(true);
    }
  }, [recommendations.length, selectedMode, isLoading]);

  // Undo last recommendation
  const handleUndoLast = () => {
    if (changeStack.length === 0) return;

    const last = changeStack[changeStack.length - 1];
    if (!last) return;

    onArchitectureUpdate(last.beforeShapes, last.beforeConnections);
    setAppliedRecs(prev => {
      const next = new Set(prev);
      next.delete(last.recId);
      return next;
    });
    setChangeStack(prev => prev.slice(0, -1));
    if (changeStack.length === 1) {
      setHasChanges(false);
    }
  };

  // Apply all remaining recommendations
  const handleApplyAll = async () => {
    const remaining = sortedRecommendations.filter(r => !appliedRecs.has(r.id));
    for (const rec of remaining) {
      await handleApplyRecommendation(rec);
    }
  };

  const handleModeSelect = (mode: 'chat' | 'validate' | 'recommendations') => {
    setSelectedMode(mode);
    setShowRecommendations(false);
    setSelectedRec(null);

    if (mode === 'validate') {
      // Show validation form instead of immediately sending
      setValidateNotice(null);
      setShowValidationForm(true);
      return;
    } else if (mode === 'recommendations') {
      setRecommendNotice(null);
      fetchRecommendations();
    }
    // For 'chat' mode, just show the input - user types their own message
  };

  // Extract services from current architecture
  const getArchitectureServices = () => {
    return currentArchitecture.shapes
      .filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon || s.serviceKey)
      .map((s: any) => s.cloudIcon?.name || s.serviceKey || s.label || '')
      .filter(Boolean);
  };

  // Enhanced World Model integration - GraphRAG queries
  const getWorldModelContext = async (purpose: string, services: string[]) => {
    const contexts: string[] = [];

    try {
      // 1. Get world state with graph traversal
      const worldStateRes = await fetch(`${API_BASE_URL}/api/worldmodel/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({
          query: purpose || 'cloud architecture validation',
          max_entities: 30,
        }),
      });
      if (worldStateRes.ok) {
        const worldState = await worldStateRes.json();
        if (worldState.entities?.length > 0) {
          contexts.push(`## Knowledge Graph Entities:\n${worldState.entities.map((e: any) =>
            `- ${e.name} (${e.type})${e.properties?.description ? ': ' + e.properties.description : ''}`
          ).join('\n')}`);
        }
        if (worldState.edges?.length > 0) {
          contexts.push(`## Relationships:\n${worldState.edges.slice(0, 15).map((e: any) =>
            `- ${e.from_id} --[${e.type}]--> ${e.to_id}`
          ).join('\n')}`);
        }
      }

      // 2. Try to get reference architectures for pattern matching
      try {
        const refArchRes = await fetch(`${API_BASE_URL}/api/graphrag/query`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          credentials: 'include',
          body: JSON.stringify({
            query: `reference architecture patterns for ${purpose}`,
            max_results: 5,
          }),
        });
        if (refArchRes.ok) {
          const refArch = await refArchRes.json();
          if (refArch.results?.length > 0) {
            contexts.push(`## Reference Patterns:\n${refArch.results.map((r: any) =>
              `- ${r.title || r.name}: ${r.content?.slice(0, 200) || r.description || ''}`
            ).join('\n')}`);
          }
        }
      } catch { /* GraphRAG query endpoint may not exist */ }

      // 3. Try to get best practices for services used
      if (services.length > 0) {
        try {
          const practicesRes = await fetch(`${API_BASE_URL}/api/graphrag/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            credentials: 'include',
            body: JSON.stringify({
              query: `best practices security reliability for ${services.slice(0, 5).join(' ')}`,
              max_results: 5,
            }),
          });
          if (practicesRes.ok) {
            const practices = await practicesRes.json();
            if (practices.results?.length > 0) {
              contexts.push(`## Best Practices:\n${practices.results.map((r: any) =>
                `- ${r.content?.slice(0, 300) || r.description || ''}`
              ).join('\n')}`);
            }
          }
        } catch { /* May not exist */ }
      }

      // 4. Check compliance requirements if selected
      const activeReqs = Object.entries(validationContext.requirements)
        .filter(([_, v]) => v)
        .map(([k]) => k);

      if (activeReqs.length > 0) {
        try {
          const complianceRes = await fetch(`${API_BASE_URL}/api/graphrag/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            credentials: 'include',
            body: JSON.stringify({
              query: `${activeReqs.join(' ')} requirements checklist cloud architecture`,
              max_results: 5,
            }),
          });
          if (complianceRes.ok) {
            const compliance = await complianceRes.json();
            if (compliance.results?.length > 0) {
              contexts.push(`## Compliance & Requirements:\n${compliance.results.map((r: any) =>
                `- ${r.content?.slice(0, 300) || ''}`
              ).join('\n')}`);
            }
          }
        } catch { /* May not exist */ }
      }

    } catch (e) {
      console.log('[Diana] World model enrichment failed:', e);
    }

    return contexts.join('\n\n');
  };

  // Pattern matching against known good architectures
  const compareToPatterns = async (services: string[], purpose: string) => {
    try {
      // Try the pattern match endpoint if it exists
      const res = await fetch(`${API_BASE_URL}/api/graphrag/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify({
          query: `architecture pattern for ${purpose} using ${services.slice(0, 5).join(' ')}`,
          max_results: 3,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.results?.length > 0) {
          return {
            patterns: data.results.map((r: any) => ({
              name: r.title || 'Reference Pattern',
              description: r.content?.slice(0, 200) || '',
              relevance: r.score || 0.5,
            })),
          };
        }
      }
    } catch (e) {
      console.log('[Diana] Pattern matching failed:', e);
    }
    return null;
  };

  // Run validation with enhanced world model integration
  const runValidation = async () => {
    const services = getArchitectureServices();

    // Check for empty canvas - cannot validate nothing
    const cloudServices = currentArchitecture.shapes.filter(
      (s: any) => s.type === 'cloud-icon' || s.cloudIcon || s.data?.serviceKey
    );
    if (cloudServices.length === 0) {
      setValidateNotice('⚠️ Your canvas is empty. Please add some services to your architecture before validating.');
      setShowValidationForm(false);
      return;
    }

    setShowValidationForm(false);
    setIsLoading(true);
    setValidationCount(prev => prev + 1);

    // Build context-aware validation prompt
    const contextParts = [];
    if (validationContext.purpose) {
      contextParts.push(`Purpose: ${validationContext.purpose}`);
    }
    if (validationContext.expectedUsers) {
      contextParts.push(`Expected scale: ${validationContext.expectedUsers} users over ${validationContext.scalePeriod}`);
    }
    const activeReqs = Object.entries(validationContext.requirements)
      .filter(([_, v]) => v)
      .map(([k]) => k.replace(/([A-Z])/g, ' $1').toLowerCase().trim());
    if (activeReqs.length > 0) {
      contextParts.push(`Key requirements: ${activeReqs.join(', ')}`);
    }
    if (validationContext.additionalNotes) {
      contextParts.push(`Additional context: ${validationContext.additionalNotes}`);
    }
    if (services.length > 0) {
      contextParts.push(`Current services: ${services.join(', ')}`);
    }

    const contextString = contextParts.length > 0
      ? `\n\nContext for validation:\n${contextParts.join('\n')}`
      : '';

    const validatePrompt = `Analyze and validate my current architecture for fitness-for-purpose.${contextString}

Please evaluate:
1. Does this architecture serve the stated purpose effectively?
2. Will it scale to meet future needs?
3. Are there security, reliability, or cost concerns?
4. What specific improvements would increase the architecture score?

Provide a detailed assessment with:
- Overall score (0-100) and grade (A/B/C/D/F)
- Category scores for: security, reliability, cost, performance
- Actionable recommendations organized by category`;

    setValidateNotice('Analyzing your architecture…');

    try {
      // Get enhanced world model context with GraphRAG
      let worldModelContext = '';
      try {
        worldModelContext = await getWorldModelContext(
          validationContext.purpose,
          services
        );
        if (worldModelContext) {
          worldModelContext = `\n\n--- KNOWLEDGE BASE CONTEXT ---\n${worldModelContext}`;
        }
      } catch (e) {
        console.log('[Diana] World model unavailable, continuing without it');
      }

      // Get pattern matching results
      let patternContext = '';
      try {
        const patterns = await compareToPatterns(services, validationContext.purpose);
        if (patterns && patterns.patterns && patterns.patterns.length > 0) {
          patternContext = `\n\n--- REFERENCE PATTERNS ---\n${patterns.patterns.map((p: any) =>
            `Pattern: ${p.name}\n${p.description}`
          ).join('\n\n')}`;
        }
      } catch (e) {
        console.log('[Diana] Pattern matching unavailable');
      }

      // Run the validation analysis with enriched context
      await sendAnalysisMessage(validatePrompt + worldModelContext + patternContext);

      // A5: surface structured lint findings (with one-click fixes) for the canvas.
      void fetchLint();

      // After analysis, show recommendations in tabbed view
      if (recommendations.length > 0) {
        setShowRecommendations(true);
      }
    } catch (e) {
      console.error('Validation error:', e);
      setValidateNotice('Validation failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle "All Good" - user is satisfied with architecture
  const handleAllGood = () => {
    setValidateNotice('Great! Your architecture has been validated. You can continue designing or close this panel.');
    setShowValidationForm(false);
    setSelectedMode(null);
    setShowRecommendations(false);
  };

  // Handle re-validate after applying recommendations
  const handleRevalidate = () => {
    setShowValidationForm(true);
    setShowRecommendations(false);
  };

  const draftConflicted = Boolean(studio && agentAwaitingApproval && draftBaselineRef.current &&
    JSON.stringify(draftBaselineRef.current) !== JSON.stringify(currentArchitecture));

  const studioActions = [
    { text: 'Estimate cost', action: () => setInputValue('What usage inputs and current prices do I need to estimate the cost of this architecture?') },
    { text: 'Review scope', action: () => setInputValue('Review the project scope and list the requirements we still need to confirm.') },
    { text: 'Explain service', action: () => setInputValue(studio?.selected
      ? 'Explain what ' + studio.selected.name + ' does in this architecture.'
      : 'Explain the role of each service on the canvas.') },
    { text: 'Check design', action: () => handleModeSelect('validate') },
  ];

  const quickActions = [
    {
      text: "Analyze my architecture",
      action: () => setInputValue("Please analyze my current architecture and provide recommendations for improvement.")
    },
    {
      text: "Add security best practices",
      action: () => setInputValue("What security components and practices should I add to this architecture?")
    },
    {
      text: "Optimize for cost",
      action: () => setInputValue("How can I optimize this architecture to reduce costs while maintaining performance?")
    },
    {
      text: "Check for missing components",
      action: () => setInputValue("Are there any essential components missing from my architecture?")
    }
  ];

  return (
    <>
      {/* Chat Panel - Left sidebar like Shapes/Cloud */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={studio ? false : { opacity: 0, y: -10 }}
            animate={studio ? false : { opacity: 1, y: 0 }}
            exit={{ x: -340, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className={studio
              ? "flex h-full min-h-0 flex-col overflow-hidden bg-white"
              : "fixed top-16 bottom-4 left-4 z-40 flex w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"}
          >
            {studio ? (
              <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-[#e1e5eb] px-3 py-1.5">
                <div>
                  <h2 className="text-xs font-semibold"><span aria-hidden className="text-[#b74017]">✦</span> Casper</h2>
                  <p className="hidden text-[11px] text-[#596375] lg:block">Project-aware assistant</p>
                </div>
                <div className="flex items-center gap-1">
                  {selectedMode === 'validate' ? (
                    <button type="button" className={studioButton} onClick={() => handleModeSelect('chat')}>Back to chat</button>
                  ) : (
                    <Link href={studio.historyHref} className={studioButton} title="Open previous Casper conversations" target="_blank" rel="noopener">History</Link>
                  )}
                </div>
              </div>
            ) : (
            <>
            {/* Header - Same style as Shapes/Cloud */}
            <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Casper AI</h3>
                <div className="flex items-center gap-1">
                  {/* Knowledge Graph / World Model Panel Button */}
                  <button
                    onClick={() => setShowGraphRAGPanel(true)}
                    className="rounded-lg p-1.5 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                    title="Knowledge Graph & World Model"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </button>
                  <button
                    onClick={onClose}
                    className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
                  >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Real-time Hint - Show when drawing */}
            {realtimeHint && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                className="mx-3 mt-2 p-2 bg-blue-50 border border-blue-200 rounded-lg"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-blue-700">{realtimeHint}</span>
                  <button
                    onClick={() => setRealtimeHint(null)}
                    className="text-blue-400 hover:text-blue-600 flex-shrink-0"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </motion.div>
            )}

            {/* Mode Switching Buttons - Always visible with badges */}
            <div className="flex gap-1 p-2 bg-white border-b border-slate-100">
              <button
                onClick={() => handleModeSelect('validate')}
                className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1 ${selectedMode === 'validate'
                    ? 'bg-green-100 text-green-700 border border-green-300'
                    : 'bg-slate-50 text-slate-600 hover:bg-green-50 hover:text-green-600 border border-slate-200'
                  }`}
              >
                <span>✓</span>
                <span>Validate</span>
                {agentScore && (
                  <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${(agentScore.overall ?? 0) >= 80 ? 'bg-green-500 text-white' :
                      (agentScore.overall ?? 0) >= 60 ? 'bg-amber-500 text-white' : 'bg-red-500 text-white'
                    }`}>
                    {Math.round(agentScore.overall ?? 0)}
                  </span>
                )}
            </button>
            <button
              onClick={() => handleModeSelect('recommendations')}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1 ${selectedMode === 'recommendations'
                  ? 'bg-amber-100 text-amber-700 border border-amber-300'
                  : 'bg-slate-50 text-slate-600 hover:bg-amber-50 hover:text-amber-600 border border-slate-200'
                }`}
            >
              <span>✨</span>
              <span>Recommend</span>
              {recommendations.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                  {recommendations.length - appliedRecs.size}
                </span>
              )}
            </button>
            <button
              onClick={() => handleModeSelect('chat')}
              className={`flex-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1 ${selectedMode === 'chat'
                  ? 'bg-blue-100 text-blue-700 border border-blue-300'
                  : 'bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-blue-600 border border-slate-200'
                }`}
            >
              <span>💬</span>
              <span>Chat</span>
            </button>
          </div>

            </>
            )}
            {/* ========== VALIDATE TAB CONTENT ========== */}
        {/* Validation is ONLY for scoring and analysis - NO canvas modifications */}
        {selectedMode === 'validate' && (
          <div className="flex-1 overflow-y-auto bg-gradient-to-b from-green-50 to-white no-scrollbar">
            {validateNotice && (
              <div className="mx-4 mt-3 rounded-xl border border-green-200 bg-green-50 p-3">
                <div className="text-xs font-medium text-green-800">{validateNotice}</div>
              </div>
            )}
            {/* Validation Form */}
            {showValidationForm ? (
              <div className="p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Target className="w-4 h-4 text-green-600" />
                  <h4 className="text-sm font-semibold text-green-800">
                    {validationCount > 0 ? 'Re-validate Architecture' : 'Validate Architecture'}
                  </h4>
                </div>

                <div className="space-y-3">
                  {/* Purpose */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      What is the purpose of this architecture?
                    </label>
                    <input
                      type="text"
                      value={validationContext.purpose}
                      onChange={(e) => setValidationContext(prev => ({ ...prev, purpose: e.target.value }))}
                      placeholder="e.g., E-commerce platform, Data pipeline, API gateway..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-300"
                    />
                  </div>

                  {/* Scale */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        <Users className="w-3 h-3 inline mr-1" />
                        Expected users/load
                      </label>
                      <input
                        type="text"
                        value={validationContext.expectedUsers}
                        onChange={(e) => setValidationContext(prev => ({ ...prev, expectedUsers: e.target.value }))}
                        placeholder="e.g., 10K, 1M"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        <Clock className="w-3 h-3 inline mr-1" />
                        Timeline
                      </label>
                      <select
                        value={validationContext.scalePeriod}
                        onChange={(e) => setValidationContext(prev => ({ ...prev, scalePeriod: e.target.value }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-300"
                      >
                        <option value="6 months">6 months</option>
                        <option value="1 year">1 year</option>
                        <option value="2 years">2 years</option>
                        <option value="5 years">5 years</option>
                      </select>
                    </div>
                  </div>

                  {/* Requirements checkboxes */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-2">
                      Key requirements (select all that apply)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'security', label: 'Security', icon: Shield },
                        { key: 'compliance', label: 'Compliance', icon: CheckCircle },
                        { key: 'highAvailability', label: 'High Availability', icon: Zap },
                        { key: 'costOptimization', label: 'Cost Optimization', icon: DollarSign },
                        { key: 'performance', label: 'Performance', icon: TrendingUp },
                      ].map(({ key, label, icon: Icon }) => (
                        <label
                          key={key}
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition-all text-xs ${validationContext.requirements[key as keyof typeof validationContext.requirements]
                              ? 'bg-green-100 border-green-300 text-green-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-green-200'
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={validationContext.requirements[key as keyof typeof validationContext.requirements]}
                            onChange={(e) => setValidationContext(prev => ({
                              ...prev,
                              requirements: { ...prev.requirements, [key]: e.target.checked }
                            }))}
                            className="sr-only"
                          />
                          <Icon className="w-3 h-3" />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Compliance Framework */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-2">
                      Compliance Framework (optional)
                    </label>
                    <div className="flex gap-2 flex-wrap">
                      {complianceFrameworks.map(f => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setSelectedCompliance(selectedCompliance === f.id ? null : f.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${selectedCompliance === f.id
                              ? 'bg-blue-100 border-blue-300 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-blue-200'
                            } border`}
                        >
                          {f.icon} {f.name}
                        </button>
                      ))}
                    </div>
                    {selectedCompliance && (
                      <p className="mt-1.5 text-[10px] text-blue-600">
                        Architecture will be validated against {complianceFrameworks.find(f => f.id === selectedCompliance)?.name} requirements
                      </p>
                    )}
                  </div>

                  {/* Additional notes */}
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Additional context (optional)
                    </label>
                    <textarea
                      value={validationContext.additionalNotes}
                      onChange={(e) => setValidationContext(prev => ({ ...prev, additionalNotes: e.target.value }))}
                      placeholder="Any specific concerns or requirements..."
                      rows={2}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-300 resize-none"
                    />
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        setShowValidationForm(false);
                        setSelectedMode(null);
                      }}
                      className="flex-1 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={runValidation}
                      disabled={isLoading}
                      className="flex-1 px-3 py-2 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Validating...
                        </>
                      ) : (
                        <>
                          <ChevronRight className="w-3 h-3" />
                          Run Validation
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Validation Results - Score, Findings, Impact (NO canvas changes) */
              <div className="p-4 space-y-3">
                {isLoading ? (
                  <div className="flex flex-col items-center justify-center py-8">
                    <Loader2 className="w-8 h-8 text-green-600 animate-spin mb-3" />
                    <p className="text-sm text-slate-600">Analyzing architecture...</p>
                  </div>
                ) : (
                  <>
                    {/* Score Card */}
                    {agentScore && (
                          <div className="rounded-xl border border-green-200 bg-white p-3">
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-sm font-semibold text-slate-800">Architecture Score</span>
                              <div className={`px-3 py-1 rounded-full text-lg font-bold ${
                                (agentScore.overall ?? 0) >= 80 ? 'text-green-600 bg-green-100' :
                                (agentScore.overall ?? 0) >= 60 ? 'text-amber-600 bg-amber-100' : 'text-red-600 bg-red-100'
                              }`}>
                                {(agentScore.overall ?? 0) >= 90 ? 'A' :
                                 (agentScore.overall ?? 0) >= 80 ? 'B' :
                                 (agentScore.overall ?? 0) >= 70 ? 'C' :
                                 (agentScore.overall ?? 0) >= 60 ? 'D' : 'F'}
                              </div>
                            </div>
                            <div className="mb-3">
                              <div className="flex justify-between text-xs mb-1">
                                <span className="text-slate-600">Overall</span>
                                <span className="font-semibold">{agentScore.overall ?? 0}/100</span>
                              </div>
                              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    (agentScore.overall ?? 0) >= 80 ? 'bg-green-500' :
                                    (agentScore.overall ?? 0) >= 60 ? 'bg-amber-500' : 'bg-red-500'
                                  }`}
                                  style={{ width: `${agentScore.overall ?? 0}%` }}
                                />
                              </div>
                            </div>
                            <div className="space-y-2">
                              {['security', 'reliability', 'cost', 'performance'].map(cat => {
                                const value = agentScore.categories?.[cat] ?? 0;
                                return (
                                  <div key={cat}>
                                    <div className="flex justify-between text-[11px] mb-1">
                                      <span className="text-slate-600 capitalize">{cat}</span>
                                      <span className="font-medium">{value}/100</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                      <div 
                                        className={`h-full rounded-full ${
                                          value >= 80 ? 'bg-green-500' : value >= 60 ? 'bg-amber-500' : 'bg-red-500'
                                        }`}
                                        style={{ width: `${value}%` }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Confidence band + the signals that drove the score */}
                            <DianaConfidence
                              confidence={agentScore.confidence}
                              drivers={agentScore.drivers}
                            />

                            {/* A5: inline lint findings with one-click autofix */}
                            <ArchitectureLint
                              items={lintItems}
                              loading={lintLoading}
                              onApplyFix={handleApplyLintFix}
                              appliedIds={appliedFixIds}
                            />
                          </div>
                        )}

                {/* Score Trend - Show improvement over time */}
                {validationHistory.length > 1 && (
                  <div className="mt-3 p-3 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200">
                    <div className="text-xs font-medium text-green-700 mb-2">Score Trend</div>
                    <div className="flex items-center gap-3">
                      <div className="text-center">
                        <span className="text-lg font-bold text-slate-400">
                          {validationHistory[validationHistory.length - 2]?.score?.overall ?? 0}
                        </span>
                        <div className="text-[10px] text-slate-500">Previous</div>
                      </div>
                      <div className="flex-shrink-0">
                        <svg className="w-5 h-5 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                        </svg>
                      </div>
                      <div className="text-center">
                        <span className="text-lg font-bold text-green-600">
                          {agentScore?.overall ?? 0}
                        </span>
                        <div className="text-[10px] text-slate-500">Current</div>
                      </div>
                      {(() => {
                        const diff = (agentScore?.overall ?? 0) - (validationHistory[validationHistory.length - 2]?.score?.overall ?? 0);
                        return diff !== 0 && (
                          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${diff > 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                            }`}>
                            {diff > 0 ? '+' : ''}{diff}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {/* Findings */}
                {agentFindings.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="text-xs font-medium text-slate-700 mb-2">Findings</div>
                    <div className="space-y-2">
                      {agentFindings.map(f => (
                        <div key={f.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-semibold text-slate-800 truncate">{f.title}</div>
                            <span className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium capitalize border ${getSeverityColor(f.severity)}`}>{f.severity}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-600">{f.description}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Failure Simulation */}
                {currentArchitecture.shapes.filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon).length > 0 && (
                  <div className="rounded-xl border border-red-100 bg-red-50/50 p-3">
                    <div className="text-xs font-medium text-red-800 mb-2">🔴 Failure Simulation</div>
                    <p className="text-[10px] text-red-600 mb-2">What happens if a service goes down?</p>
                    <div className="flex flex-wrap gap-1.5">
                      {currentArchitecture.shapes
                        .filter((s: any) => s.type === 'cloud-icon' || s.cloudIcon)
                        .slice(0, 6)
                        .map((s: any) => (
                          <button
                            key={s.id}
                            onClick={() => simulateFailure(s.cloudIcon?.name || s.label || 'Service', s.id)}
                            className={`px-2 py-1 rounded text-[10px] font-medium transition-all ${failureSimulation?.serviceId === s.id
                                ? 'bg-red-500 text-white'
                                : 'bg-white border border-red-200 text-red-700 hover:bg-red-100'
                              }`}
                          >
                            {(s.cloudIcon?.name || s.label || 'Service').substring(0, 15)}
                          </button>
                        ))}
                    </div>

                    {/* Failure Impact Display */}
                    {failureSimulation && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-3 p-2.5 bg-red-100 border border-red-200 rounded-lg"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-medium text-red-800">
                            If {failureSimulation.service} fails:
                          </span>
                          <button
                            onClick={() => setFailureSimulation(null)}
                            className="text-red-400 hover:text-red-600"
                          >
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                        <ul className="space-y-1">
                          {failureSimulation.impacts.map((impact, i) => (
                            <li key={i} className="text-[11px] text-red-700 flex items-start gap-1.5">
                              <span className="text-red-400 mt-0.5">•</span>
                              <span>{impact}</span>
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </div>
                )}

                {/* Smart Navigation Prompt - Go to Recommendations */}
                {showGoToRecommendations && recommendations.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-3"
                  >
                    <div className="text-xs font-medium text-amber-800 mb-2">
                      {recommendations.length} Improvement(s) Available
                    </div>
                    <p className="text-[11px] text-amber-700 mb-2">
                      Found {agentFindings.length} issues. Want to see recommendations?
                    </p>
                    <button
                      onClick={() => {
                        setSelectedMode('recommendations');
                        setShowGoToRecommendations(false);
                      }}
                      className="w-full px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      View Recommendations →
                    </button>
                  </motion.div>
                )}

                {/* Re-validate button */}
                <div className="flex gap-2 pt-2">
                  {validationCount > 0 && (
                    <button
                      onClick={handleAllGood}
                      className="flex-1 px-3 py-2 bg-green-100 border border-green-300 text-green-700 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-green-200 transition-colors"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      All Good
                    </button>
                  )}
                  <button
                    onClick={handleRevalidate}
                    className="flex-1 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Re-validate
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
            )}

      {/* ========== RECOMMEND TAB CONTENT ========== */}
      {/* Recommendations: Preview on canvas, accept/reject flow */}
      {selectedMode === 'recommendations' && (
        <div className="flex-1 overflow-y-auto bg-gradient-to-b from-amber-50 to-white no-scrollbar">
          <div className="p-4">
            {recommendNotice && (
              <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="text-xs font-medium text-amber-800">{recommendNotice}</div>
              </div>
            )}
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <h4 className="text-sm font-semibold text-amber-800">Architecture Recommendations</h4>
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-8">
                <Loader2 className="w-8 h-8 text-amber-600 animate-spin mb-3" />
                <p className="text-sm text-slate-600">Loading recommendations...</p>
              </div>
            ) : recommendations.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-sm text-slate-600 mb-3">No recommendations yet.</p>
                <p className="text-xs text-slate-500">Run a validation first to get improvement suggestions.</p>
                <button
                  onClick={() => handleModeSelect('validate')}
                  className="mt-3 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-medium"
                >
                  Go to Validate
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {sortedRecommendations.map(rec => {
                  const isApplied = appliedRecs.has(rec.id);
                  const isApplying = applyingRec === rec.id;
                  const isSelected = selectedRec?.id === rec.id;

                  return (
                    <motion.div
                      key={rec.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-all ${isApplied
                          ? 'bg-green-50 border-green-200'
                          : isSelected
                            ? 'bg-amber-50 border-amber-300 shadow-md'
                            : 'bg-white border-slate-200 hover:border-amber-200 hover:shadow-sm'
                        }`}
                      onClick={() => {
                        if (!isApplied) {
                          setSelectedRec(isSelected ? null : rec);
                        }
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${getCategoryColor(rec.category)}`}>
                          {getCategoryIcon(rec.category)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-medium text-slate-900 text-xs truncate">{rec.title}</h4>
                            {isApplied && <CheckCircle className="w-3 h-3 text-green-600 flex-shrink-0" />}
                          </div>
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium capitalize border mt-1 ${getSeverityColor(rec.severity)}`}>
                            {rec.severity}
                          </span>
                        </div>
                      </div>

                      {/* Expanded details when selected - PREVIEW and APPLY */}
                      {isSelected && !isApplied && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="mt-2 pt-2 border-t border-amber-200"
                        >
                          <p className="text-xs text-slate-600 mb-2">{rec.description}</p>

                          {rec.services_to_add && rec.services_to_add.length > 0 && (
                            <div className="flex flex-wrap gap-1 mb-2">
                              {rec.services_to_add.map(svc => (
                                <span key={svc} className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px]">
                                  + {svc.replace(/_/g, ' ')}
                                </span>
                              ))}
                            </div>
                          )}
                          {rec.services_to_remove && rec.services_to_remove.length > 0 && (
                            <div className="flex flex-wrap gap-1 mb-2">
                              {rec.services_to_remove.map(svc => (
                                <span key={svc} className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px]">
                                  − {svc.replace(/_/g, ' ')}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Impact summary (qualitative — re-validate for an updated score) */}
                          <div className="p-2 bg-green-50 rounded-lg mb-2">
                            <div className="text-[10px] text-green-700 font-medium">Expected Impact</div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs font-bold text-green-600 capitalize">
                                {rec.severity} impact · {rec.category}
                              </span>
                              <span className="text-[10px] text-green-600">
                                Re-validate after applying to see the updated score
                              </span>
                            </div>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRec(null);
                              }}
                              className="flex-1 px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleApplyRecommendation(rec);
                              }}
                              disabled={isApplying}
                              className="flex-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                              {isApplying ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  Applying...
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3" />
                                  Apply to Canvas
                                </>
                              )}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Apply All button - Show when there are unapplied recommendations */}
          {recommendations.length > 0 && appliedRecs.size < recommendations.length && (
            <div className="p-3 bg-white border-t border-slate-100">
              <button
                onClick={handleApplyAll}
                disabled={isLoading}
                className="w-full px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                Apply All ({recommendations.length - appliedRecs.size} remaining)
              </button>
            </div>
          )}

          {/* Applied recommendations footer with undo */}
          {appliedRecs.size > 0 && (
            <div className="p-3 bg-amber-50 border-t border-amber-200">
              {/* Undo last action */}
              {changeStack.length > 0 && (
                <button
                  onClick={handleUndoLast}
                  className="w-full mb-2 px-3 py-1.5 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Undo: {changeStack[changeStack.length - 1]?.recTitle}
                </button>
              )}
              <div className="flex gap-2">
                <button
                  onClick={handleRevert}
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Revert All
                </button>
                <button
                  onClick={handleSubmit}
                  className="flex-1 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Save className="w-3 h-3" />
                  Keep Changes
                </button>
              </div>
              <p className="text-[10px] text-amber-700 text-center mt-1.5">
                {appliedRecs.size} recommendation(s) applied to canvas
              </p>
            </div>
          )}
        </div>
      )}

      {/* ========== CHAT TAB CONTENT ========== */}
      {/* Chat: General questions, designing, clarifications */}
      {(selectedMode === 'chat' || selectedMode === null) && (
        <div role={studio ? 'log' : undefined} aria-label={studio ? 'Conversation messages' : undefined} className={studio ? "min-h-0 flex-1 overflow-y-auto px-3 py-4" : "flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 no-scrollbar"}>
          <div className={studio ? "mx-auto max-w-[46rem] space-y-4" : "space-y-3"}>
          {chatMessages.map((message, index) => (
            <motion.div
              key={index}
              initial={studio ? false : { opacity: 0, y: 10 }}
              animate={studio ? false : { opacity: 1, y: 0 }}
              transition={{ delay: studio ? 0 : index * 0.05 }}
              className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {!studio && message.role === 'assistant' && (
                <div className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0">
                  <Image src="/Diana.png" alt="Casper" width={28} height={28} className="w-full h-full object-cover" />
                </div>
              )}
              <div className={studio
                ? (message.role === 'user' ? 'max-w-[94%] rounded-t-lg rounded-bl-lg bg-[#eef0f3] px-3 py-2 text-[#252b34]' : 'w-full text-[#252b34]')
                : `max-w-[80%] rounded-2xl px-3 py-2 ${message.role === 'user' ? 'bg-slate-800 text-white' : 'bg-white text-slate-700 shadow-sm'}`}>
              {studio && message.role === 'assistant' && <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-[#a43610] uppercase">Casper</p>}
              {message.isStreaming ? (
                message.content ? (
                  <div className={studio ? "whitespace-pre-wrap break-words text-[13px] leading-relaxed" : "whitespace-pre-wrap text-sm"}>{message.content}</div>
                ) : (
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                )
              ) : (
                <div className={studio ? "whitespace-pre-wrap break-words text-[13px] leading-relaxed" : "whitespace-pre-wrap text-sm"}>{message.content}</div>
              )}
            </div>
                </motion.div>
      ))}
      {/* Draft Preview - for Chat mode when Diana proposes changes */}
      {agentAwaitingApproval && agentDraftAfter && (studio ? (
        <div className="rounded-lg border border-[#efb8a4] bg-[#fdf7f3] p-3 text-xs">
          <h3 className="font-semibold">Proposed architecture change</h3>
          <p className="my-1.5 text-[#596375]">{agentDraftAfter.shapes.length} components · {agentDraftAfter.connections.length} connections in the proposed design</p>
          {draftConflicted && <p className="mt-2 text-[#9c3210]">The canvas changed. Reject this proposal and ask Casper for a new one.</p>}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className={studioButton} disabled={draftConflicted} onClick={() => {
              const draft = layoutDianaDraft(
                JSON.parse(JSON.stringify(agentDraftAfter.shapes)),
                JSON.parse(JSON.stringify(agentDraftAfter.connections)),
              );
              onPreviewUpdate?.(draft.shapes, draft.connections);
              studio.onShowPreview();
            }}>Preview on canvas</button>
            <button type="button" className={studioPrimaryButton} disabled={draftConflicted} onClick={() => void sendControl('approve')}>Apply change</button>
            <button type="button" className={studioButton} onClick={() => void sendControl('reject')}>Reject</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2">
          <div className="text-xs font-medium text-amber-800">Draft preview ready</div>
          <div className="mt-1 text-[11px] text-amber-700">
            Proposed canvas state:
            <span className="ml-1 font-semibold">{agentDraftAfter.shapes?.length ?? 0}</span>
            <span className="ml-1">shapes,</span>
            <span className="ml-1 font-semibold">{agentDraftAfter.connections?.length ?? 0}</span>
            <span className="ml-1">connections</span>
          </div>
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => sendControl('reject')}
              className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors"
            >
              Reject
            </button>
            <button
              onClick={() => sendControl('cancel')}
              className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => sendControl('approve')}
              className="flex-1 rounded-lg bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700 transition-colors"
            >
              Approve & Apply
            </button>
          </div>
        </div>
      ))}
          <div ref={messagesEndRef} />
          </div>
        </div>
      )}

      {/* Quick Actions - Show for chat mode when only initial message */}
      {!studio && (selectedMode === 'chat' || selectedMode === null) && chatMessages.length === 1 && (
        <div className="px-4 py-3 bg-white">
          <div className="space-y-1">
            {quickActions.map((action, index) => (
              <button
                key={index}
                onClick={action.action}
                className="w-full text-left px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                {action.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input - Only show for Chat mode */}
      {(selectedMode === 'chat' || selectedMode === null) && (
        <div className={studio ? "mx-auto w-full max-w-[46rem] shrink-0 border-t border-[#e1e5eb] bg-white p-2.5" : "p-3 bg-white border-t border-slate-100"}>
          {studio && <div className="mb-2 hidden flex-wrap gap-1 sm:flex">
            {studioActions.map((action) => (
              <button type="button" key={action.text} onClick={() => {
                action.action();
                if (action.text !== 'Check design') inputRef.current?.focus();
              }} className={studioButton + ' min-h-6 px-2 py-0.5 text-[10px]'}>{action.text}</button>
            ))}
          </div>}
          <div className={studio ? "flex items-end gap-2 rounded-lg border border-[#dce0e6] p-1.5" : "flex gap-2 items-end"}>
            <textarea
              ref={inputRef as any}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (inputValue.trim() && !isLoading) {
                    sendMessage();
                  }
                }
              }}
              aria-label="Message Casper"
              placeholder={studio ? "Ask a question or request an architecture change…" : "Ask Casper..."}
              className={studio ? "min-w-0 flex-1 resize-none rounded-md bg-white px-1.5 py-1.5 text-xs leading-relaxed focus:outline-none" : "flex-1 bg-slate-100 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-300 resize-none"}
              disabled={isLoading || Boolean(studio && agentAwaitingApproval)}
              rows={studio ? 2 : 1}
            />
            <button
              onClick={() => sendMessage()}
              aria-label="Send message"
              disabled={!inputValue.trim() || isLoading || Boolean(studio && agentAwaitingApproval)}
              className={studio ? studioPrimaryButton : "w-9 h-9 bg-slate-800 hover:bg-slate-900 text-white rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"}
            >
              {studio ? 'Send ↑' : <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2 21l21-9L2 3v7l15 2-15 2v7z" />
              </svg>}
            </button>
          </div>
          {studio && <p className="mt-1 truncate px-0.5 text-[10px] text-[#596375]">{studio.selected ? 'Project + ' + studio.selected.name : 'Project context'}</p>}
        </div>
      )}
    </motion.div>
  )}
</AnimatePresence>

      {/* GraphRAG + World Model Panel */}
      <DianaGraphRAGPanel
        isOpen={showGraphRAGPanel}
        onClose={() => setShowGraphRAGPanel(false)}
        platform={platform as 'custom_platform' | 'enterprise_platform'}
      />
    </>
  );
}