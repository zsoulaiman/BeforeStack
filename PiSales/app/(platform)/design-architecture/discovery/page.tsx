"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Cpu,
  HardDrive,
  Layers,
  Loader2,
  MemoryStick,
  Network,
  Server,
  UploadCloud,
  Waves,
} from "lucide-react";

// Backend base URL — matches the direct-fetch pattern used across PiSales
// (relative in prod where nginx proxies /api; localhost:8000 in `npm run dev`).
const API_BASE_URL =
  typeof window !== "undefined" && window.location.port === "3000"
    ? "http://localhost:8000"
    : "";

interface AssetRecord {
  name: string;
  os?: string | null;
  cpu_cores?: number | null;
  memory_gb?: number | null;
  storage_gb?: number | null;
  ip_addresses?: string[];
  role?: string | null;
}

interface FlowRecord {
  source: string;
  target: string;
  port?: number | null;
  protocol?: string | null;
  process?: string | null;
}

interface MoveGroup {
  id: string;
  name: string;
  members: string[];
  wave: number;
  rationale?: string;
  size?: number;
}

interface ParseSummary {
  parsed: number;
  errors: number;
  warnings: number;
}

interface EdaSummary {
  total_flows: number;
  app_flows: number;
  noise_flows: number;
  hosts: number;
}

type Phase = "idle" | "loading" | "done" | "error";

