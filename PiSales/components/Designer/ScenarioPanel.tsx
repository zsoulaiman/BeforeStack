"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";

// ── Types ──────────────────────────────────────────────────────────────────────
interface Scenario {
  id: string;
  title: string;
  description: string;
  isFailure?: boolean;
}

interface DetectedCapability {
  name: string;
  services: string[];
  category: string;
  provider: "gcp" | "aws" | "azure";
}

interface ArchitectureSpec {
  nodes: {
    id: string;
    service: string;
    label: string;
    provider: "gcp" | "aws" | "azure";
    category: string;
    tier: string;
  }[];
  edges: {
    from: string;
    to: string;
    label: string;
    style: "solid" | "dashed";
  }[];
  capabilities: DetectedCapability[];
  flowSteps: {
    scenarioId: string;
    steps: { nodeId: string; label: string; durationMs: number }[];
  }[];
}

interface Shape {
  id: string;
  type: "cloud-icon" | "rectangle" | "circle" | "text" | "sticky" | "arrow" | "line" | "pen";
  specificShapeId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textDecoration?: "none" | "underline";
  textAlign?: "left" | "center" | "right";
  borderColor?: string;
  borderWidth?: number;
  fillOpacity?: number;
  cloudIcon?: {
    provider: "aws" | "azure" | "gcp" | "external";
    name: string;
    path: string;
    category?: string;
  };
}

interface Connection {
  id: string;
  from: string;
  to: string;
  fromPoint?: string;
  toPoint?: string;
  label?: string;
  type: "line" | "arrow" | "elbow" | "curved" | "curve";
  style: "solid" | "dashed" | "dotted" | string;
  color: string;
  width?: number;
  endMarker?: string;
  animated?: boolean;
}

// ── Icon path resolver (mirrors designer page logic) ─────────────────────────
const GCP_KEY_MAP: Record<string, string> = {
  compute_engine: "compute_engine", cloud_run: "cloud_run", gke: "google_kubernetes_engine",
  cloud_functions: "cloud_functions", cloud_storage: "cloud_storage", cloud_sql: "cloud_sql_mysql",
  cloud_sql_mysql: "cloud_sql_mysql", cloud_sql_postgres: "cloud_sql_postgres",
  bigquery: "bigquery", pubsub: "pubsub", cloud_cdn: "cloud_cdn",
  cloud_load_balancing: "cloud_load_balancing", cloud_armor: "cloud_armor",
  cloud_dns: "cloud_dns", memorystore: "memorystore", firestore: "firestore",
  cloud_spanner: "cloud_spanner", dataflow: "dataflow", vertex_ai: "vertex_ai",
  cloud_natural_language_api: "cloud_natural_language_api", apigee: "apigee",
  cloud_tasks: "cloud_tasks", cloud_scheduler: "cloud_scheduler",
  artifact_registry: "artifact_registry", secret_manager: "secret_manager",
  cloud_monitoring: "cloud_monitoring", cloud_logging: "cloud_logging",
  identity_platform: "identity_platform", cloud_iam: "cloud_iam",
  virtual_private_cloud: "virtual_private_cloud", cloud_nat: "cloud_nat",
  cloud_vpn: "cloud_vpn",
};

const AWS_KEY_MAP: Record<string, string> = {
  EC2: "EC2", Lambda: "Lambda", ECS: "Elastic-Container-Service",
  EKS: "Elastic-Kubernetes-Service", Fargate: "Fargate", S3: "Simple-Storage-Service",
  RDS: "RDS", DynamoDB: "DynamoDB", Aurora: "Aurora", ElastiCache: "ElastiCache",
  CloudFront: "CloudFront", "Route-53": "Route-53", "API-Gateway": "API-Gateway",
  SQS: "Simple-Queue-Service", SNS: "Simple-Notification-Service",
  Kinesis: "Kinesis", SageMaker: "SageMaker", Cognito: "Cognito",
  "Step-Functions": "Step-Functions", EventBridge: "EventBridge",
  CloudWatch: "CloudWatch", IAM: "Identity-and-Access-Management",
  VPC: "Virtual-Private-Cloud", WAF: "WAF", Shield: "Shield",
  "Elastic-Load-Balancing": "Elastic-Load-Balancing",
};

