"use client";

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
  color: string; // tailwind classes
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

export function SpecialistBadge({
  id,
  active,
  onClick,
}: {
  id: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const m = specialistMeta(id);
  const Icon = m.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${m.color} ${
        active ? "ring-2 ring-offset-1 ring-current/40" : "hover:brightness-95"
      }`}
      title={m.title}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{m.short}</span>
    </button>
  );
}
