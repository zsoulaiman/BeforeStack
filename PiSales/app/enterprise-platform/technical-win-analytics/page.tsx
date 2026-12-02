"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  Target,
  Filter,
  Search,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  Percent,
  FileText,
} from "lucide-react";

type WinStage = "identified" | "qualified" | "technical_win" | "proposal" | "closed_won" | "closed_lost";

type TechWinReason =
  | "security"
  | "cost"
  | "performance"
  | "architecture"
  | "compliance"
  | "delivery_plan";

type Deal = {
  id: string;
  projectName: string;
  clientName: string;
  stage: WinStage;
  expectedValue: number;
  probability: number; // 0..1
  closeDate?: string; // yyyy-mm-dd
  createdAt: string;
  techWinScore: number; // 0..100
  reasons: TechWinReason[];
  notes?: string;
};

const STAGE_LABEL: Record<WinStage, string> = {
  identified: "Identified",
  qualified: "Qualified",
  technical_win: "Technical Win",
  proposal: "Proposal",
  closed_won: "Closed Won",
  closed_lost: "Closed Lost",
};

const REASON_LABEL: Record<TechWinReason, string> = {
  security: "Security",
  cost: "Cost",
  performance: "Performance",
  architecture: "Architecture",
  compliance: "Compliance",
  delivery_plan: "Delivery Plan",
};

function currency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

