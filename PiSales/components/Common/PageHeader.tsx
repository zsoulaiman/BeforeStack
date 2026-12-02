"use client";

import React from "react";

interface PageHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  gradient?: string;
  actions?: React.ReactNode;
  className?: string;
}

export default function PageHeader({ 
  icon, 
  title, 
  subtitle, 
  gradient = "from-amber-500 to-orange-600", 
  actions,
  className = "" 
}: PageHeaderProps) {
  return (
    <div className={`bg-gradient-to-r ${gradient} rounded-2xl p-5 shadow-lg ${className}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
            {icon}
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">{title}</h1>
            {subtitle && <p className="text-white/80 text-sm">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