const AZURE_KEY_MAP: Record<string, string> = {
  "Virtual-Machine": "10021-icon-service-Virtual-Machine",
  "App-Services": "10035-icon-service-App-Services",
  "Kubernetes-Services": "10023-icon-service-Kubernetes-Services",
  "Function-Apps": "10029-icon-service-Function-Apps",
  "SQL-Database": "10130-icon-service-SQL-Database",
  "Azure-Cosmos-DB": "10121-icon-service-Azure-Cosmos-DB",
  "Virtual-Networks": "10061-icon-service-Virtual-Networks",
  "Load-Balancers": "10062-icon-service-Load-Balancers",
  "Cognitive-Services": "10162-icon-service-Cognitive-Services",
  "Storage-Accounts": "10086-icon-service-Storage-Accounts",
};

function resolveIconPath(provider: string, service: string): string {
  if (provider === "aws") {
    const mapped = AWS_KEY_MAP[service];
    return mapped ? `/logo-cloud/aws/${mapped}.svg` : `/logo-cloud/aws/${service}.svg`;
  }
  if (provider === "azure") {
    const mapped = AZURE_KEY_MAP[service];
    return mapped ? `/logo-cloud/azure/${mapped}.svg` : `/logo-cloud/azure/${service}.svg`;
  }
  const mapped = GCP_KEY_MAP[service] || service;
  return `/logo-cloud/gcp_svg/${mapped}.svg`;
}

// ── Props ──────────────────────────────────────────────────────────────────────
interface ScenarioPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onArchitectureGenerate: (shapes: Shape[], connections: Connection[]) => void;
  existingShapes: Shape[];
  userEmail?: string;
}