function storageKey(projectId: string | null) {
  return `enterprise_tech_win_v1:${projectId || "no_project"}`;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export default function TechnicalWinAnalyticsPage() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<WinStage | "all">("all");
  const [reasonFilter, setReasonFilter] = useState<TechWinReason | "all">("all");

  const [deals, setDeals] = useState<Deal[]>([]);

  useEffect(() => {
    const id = typeof window !== "undefined" ? localStorage.getItem("selectedProjectId") : null;
    setProjectId(id);

    const saved = safeParse<{ deals: Deal[] }>(
      typeof window !== "undefined" ? localStorage.getItem(storageKey(id)) : null
    );

    if (saved?.deals?.length) {
      setDeals(saved.deals);
      return;
    }

    const now = new Date().toISOString();
    setDeals([
      {
        id: "d1",
        projectName: "Cloud Migration Phase 1",
        clientName: "Acme Corp",
        stage: "technical_win",
        expectedValue: 180000,
        probability: 0.72,
        closeDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 21).toISOString().slice(0, 10),
        createdAt: now,
        techWinScore: 84,
        reasons: ["architecture", "security", "delivery_plan"],
        notes: "Strong solution fit. Need final security review sign-off.",
      },
      {
        id: "d2",
        projectName: "Data Platform Modernization",
        clientName: "Globex",
        stage: "proposal",
        expectedValue: 320000,
        probability: 0.55,
        closeDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 35).toISOString().slice(0, 10),
        createdAt: now,
        techWinScore: 76,
        reasons: ["cost", "performance"],
        notes: "Need to validate throughput assumptions with client workloads.",
      },
      {
        id: "d3",
        projectName: "Security Posture Upgrade",
        clientName: "Initech",
        stage: "qualified",
        expectedValue: 90000,
        probability: 0.38,
        closeDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 50).toISOString().slice(0, 10),
        createdAt: now,
        techWinScore: 62,
        reasons: ["compliance", "security"],
        notes: "Compliance requirements clear, architecture pending.",
      },
    ]);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    localStorage.setItem(storageKey(projectId), JSON.stringify({ deals }));
  }, [projectId, deals]);

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals.filter((d) => {
      if (stageFilter !== "all" && d.stage !== stageFilter) return false;
      if (reasonFilter !== "all" && !d.reasons.includes(reasonFilter)) return false;
      if (!q) return true;
      return (
        d.projectName.toLowerCase().includes(q) ||
        d.clientName.toLowerCase().includes(q) ||
        (d.notes || "").toLowerCase().includes(q)
      );
    });
  }, [deals, query, stageFilter, reasonFilter]);

  const metrics = useMemo(() => {
    const open = filteredDeals.filter((d) => !["closed_won", "closed_lost"].includes(d.stage));
    const won = filteredDeals.filter((d) => d.stage === "closed_won");
    const pipelineValue = open.reduce((sum, d) => sum + d.expectedValue, 0);
    const weightedValue = open.reduce((sum, d) => sum + d.expectedValue * d.probability, 0);
    const avgScore = open.length ? open.reduce((s, d) => s + d.techWinScore, 0) / open.length : 0;
    const winRate = filteredDeals.length ? (won.length / filteredDeals.length) * 100 : 0;

    const risks = open.filter((d) => d.techWinScore < 60 || d.probability < 0.35).length;
    return { pipelineValue, weightedValue, avgScore, winRate, risks };
  }, [filteredDeals]);

  const reasonsBreakdown = useMemo(() => {
    const counts: Record<TechWinReason, number> = {
      security: 0,
      cost: 0,
      performance: 0,
      architecture: 0,
      compliance: 0,
      delivery_plan: 0,
    };

    filteredDeals.forEach((d) => {
      d.reasons.forEach((r) => {
        counts[r] += 1;
      });
    });

    const max = Math.max(1, ...Object.values(counts));
    return { counts, max };
  }, [filteredDeals]);

  const updateDeal = (id: string, updates: Partial<Deal>) => {
    setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, ...updates } : d)));
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-slate-900" />
            <h1 className="text-2xl font-bold text-slate-900">Technical Win Analytics</h1>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Track what drives technical wins, quantify pipeline health, and surface risk early.
          </p>
          {projectId ? (
            <p className="text-xs text-slate-400 mt-1">Project: {projectId}</p>
          ) : (
            <p className="text-xs text-slate-400 mt-1">Select a project to focus analytics.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="md:col-span-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Filter className="w-4 h-4" />
              Filters
            </div>
            <div className="flex flex-col md:flex-row gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search deal/project/client..."
                  className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400/30"
                />
              </div>

              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              >
                <option value="all">All stages</option>
                {Object.keys(STAGE_LABEL).map((s) => (
                  <option key={s} value={s}>
                    {STAGE_LABEL[s as WinStage]}
                  </option>
                ))}
              </select>

              <select
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm"
              >
                <option value="all">All reasons</option>
                {Object.keys(REASON_LABEL).map((r) => (
                  <option key={r} value={r}>
                    {REASON_LABEL[r as TechWinReason]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="md:col-span-2 grid grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <DollarSign className="w-4 h-4" />
              Pipeline
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900">{currency(metrics.pipelineValue)}</div>
            <div className="mt-1 text-xs text-slate-500">Open deals total value</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Target className="w-4 h-4" />
              Weighted
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900">{currency(metrics.weightedValue)}</div>
            <div className="mt-1 text-xs text-slate-500">Value × probability</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <CheckCircle2 className="w-4 h-4" />
              Avg Score
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900">{Math.round(metrics.avgScore)}</div>
            <div className="mt-1 text-xs text-slate-500">Technical win score (open)</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Percent className="w-4 h-4" />
              Win Rate
            </div>
            <div className="mt-2 text-xl font-bold text-slate-900">{metrics.winRate.toFixed(0)}%</div>
            <div className="mt-1 text-xs text-slate-500">Closed won / all (filtered)</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-700">Drivers</div>
            <div className={`text-xs font-semibold px-2 py-1 rounded-full ${metrics.risks > 0 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
              {metrics.risks} risk items
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {(Object.keys(reasonsBreakdown.counts) as TechWinReason[]).map((r) => {
              const count = reasonsBreakdown.counts[r];
              const pct = Math.round((count / reasonsBreakdown.max) * 100);
              return (
                <div key={r} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-slate-900">{REASON_LABEL[r]}</div>
                    <div className="text-xs font-semibold text-slate-600">{count}</div>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-2 bg-slate-900 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <div className="text-sm font-semibold text-slate-800">Deals</div>
            <div className="text-xs text-slate-500">{filteredDeals.length} items</div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredDeals.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No results.</div>
            ) : (
              filteredDeals.map((d, idx) => {
                const risk = d.techWinScore < 60 || d.probability < 0.35;
                return (
                  <motion.div
                    key={d.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(idx * 0.02, 0.2) }}
                    className="p-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {d.projectName}
                          </div>
                          {risk && (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Risk
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">Client: {d.clientName}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {d.reasons.map((r) => (
                            <span key={r} className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                              {REASON_LABEL[r]}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col md:items-end gap-2">
                        <div className="text-sm font-semibold text-slate-900">{currency(d.expectedValue)}</div>
                        <div className="text-xs text-slate-500">p={Math.round(d.probability * 100)}%</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {d.closeDate || "—"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs text-slate-500 font-semibold">Stage</div>
                        <select
                          value={d.stage}
                          onChange={(e) => updateDeal(d.id, { stage: e.target.value as any })}
                          className="mt-1 w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-sm"
                        >
                          {(Object.keys(STAGE_LABEL) as WinStage[]).map((s) => (
                            <option key={s} value={s}>
                              {STAGE_LABEL[s]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs text-slate-500 font-semibold">Tech Win Score</div>
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={d.techWinScore}
                            onChange={(e) => updateDeal(d.id, { techWinScore: Number(e.target.value) })}
                            className="w-full"
                          />
                          <span className="text-sm font-semibold text-slate-900 w-10 text-right">{d.techWinScore}</span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                        <div className="text-xs text-slate-500 font-semibold">Notes</div>
                        <div className="mt-1 relative">
                          <FileText className="w-4 h-4 text-slate-400 absolute left-2 top-2" />
                          <textarea
                            rows={2}
                            value={d.notes || ""}
                            onChange={(e) => updateDeal(d.id, { notes: e.target.value })}
                            className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-slate-200 bg-white text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-400 flex items-center gap-2">
        <Calendar className="w-4 h-4" />
        Data is currently local (browser) for fast iteration. Next step is to connect to your backend deals/projects.
      </div>
    </div>
  );
}
