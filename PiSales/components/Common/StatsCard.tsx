"use client";

import React from "react";

interface StatsCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: { value: number; label: string };
  color?: "amber" | "blue" | "green" | "purple" | "red" | "slate";
  className?: string;
}

const colorMap = {
  amber: { bg: "bg-amber-50", text: "text-amber-700", icon: "bg-amber-100 text-amber-600", border: "border-amber-200/60" },
  blue: { bg: "bg-blue-50", text: "text-blue-700", icon: "bg-blue-100 text-blue-600", border: "border-blue-200/60" },
  green: { bg: "bg-green-50", text: "text-green-700", icon: "bg-green-100 text-green-600", border: "border-green-200/60" },
  purple: { bg: "bg-purple-50", text: "text-purple-700", icon: "bg-purple-100 text-purple-600", border: "border-purple-200/60" },
  red: { bg: "bg-red-50", text: "text-red-700", icon: "bg-red-100 text-red-600", border: "border-red-200/60" },
  slate: { bg: "bg-slate-50", text: "text-slate-700", icon: "bg-slate-100 text-slate-600", border: "border-slate-200/60" },
};

export default function StatsCard({ label, value, icon, trend, color = "amber", className = "" }: StatsCardProps) {
  const c = colorMap[color];
  return (
    <div className={`${c.bg} border ${c.border} rounded-xl p-4 ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <div className={`w-9 h-9 ${c.icon} rounded-lg flex items-center justify-center`}>
          {icon}
        </div>
        {trend && (
          <span className={`text-xs font-medium ${trend.value >= 0 ? 'text-green-600' : 'text-red-500'}`}>
            {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}% {trend.label}
          </span>
        )}
      </div>
      <p className={`text-2xl font-bold ${c.text}`}>{value}</p>
      <p className="text-xs text-slate-500 mt-0.5">{label}</p>
    </div>
  );
}