// ── Component ──────────────────────────────────────────────────────────────────
export default function ScenarioPanel({
  isOpen,
  onClose,
  onArchitectureGenerate,
  userEmail,
}: ScenarioPanelProps) {
  // State
  const [scenarios, setScenarios] = useState<Scenario[]>([
    { id: "s-1", title: "", description: "", isFailure: false },
  ]);
  const [selectedProvider, setSelectedProvider] = useState<"gcp" | "aws" | "azure">("gcp");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [archSpec, setArchSpec] = useState<ArchitectureSpec | null>(null);
  const [activeTab, setActiveTab] = useState<"write" | "capabilities" | "simulate">("write");
  const [simulatingScenario, setSimulatingScenario] = useState<string | null>(null);
  const [simulationStep, setSimulationStep] = useState(-1);
  const [highlightedNodes, setHighlightedNodes] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const simulationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Cleanup simulation timer
  useEffect(() => {
    return () => {
      if (simulationTimer.current) clearTimeout(simulationTimer.current);
    };
  }, []);

  // ── Scenario CRUD ─────────────────────────────────────────────────────
  const addScenario = useCallback((isFailure = false) => {
    setScenarios(prev => [
      ...prev,
      {
        id: `s-${Date.now()}`,
        title: "",
        description: "",
        isFailure,
      },
    ]);
  }, []);

  const updateScenario = useCallback((id: string, field: "title" | "description", value: string) => {
    setScenarios(prev => prev.map(s => (s.id === id ? { ...s, [field]: value } : s)));
  }, []);

  const removeScenario = useCallback((id: string) => {
    setScenarios(prev => (prev.length > 1 ? prev.filter(s => s.id !== id) : prev));
  }, []);

  const toggleFailure = useCallback((id: string) => {
    setScenarios(prev => prev.map(s => (s.id === id ? { ...s, isFailure: !s.isFailure } : s)));
  }, []);

  // ── Predefined scenario templates ────────────────────────────────────
  const TEMPLATES = [
    { title: "User Authentication", desc: "User logs in and gets authenticated" },
    { title: "Payment Processing", desc: "Customer sends a payment that is processed securely" },
    { title: "Real-time Fraud Detection", desc: "System checks transaction for fraud in real time" },
    { title: "AI Chat Assistant", desc: "AI assistant answers user questions using documents" },
    { title: "Push Notification", desc: "User receives notification after an event" },
    { title: "File Upload & Processing", desc: "User uploads a document and AI processes it" },
    { title: "Analytics Pipeline", desc: "Data is ingested, transformed, and visualized in dashboard" },
    { title: "Service Unavailable", desc: "Primary service becomes unavailable, system falls back", isFailure: true },
  ];

  const applyTemplate = useCallback((tmpl: typeof TEMPLATES[0]) => {
    setScenarios(prev => [
      ...prev,
      {
        id: `s-${Date.now()}`,
        title: tmpl.title,
        description: tmpl.desc,
        isFailure: !!(tmpl as any).isFailure,
      },
    ]);
  }, []);

  // ── AI Analysis: Scenarios → Architecture ─────────────────────────────
  const analyzeScenarios = useCallback(async () => {
    const validScenarios = scenarios.filter(s => s.description.trim());
    if (validScenarios.length === 0) {
      setError("Write at least one scenario to generate architecture.");
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    const scenariosText = validScenarios
      .map((s, i) => {
        const tag = s.isFailure ? " [FAILURE SCENARIO]" : "";
        return `Scenario ${i + 1}${tag}: ${s.title || "Untitled"}\n${s.description}`;
      })
      .join("\n\n");

    const prompt = `You are a senior cloud solutions architect. Given the following user scenarios, design a complete cloud architecture.

CLOUD PROVIDER: ${selectedProvider.toUpperCase()}
${selectedProvider === "gcp" ? "Use GCP service keys like: compute_engine, cloud_run, cloud_functions, cloud_storage, cloud_sql_mysql, bigquery, pubsub, cloud_cdn, cloud_load_balancing, memorystore, firestore, cloud_spanner, dataflow, vertex_ai, apigee, cloud_tasks, cloud_monitoring, cloud_logging, identity_platform, cloud_iam, virtual_private_cloud, cloud_nat, artifact_registry, secret_manager, cloud_armor, cloud_dns" : ""}
${selectedProvider === "aws" ? "Use AWS service keys like: EC2, Lambda, ECS, EKS, Fargate, S3, RDS, DynamoDB, Aurora, ElastiCache, CloudFront, Route-53, API-Gateway, SQS, SNS, Kinesis, SageMaker, Cognito, Step-Functions, EventBridge, CloudWatch, IAM, VPC, WAF, Shield, Elastic-Load-Balancing" : ""}
${selectedProvider === "azure" ? "Use Azure service keys like: Virtual-Machine, App-Services, Kubernetes-Services, Function-Apps, SQL-Database, Azure-Cosmos-DB, Virtual-Networks, Load-Balancers, Cognitive-Services, Storage-Accounts" : ""}

USER SCENARIOS:
${scenariosText}

RESPOND WITH VALID JSON ONLY (no markdown, no explanation):
{
  "nodes": [
    {
      "id": "unique-id",
      "service": "service_key_from_provider",
      "label": "Human-readable label",
      "provider": "${selectedProvider}",
      "category": "Compute|Storage|Database|Networking|Analytics|AI/ML|Security|Messaging|Monitoring",
      "tier": "core|supporting|edge"
    }
  ],
  "edges": [
    {
      "from": "node-id-1",
      "to": "node-id-2",
      "label": "description of flow",
      "style": "solid or dashed"
    }
  ],
  "capabilities": [
    {
      "name": "Capability name",
      "services": ["service1", "service2"],
      "category": "Authentication|Processing|Storage|Messaging|AI|Monitoring|Security|Resilience",
      "provider": "${selectedProvider}"
    }
  ],
  "flowSteps": [
    {
      "scenarioId": "scenario-index-0-based",
      "steps": [
        { "nodeId": "node-id", "label": "What happens at this node", "durationMs": 800 }
      ]
    }
  ]
}

RULES:
- Include 5-20 services depending on complexity
- For failure scenarios, add fallback/retry/circuit-breaker nodes and dashed edges for fallback paths
- flowSteps must trace the exact path through nodes for each scenario (used for animation)
- Use ONLY real ${selectedProvider.toUpperCase()} service keys from the list above
- Each edge "from"/"to" must reference a node "id"
- Make the architecture production-grade with proper security, monitoring, and networking`;

    try {
      const res = await fetch("/api/rfp/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: prompt,
          analysis: {},
          fileName: "scenario-design",
          user_email: userEmail || "",
        }),
      });

      if (!res.ok) throw new Error("AI analysis failed");

      const data = await res.json();
      const text = (data.response || "").trim();

      // Parse JSON from response
      let jsonStr = text;
      if (jsonStr.startsWith("```")) {
        const lines = jsonStr.split("\n");
        if (lines[0].startsWith("```")) lines.shift();
        if (lines[lines.length - 1]?.trim() === "```") lines.pop();
        jsonStr = lines.join("\n");
      }

      const spec: ArchitectureSpec = JSON.parse(jsonStr);
      setArchSpec(spec);
      setActiveTab("capabilities");
    } catch (err: any) {
      console.error("Scenario analysis error:", err);
      setError(err?.message || "Failed to analyze scenarios. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  }, [scenarios, selectedProvider, userEmail]);

  // ── Generate Architecture on Canvas ─────────────────────────────────
  const generateOnCanvas = useCallback(() => {
    if (!archSpec) return;

    const TIER_CONFIG: Record<string, { startY: number }> = {
      edge: { startY: 80 },
      core: { startY: 280 },
      supporting: { startY: 520 },
    };

    // Group nodes by tier for vertical layering
    const byTier: Record<string, typeof archSpec.nodes> = {};
    archSpec.nodes.forEach(n => {
      const t = n.tier || "core";
      if (!byTier[t]) byTier[t] = [];
      byTier[t]!.push(n);
    });

    const nodeWidth = 120;
    const nodeHeight = 110;
    const hGap = 60;
    const canvasStartX = 120;

    const shapeMap = new Map<string, Shape>();
    const newShapes: Shape[] = [];

    // Layout by tier rows
    Object.entries(byTier).forEach(([tier, nodes]) => {
      const startY = TIER_CONFIG[tier]?.startY ?? 350;
      const totalWidth = nodes.length * nodeWidth + (nodes.length - 1) * hGap;
      const offsetX = canvasStartX + Math.max(0, (800 - totalWidth) / 2);

      const ts = Date.now();
      nodes.forEach((node, idx) => {
        const shape: Shape = {
          id: `scenario-${node.id}-${ts}-${idx}`,
          type: "cloud-icon",
          x: offsetX + idx * (nodeWidth + hGap),
          y: startY,
          width: nodeWidth,
          height: nodeHeight,
          color: "#FFFFFF",
          text: node.label,
          fontSize: 11,
          textAlign: "center",
          borderWidth: 1,
          borderColor: "#E5E7EB",
          fillOpacity: 0,
          cloudIcon: {
            provider: node.provider,
            name: node.service,
            path: resolveIconPath(node.provider, node.service),
            category: node.category,
          },
        };
        shapeMap.set(node.id, shape);
        newShapes.push(shape);
      });
    });

    // Create connections using ReactFlow-compatible format
    const edgeTs = Date.now();
    const newConnections: Connection[] = archSpec.edges
      .map((edge, idx) => {
        const fromShape = shapeMap.get(edge.from);
        const toShape = shapeMap.get(edge.to);
        if (!fromShape || !toShape) return null;
        const isDashed = edge.style === "dashed";
        const strokeColor = isDashed ? "#F59E0B" : "#4285F4";
        return {
          id: `scenario-edge-${edgeTs}-${idx}`,
          from: fromShape.id,
          to: toShape.id,
          source: fromShape.id,
          target: toShape.id,
          label: edge.label,
          type: "step" as const,
          rfType: "step",
          style: {
            stroke: strokeColor,
            strokeWidth: 2,
            ...(isDashed ? { strokeDasharray: "8 4" } : {}),
          } as any,
          color: strokeColor,
          width: 2,
          endMarker: "arrow" as const,
          markerEnd: {
            type: "arrowclosed",
            color: strokeColor,
          },
          animated: isDashed,
          data: { label: edge.label || "" },
        };
      })
      .filter(Boolean) as unknown as Connection[];

    onArchitectureGenerate(newShapes, newConnections);
  }, [archSpec, onArchitectureGenerate]);

  // ── Simulation Engine ────────────────────────────────────────────────
  const runSimulation = useCallback(
    (scenarioIdx: number) => {
      if (!archSpec || !archSpec.flowSteps[scenarioIdx]) return;

      const flow = archSpec.flowSteps[scenarioIdx]!;
      setSimulatingScenario(flow.scenarioId);
      setSimulationStep(-1);
      setHighlightedNodes(new Set());

      let stepIdx = 0;

      const advance = () => {
        if (stepIdx >= flow.steps.length) {
          // Done
          setTimeout(() => {
            setSimulatingScenario(null);
            setSimulationStep(-1);
            setHighlightedNodes(new Set());
          }, 1200);
          return;
        }

        const step = flow.steps[stepIdx]!;
        setSimulationStep(stepIdx);
        setHighlightedNodes(prev => new Set([...prev, step.nodeId]));

        stepIdx++;
        simulationTimer.current = setTimeout(advance, step.durationMs || 800);
      };

      advance();
    },
    [archSpec]
  );

  const stopSimulation = useCallback(() => {
    if (simulationTimer.current) clearTimeout(simulationTimer.current);
    setSimulatingScenario(null);
    setSimulationStep(-1);
    setHighlightedNodes(new Set());
  }, []);

  // ── Render ───────────────────────────────────────────────────────────
  if (!isOpen) return null;

  return (
    <motion.div
      className="fixed top-16 bottom-4 left-4 z-50 flex w-72 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
      initial={{ opacity: 0, x: -50 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ x: -350, opacity: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
    >
      {/* Header - Slate Theme (matches other sidebars) */}
      <div className="border-b border-slate-200 bg-gradient-to-r from-slate-600 to-slate-500 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
              <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Scenario Architecture</h3>
              <p className="text-[11px] text-slate-300">Design by stories, not boxes</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-2 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Provider Selector */}
        <div className="mt-3 flex gap-1.5 rounded-xl bg-white/10 p-1">
          {(["gcp", "aws", "azure"] as const).map(p => (
            <button
              key={p}
              onClick={() => setSelectedProvider(p)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all ${
                selectedProvider === p
                  ? "bg-white text-slate-700 shadow-sm"
                  : "text-white/70 hover:text-white hover:bg-white/10"
              }`}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>

      </div>

      {/* Content */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {/* ── WRITE TAB ─────────────────────────────────────────────── */}
        {activeTab === "write" && (
          <div className="p-4 space-y-4">
            {/* Quick Templates */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Quick Templates</p>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATES.map((t, i) => (
                  <button
                    key={i}
                    onClick={() => applyTemplate(t)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all ${
                      (t as any).isFailure
                        ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                        : "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                    }`}
                  >
                    {(t as any).isFailure ? "⚠️" : "+"} {t.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-px bg-slate-200" />

            {/* Scenario Inputs */}
            <div className="space-y-3">
              {scenarios.map((scenario, idx) => (
                <div
                  key={scenario.id}
                  className={`group relative rounded-xl border-2 p-3 transition-all ${
                    scenario.isFailure
                      ? "border-red-200 bg-red-50/50"
                      : "border-slate-200 bg-white hover:border-indigo-300"
                  }`}
                >
                  {/* Scenario header */}
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                          scenario.isFailure
                            ? "bg-red-500 text-white"
                            : "bg-indigo-600 text-white"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        placeholder={scenario.isFailure ? "Failure scenario title..." : "Scenario title..."}
                        value={scenario.title}
                        onChange={e => updateScenario(scenario.id, "title", e.target.value)}
                        className="text-sm font-semibold text-slate-800 bg-transparent border-none outline-none placeholder:text-slate-400 w-full"
                      />
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => toggleFailure(scenario.id)}
                        title={scenario.isFailure ? "Mark as normal" : "Mark as failure scenario"}
                        className={`rounded-lg p-1 text-xs transition-colors ${
                          scenario.isFailure
                            ? "text-red-600 hover:bg-red-100"
                            : "text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                        }`}
                      >
                        ⚠️
                      </button>
                      <button
                        onClick={() => removeScenario(scenario.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <textarea
                    placeholder={
                      scenario.isFailure
                        ? "Describe what fails... e.g. 'The payment service becomes unavailable during peak hours'"
                        : "Describe what happens... e.g. 'Customer sends a payment and receives confirmation'"
                    }
                    value={scenario.description}
                    onChange={e => updateScenario(scenario.id, "description", e.target.value)}
                    rows={2}
                    className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 outline-none focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 transition-all"
                  />
                </div>
              ))}
            </div>

            {/* Add buttons */}
            <div className="flex gap-2">
              <button
                onClick={() => addScenario(false)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/50 transition-all"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Scenario
              </button>
              <button
                onClick={() => addScenario(true)}
                className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-red-200 px-3 py-2.5 text-xs font-semibold text-red-400 hover:border-red-400 hover:text-red-600 hover:bg-red-50/50 transition-all"
              >
                ⚠️ Failure
              </button>
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Generate Button */}
            <button
              onClick={analyzeScenarios}
              disabled={isAnalyzing || scenarios.every(s => !s.description.trim())}
              className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition-all shadow-lg ${
                isAnalyzing
                  ? "bg-indigo-400 text-white cursor-wait"
                  : scenarios.every(s => !s.description.trim())
                  ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                  : "bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700 hover:shadow-xl"
              }`}
            >
              {isAnalyzing ? (
                <>
                  <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Analyzing Scenarios...
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  Generate Architecture
                </>
              )}
            </button>
          </div>
        )}

        {/* ── CAPABILITIES TAB ────────────────────────────────────────── */}
        {activeTab === "capabilities" && archSpec && (
          <div className="p-4 space-y-4">
            {/* Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-indigo-50 p-3 text-center">
                <p className="text-lg font-bold text-indigo-700">{archSpec.nodes.length}</p>
                <p className="text-[10px] text-indigo-500 font-semibold">Services</p>
              </div>
              <div className="rounded-xl bg-violet-50 p-3 text-center">
                <p className="text-lg font-bold text-violet-700">{archSpec.edges.length}</p>
                <p className="text-[10px] text-violet-500 font-semibold">Connections</p>
              </div>
              <div className="rounded-xl bg-purple-50 p-3 text-center">
                <p className="text-lg font-bold text-purple-700">{archSpec.capabilities.length}</p>
                <p className="text-[10px] text-purple-500 font-semibold">Capabilities</p>
              </div>
            </div>

            {/* Detected Capabilities */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Detected Capabilities
              </p>
              <div className="space-y-2">
                {archSpec.capabilities.map((cap, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-slate-800">{cap.name}</span>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        {cap.category}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {cap.services.map((svc, j) => (
                        <span key={j} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {svc.replace(/_/g, " ").replace(/-/g, " ")}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Architecture Nodes */}
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Architecture Components
              </p>
              <div className="space-y-1.5">
                {archSpec.nodes.map(node => (
                  <div
                    key={node.id}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 transition-all ${
                      highlightedNodes.has(node.id)
                        ? "border-green-400 bg-green-50 ring-2 ring-green-300"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <Image
                      src={resolveIconPath(node.provider, node.service)}
                      alt={node.service}
                      width={28}
                      height={28}
                      unoptimized
                      className="h-7 w-7 object-contain"
                      onError={e => {
                        (e.currentTarget as HTMLImageElement).src = "/logo-cloud/gcp_svg/cloud_generic.svg";
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{node.label}</p>
                      <p className="text-[10px] text-slate-400">{node.category} · {node.tier}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Apply to Canvas Button */}
            <button
              onClick={generateOnCanvas}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3 text-sm font-bold text-white shadow-lg hover:from-emerald-700 hover:to-teal-700 hover:shadow-xl transition-all"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Apply to Canvas
            </button>
          </div>
        )}

        {/* ── SIMULATE TAB ─────────────────────────────────────────── */}
        {activeTab === "simulate" && archSpec && (
          <div className="p-4 space-y-4">
            <p className="text-xs text-slate-500">
              Click a scenario to simulate its flow through the architecture. Watch services light up in sequence.
            </p>

            {archSpec.flowSteps.map((flow, flowIdx) => {
              const scenario = scenarios[Number.parseInt(flow.scenarioId)] || scenarios[flowIdx];
              const isRunning = simulatingScenario === flow.scenarioId;

              return (
                <div
                  key={flowIdx}
                  className={`rounded-xl border-2 p-3 transition-all ${
                    isRunning
                      ? "border-green-400 bg-green-50 ring-2 ring-green-200"
                      : scenario?.isFailure
                      ? "border-red-200 bg-red-50/30"
                      : "border-slate-200 bg-white hover:border-indigo-300"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                          scenario?.isFailure ? "bg-red-500 text-white" : "bg-indigo-600 text-white"
                        }`}
                      >
                        {flowIdx + 1}
                      </span>
                      <span className="text-xs font-bold text-slate-800">
                        {scenario?.title || `Scenario ${flowIdx + 1}`}
                      </span>
                    </div>
                    {isRunning ? (
                      <button
                        onClick={stopSimulation}
                        className="rounded-lg bg-red-500 px-3 py-1 text-[10px] font-bold text-white hover:bg-red-600 transition-colors"
                      >
                        ■ Stop
                      </button>
                    ) : (
                      <button
                        onClick={() => runSimulation(flowIdx)}
                        disabled={!!simulatingScenario}
                        className={`rounded-lg px-3 py-1 text-[10px] font-bold transition-colors ${
                          simulatingScenario
                            ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                            : "bg-indigo-600 text-white hover:bg-indigo-700"
                        }`}
                      >
                        ▶ Run
                      </button>
                    )}
                  </div>

                  {/* Flow steps visualization */}
                  <div className="space-y-0">
                    {flow.steps.map((step, stepIdx) => {
                      const node = archSpec.nodes.find(n => n.id === step.nodeId);
                      const isActive = isRunning && simulationStep >= stepIdx;
                      const isCurrent = isRunning && simulationStep === stepIdx;

                      return (
                        <div key={stepIdx} className="flex items-start gap-2">
                          {/* Vertical connector */}
                          <div className="flex flex-col items-center w-5">
                            <div
                              className={`h-5 w-5 rounded-full flex items-center justify-center text-[9px] font-bold transition-all duration-300 ${
                                isCurrent
                                  ? "bg-green-500 text-white ring-4 ring-green-200 scale-110"
                                  : isActive
                                  ? "bg-indigo-500 text-white"
                                  : "bg-slate-200 text-slate-500"
                              }`}
                            >
                              {stepIdx + 1}
                            </div>
                            {stepIdx < flow.steps.length - 1 && (
                              <div
                                className={`w-0.5 h-4 transition-all duration-300 ${
                                  isActive ? "bg-indigo-400" : "bg-slate-200"
                                }`}
                              />
                            )}
                          </div>
                          <div className={`flex-1 pb-1 transition-all duration-300 ${isCurrent ? "scale-[1.02]" : ""}`}>
                            <p className={`text-[11px] font-semibold ${isCurrent ? "text-green-700" : isActive ? "text-indigo-700" : "text-slate-600"}`}>
                              {node?.label || step.nodeId}
                            </p>
                            <p className="text-[10px] text-slate-400">{step.label}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5">
        <p className="text-[10px] text-slate-400 text-center">
          {archSpec
            ? `${archSpec.nodes.length} services · ${archSpec.edges.length} connections · ${archSpec.flowSteps.length} flows`
            : "Write scenarios → AI generates architecture"}
        </p>
      </div>
    </motion.div>
  );
}
