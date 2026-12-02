"use client";

import { LayoutGrid, List, Table2 } from "lucide-react";

type ViewMode = 'grid' | 'list' | 'table';

interface ViewToggleProps {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export default function ViewToggle({ mode, onChange }: ViewToggleProps) {
  const views = [
    { id: 'grid' as ViewMode, icon: LayoutGrid, label: 'Grid' },
    { id: 'list' as ViewMode, icon: List, label: 'List' },
    { id: 'table' as ViewMode, icon: Table2, label: 'Table' },
  ];

  return (
    <div className="flex items-center border border-slate-200 rounded-lg">
      {views.map((view) => (
        <button
          key={view.id}
          onClick={() => onChange(view.id)}
          className={`p-2 transition-colors ${
            mode === view.id
              ? 'bg-amber-100 text-amber-700'
              : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
          }`}
          title={view.label}
        >
          <view.icon className="w-4 h-4" />
        </button>
      ))}
    </div>
  );
}
