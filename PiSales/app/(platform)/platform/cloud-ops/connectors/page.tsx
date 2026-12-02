"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Plug,
  RefreshCw,
} from "lucide-react";

import { fetchIntegrationsCatalog } from "@/lib/agents/client";
import type { ConnectorProvider, ConnectorStatus } from "@/lib/agents/types";
import { SpecialistBadge } from "../components/SpecialistBadge";

const STATUS_META: Record<
  ConnectorStatus,
  { label: string; icon: typeof CheckCircle2; pill: string; dot: string; help: string }
> = {
  live: {
    label: "Live",
    icon: CheckCircle2,
    pill: "bg-green-100 text-green-700 border-green-200",
    dot: "bg-green-500",
    help: "A real connector ships and its credentials resolve in this environment.",
  },
  not_configured: {
    label: "Not configured",
    icon: AlertTriangle,
    pill: "bg-amber-100 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
    help: "A real connector ships, but its credentials are absent — calls fall back to mock data until configured.",
  },
  mock: {
    label: "Mock",
    icon: FlaskConical,
    pill: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
    help: "No live connector ships yet — this provider returns deterministic placeholder data.",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  source_control: "Source Control",
  billing: "Billing",
  monitoring: "Monitoring",
  logging: "Logging",
  audit: "Audit",
  iam: "IAM",
  posture: "Security Posture",
  secrets: "Secrets",
  ci_cd: "CI / CD",
  tickets: "Tickets",
  dns: "DNS",
  iac: "Infrastructure as Code",
  runbooks: "Runbooks",
  internal_docs: "Internal Docs",
  container_orch: "Container Orchestration",
};

function categoryLabel(key: string): string {
  return (
    CATEGORY_LABELS[key] ||
    key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

export default function ConnectorMaturityPage() {
  const [providers, setProviders] = useState<ConnectorProvider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchIntegrationsCatalog();
      setProviders(data.providers || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<ConnectorStatus, number> = { live: 0, not_configured: 0, mock: 0 };
    for (const p of providers) c[p.status] = (c[p.status] || 0) + 1;
    return c;
  }, [providers]);

  const grouped = useMemo(() => {
    const map = new Map<string, ConnectorProvider[]>();
    for (const p of providers) {
      const arr = map.get(p.category) || [];
      arr.push(p);
      map.set(p.category, arr);
    }
    return Array.from(map.entries()).sort((a, b) =>
      categoryLabel(a[0]).localeCompare(categoryLabel(b[0]))
    );
  }, [providers]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <div className="mb-6">
        <Link
          href="/platform/cloud-ops"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-purple-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Cloud Operations
        </Link>
        <div className="mt-3 flex items-center justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Plug className="h-7 w-7 text-purple-600" />
              Connector Maturity
            </h1>
            <p className="mt-1 text-slate-500">
              Which Cloud-Ops connectors are live, which await credentials, and which
              still return mock data — sourced from the agent integrations catalog.
            </p>
          </div>
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(["live", "not_configured", "mock"] as ConnectorStatus[]).map((status) => {
          const meta = STATUS_META[status];
          const Icon = meta.icon;
          return (
            <div
              key={status}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${meta.pill}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <div className="text-2xl font-bold text-slate-900">{counts[status]}</div>
                <div className="text-xs uppercase tracking-wide text-slate-500">{meta.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* States */}
      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-16 text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading connector catalog…
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Couldn&apos;t load the connector catalog: {error}</span>
        </div>
      )}

      {/* Grouped connectors */}
      {!loading && !error && (
        <div className="space-y-6">
          {grouped.map(([category, items]) => (
            <section key={category}>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                {categoryLabel(category)}
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <ConnectorCard key={p.provider} provider={p} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">What the statuses mean</h3>
        <ul className="space-y-2">
          {(["live", "not_configured", "mock"] as ConnectorStatus[]).map((status) => {
            const meta = STATUS_META[status];
            return (
              <li key={status} className="flex items-start gap-2 text-sm text-slate-600">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${meta.dot}`} />
                <span>
                  <span className="font-medium text-slate-800">{meta.label}</span> — {meta.help}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function ConnectorCard({ provider }: { provider: ConnectorProvider }) {
  const meta = STATUS_META[provider.status];
  const Icon = meta.icon;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-900">{provider.name}</h3>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${meta.pill}`}
        >
          <Icon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>
      {provider.specialists.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {provider.specialists.map((sid) => (
            <SpecialistBadge key={sid} id={sid} />
          ))}
        </div>
      )}
    </div>
  );
}
