"use client";

import { Database, TrendingUp, Clock, AlertTriangle, Trophy } from "lucide-react";
import { KnowledgeStats } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface StatsBarProps {
  stats: KnowledgeStats;
  isLoading?: boolean;
}

export default function StatsBar({ stats, isLoading = false }: StatsBarProps) {
  if (isLoading) {
    return (
      <div className="flex gap-6 py-2 animate-pulse">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="w-4 h-4 bg-slate-200 rounded" />
            <div className="w-20 h-4 bg-slate-200 rounded" />
          </div>
        ))}
      </div>
    );
  }

  const statItems = [
    {
      icon: Database,
      label: "Total",
      value: stats.total.toString(),
      subtext: `${stats.approved} approved`,
      color: "text-slate-600",
    },
    {
      icon: TrendingUp,
      label: "Coverage",
      value: `${stats.coverage}%`,
      subtext: "of RFP questions",
      color: "text-emerald-600",
    },
    {
      icon: Clock,
      label: "This Week",
      value: `+${stats.newThisWeek}`,
      subtext: "new entries",
      color: "text-blue-600",
    },
    {
      icon: AlertTriangle,
      label: "Need Review",
      value: stats.staleCount.toString(),
      subtext: "> 6 months old",
      color: stats.staleCount > 0 ? "text-orange-600" : "text-slate-400",
    },
    {
      icon: Trophy,
      label: "Win Rate",
      value: `${stats.avgWinRate}%`,
      subtext: "when KB used",
      color: "text-orange-600",
    },
  ];

  return (
    <div className="flex flex-wrap gap-4 py-2">
      {statItems.map((item) => (
        <div key={item.label} className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-lg border border-slate-200">
          <item.icon className={`w-4 h-4 ${item.color} flex-shrink-0`} />
          <div>
            <div className="flex items-baseline gap-1">
              <span className="font-semibold text-slate-900 text-sm">{item.value}</span>
              <span className="text-xs text-slate-500">{item.label}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
