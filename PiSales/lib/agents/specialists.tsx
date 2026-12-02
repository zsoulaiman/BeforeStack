"use client";

/**
 * Shared specialist metadata for the multi-agent cloud-ops system.
 *
 * Lives in `lib/agents` (not under a route folder) so it can be reused by the
 * standalone Cloud Operations console AND the inline ops trace card embedded in
 * Diana's chat surfaces. Keep the ids in lockstep with the backend specialists
 * in `claude_chatbot/agents/`.
 */

import {
  DollarSign,
  Activity,
  Globe,
  Shield,
  CheckCircle,
  Wrench,
  Compass,
  type LucideIcon,
} from "lucide-react";

export interface SpecialistMeta {
  id: string;
  title: string;
  short: string;
  icon: LucideIcon;
  /** tailwind classes for the badge */
  color: string;
}

export const SPECIALIST_META: Record<string, SpecialistMeta> = {
  finops: {
    id: "finops",
    title: "FinOps Agent",
    short: "FinOps",
    icon: DollarSign,
    color: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  sre: {
    id: "sre",
    title: "Site Reliability Agent",
    short: "SRE",
    icon: Activity,
    color: "bg-rose-100 text-rose-800 border-rose-300",
  },
  network: {
    id: "network",
    title: "Network Reliability Agent",
    short: "Network",
    icon: Globe,
    color: "bg-sky-100 text-sky-800 border-sky-300",
  },
  security: {
    id: "security",
    title: "Cloud Security Agent",
    short: "Security",
    icon: Shield,
    color: "bg-amber-100 text-amber-800 border-amber-300",
  },
  compliance: {
    id: "compliance",
    title: "Compliance & Governance Agent",
    short: "Compliance",
    icon: CheckCircle,
    color: "bg-indigo-100 text-indigo-800 border-indigo-300",
  },
  platform_eng: {
    id: "platform_eng",
    title: "Platform Engineering Agent",
    short: "Platform",
    icon: Wrench,
    color: "bg-purple-100 text-purple-800 border-purple-300",
  },
  solutions_architect: {
    id: "solutions_architect",
    title: "Diana — Solutions Architect",
    short: "Diana SA",
    icon: Compass,
    color: "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-300",
  },
};

export function specialistMeta(id: string): SpecialistMeta {
  return (
    SPECIALIST_META[id] ?? {
      id,
      title: id,
      short: id,
      icon: Compass,
      color: "bg-gray-100 text-gray-800 border-gray-300",
    }
  );
}

/** Small pill badge for a specialist. */
export function SpecialistBadge({ id }: { id: string }) {
  const meta = specialistMeta(id);
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.color}`}
      title={meta.title}
    >
      <Icon className="h-3 w-3" />
      {meta.short}
    </span>
  );
}
