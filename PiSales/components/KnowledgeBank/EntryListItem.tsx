"use client";

import { Check, Eye, Trophy } from "lucide-react";
import { KnowledgeEntry, getFreshnessStatus } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface EntryListItemProps {
  entry: KnowledgeEntry;
  isSelected?: boolean;
  onClick?: () => void;
}

export default function EntryListItem({ entry, isSelected = false, onClick }: EntryListItemProps) {
  const freshness = getFreshnessStatus(entry.updated_at);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
      className={`bg-white rounded-xl border p-4 cursor-pointer transition-colors ${
        isSelected ? 'border-amber-400 ring-2 ring-amber-100' : 'border-slate-200 hover:border-amber-200'
      }`}
    >
      <div className="flex items-start gap-4">
        <div
          className={`w-2.5 h-2.5 rounded-full mt-2 flex-shrink-0 ${
            freshness === 'fresh' ? 'bg-emerald-500' :
            freshness === 'aging' ? 'bg-yellow-500' : 'bg-red-500'
          }`}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {entry.approved && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs rounded-full">
                <Check className="w-3 h-3" />
                Approved
              </span>
            )}
            {entry.category && (
              <span className="px-2 py-0.5 bg-purple-50 text-purple-700 text-xs rounded-full">
                {entry.category}
              </span>
            )}
            {entry.win_rate !== undefined && entry.win_rate > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 text-amber-700 text-xs rounded-full">
                <Trophy className="w-3 h-3" />
                {entry.win_rate}%
              </span>
            )}
          </div>
          <h3 className="font-medium text-slate-900">{entry.question}</h3>
          <p className="text-slate-600 text-sm line-clamp-2 mt-1">{entry.answer.replace(/<[^>]*>/g, '')}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500 flex-shrink-0">
          <Eye className="w-4 h-4" />
          <span>{entry.usage_count}</span>
        </div>
      </div>
    </div>
  );
}