function Stat({ label, value, tone = "slate" }: { label: string; value: number | string; tone?: string }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700",
    blue: "bg-blue-100 text-blue-700",
  };
  return (
    <div className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tones[tone] || tones.slate}`}>
      <span className="font-semibold">{value}</span> <span className="opacity-70">{label}</span>
    </div>
  );
}

export default function DiscoveryImportPage() {
  const router = useRouter();
  const assetInputRef = useRef<HTMLInputElement>(null);
  const netInputRef = useRef<HTMLInputElement>(null);

  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [assetSummary, setAssetSummary] = useState<ParseSummary | null>(null);
  const [assetPhase, setAssetPhase] = useState<Phase>("idle");
  const [assetFileName, setAssetFileName] = useState<string>("");

  const [flows, setFlows] = useState<FlowRecord[]>([]);
  const [moveGroups, setMoveGroups] = useState<MoveGroup[]>([]);
  const [eda, setEda] = useState<EdaSummary | null>(null);
  const [netPhase, setNetPhase] = useState<Phase>("idle");
  const [netFileName, setNetFileName] = useState<string>("");

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uploadAssets = async (file: File) => {
    setAssetPhase("loading");
    setError(null);
    setAssetFileName(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_BASE_URL}/api/discovery/assets`, { method: "POST", body: form });
      if (!res.ok) throw new Error(`Asset upload failed (${res.status})`);
      const body = await res.json();
      setAssets(body.records || []);
      setAssetSummary(body.summary || null);
      setAssetPhase("done");
    } catch (e: any) {
      setAssetPhase("error");
      setError(e?.message || "Failed to parse asset inventory.");
    }
  };

  const uploadNetwork = async (file: File) => {
    setNetPhase("loading");
    setError(null);
    setNetFileName(file.name);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_BASE_URL}/api/discovery/network`, { method: "POST", body: form });
      if (!res.ok) throw new Error(`Network upload failed (${res.status})`);
      const body = await res.json();
      setFlows(body.flows || []);
      setMoveGroups(body.move_groups || []);
      setEda(body.eda || null);
      setNetPhase("done");
    } catch (e: any) {
      setNetPhase("error");
      setError(e?.message || "Failed to parse network dependencies.");
    }
  };

  const generateDesign = async () => {
    setGenerating(true);
    setError(null);
    try {
      const sessionId =
        localStorage.getItem("discoverySessionId") || `discovery-${Date.now()}`;
      localStorage.setItem("discoverySessionId", sessionId);

      const res = await fetch(`${API_BASE_URL}/api/discovery/design`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          assets,
          edges: flows,
          persist: true,
          derive_groups: true,
        }),
      });
      if (!res.ok) throw new Error(`Design generation failed (${res.status})`);
      const design = await res.json();

      // Hand off to the canvas via the same localStorage channel the designer
      // already consumes for Diana ("?load=diana"): { nodes, edges }.
      localStorage.setItem(
        "dianaArchitecture",
        JSON.stringify({ nodes: design.nodes || [], edges: design.edges || [] })
      );
      router.push("/design-architecture/designer?load=diana");
    } catch (e: any) {
      setGenerating(false);
      setError(e?.message || "Failed to generate the target design.");
    }
  };

  const canGenerate = assets.length > 0 || flows.length > 0;
  const waves = Array.from(new Set(moveGroups.map((g) => g.wave))).sort((a, b) => a - b);

  return (
    <div className="space-y-6 pb-28">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/platform/design-architecture">
          <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </button>
        </Link>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-indigo-100 rounded-xl flex items-center justify-center">
            <Boxes className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Import from Discovery</h1>
            <p className="text-sm text-slate-500">
              Turn an asset inventory + network capture into a move-grouped target architecture.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step 1 — Asset inventory */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
        >
          <div className="flex items-center gap-3 mb-4">
            <Server className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-900">1. Asset Inventory</h2>
          </div>
          <input
            ref={assetInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && uploadAssets(e.target.files[0])}
          />
          <button
            onClick={() => assetInputRef.current?.click()}
            className="w-full border-2 border-dashed border-gray-200 rounded-xl py-8 flex flex-col items-center gap-2 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
          >
            {assetPhase === "loading" ? (
              <Loader2 className="w-7 h-7 text-indigo-500 animate-spin" />
            ) : (
              <UploadCloud className="w-7 h-7 text-gray-400" />
            )}
            <span className="text-sm font-medium text-gray-600">
              {assetFileName || "Upload inventory spreadsheet (.xlsx / .csv)"}
            </span>
            <span className="text-xs text-gray-400">VM name, OS, vCPU, memory, disk</span>
          </button>

          {assetSummary && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <Stat label="parsed" value={assetSummary.parsed} tone="green" />
                {assetSummary.errors > 0 && <Stat label="errors" value={assetSummary.errors} tone="red" />}
                {assetSummary.warnings > 0 && <Stat label="warnings" value={assetSummary.warnings} tone="amber" />}
              </div>
              {assets.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-gray-100">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-500">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">Host</th>
                        <th className="text-left px-3 py-2 font-medium">OS</th>
                        <th className="text-left px-3 py-2 font-medium"><Cpu className="w-3.5 h-3.5 inline" /></th>
                        <th className="text-left px-3 py-2 font-medium"><MemoryStick className="w-3.5 h-3.5 inline" /></th>
                        <th className="text-left px-3 py-2 font-medium"><HardDrive className="w-3.5 h-3.5 inline" /></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {assets.slice(0, 8).map((a, i) => (
                        <tr key={i} className="text-gray-700">
                          <td className="px-3 py-2 font-medium">{a.name}</td>
                          <td className="px-3 py-2 text-gray-500 truncate max-w-[140px]">{a.os || "—"}</td>
                          <td className="px-3 py-2">{a.cpu_cores ?? "—"}</td>
                          <td className="px-3 py-2">{a.memory_gb != null ? `${a.memory_gb} GB` : "—"}</td>
                          <td className="px-3 py-2">{a.storage_gb != null ? `${a.storage_gb} GB` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {assets.length > 8 && (
                    <div className="px-3 py-2 text-xs text-gray-400 bg-gray-50">+{assets.length - 8} more hosts</div>
                  )}
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Step 2 — Network dependencies */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
        >
          <div className="flex items-center gap-3 mb-4">
            <Network className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-900">2. Network Dependencies</h2>
          </div>
          <input
            ref={netInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && uploadNetwork(e.target.files[0])}
          />
          <button
            onClick={() => netInputRef.current?.click()}
            className="w-full border-2 border-dashed border-gray-200 rounded-xl py-8 flex flex-col items-center gap-2 hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors"
          >
            {netPhase === "loading" ? (
              <Loader2 className="w-7 h-7 text-indigo-500 animate-spin" />
            ) : (
              <UploadCloud className="w-7 h-7 text-gray-400" />
            )}
            <span className="text-sm font-medium text-gray-600">
              {netFileName || "Upload flow capture (.csv / .xlsx)"}
            </span>
            <span className="text-xs text-gray-400">source, destination, port, protocol, process</span>
          </button>

          {eda && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Stat label="hosts" value={eda.hosts} tone="blue" />
              <Stat label="app flows" value={eda.app_flows} tone="green" />
              <Stat label="noise filtered" value={eda.noise_flows} tone="amber" />
            </div>
          )}
        </motion.div>
      </div>

      {/* Move-group waves */}
      {moveGroups.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100"
        >
          <div className="flex items-center gap-3 mb-1">
            <Layers className="w-5 h-5 text-indigo-500" />
            <h2 className="text-lg font-semibold text-gray-900">Proposed Migration Waves</h2>
          </div>
          <p className="text-sm text-slate-500 mb-5">
            {moveGroups.length} application-affinity move-groups derived from the dependency graph.
          </p>
          <div className="space-y-5">
            {waves.map((wave) => (
              <div key={wave}>
                <div className="flex items-center gap-2 mb-3">
                  <Waves className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-semibold text-slate-700">Wave {wave}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {moveGroups
                    .filter((g) => g.wave === wave)
                    .map((g) => (
                      <div key={g.id} className="border border-gray-100 rounded-xl p-4 bg-gray-50/60">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="font-medium text-slate-800 truncate">{g.name}</h3>
                          <span className="text-xs text-slate-400">{g.size ?? g.members.length} hosts</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.members.slice(0, 8).map((m) => (
                            <span key={m} className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-xs text-slate-600">
                              {m}
                            </span>
                          ))}
                          {g.members.length > 8 && (
                            <span className="px-2 py-0.5 text-xs text-slate-400">+{g.members.length - 8}</span>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Sticky action bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur border-t border-gray-100 px-6 py-4 z-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="text-sm text-slate-500">
            {canGenerate ? (
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                {assets.length} assets · {flows.length} flows · {moveGroups.length} waves ready
              </span>
            ) : (
              "Upload an inventory or a network capture to begin."
            )}
          </div>
          <button
            onClick={generateDesign}
            disabled={!canGenerate || generating}
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#1e2a4a] text-white rounded-xl font-medium hover:bg-[#2d3a5a] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {generating ? <Loader2 className="w-5 h-5 animate-spin" /> : <ArrowRight className="w-5 h-5" />}
            Generate target design & open canvas
          </button>
        </div>
      </div>
    </div>
  );
}
