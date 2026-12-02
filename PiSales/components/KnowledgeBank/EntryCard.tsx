"use client";

import { Check, Copy, Edit2, Eye, Layers, Link2, Lock, Trophy } from "lucide-react";
import { KnowledgeEntry, getFreshnessStatus, getConfidenceLevel, truncateText } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface EntryCardProps {
  entry: KnowledgeEntry;
  isSelected?: boolean;
  onClick?: () => void;
  onCopy?: () => void;
  onEdit?: () => void;
}

export default function EntryCard({
  entry,
  isSelected = false,
  onClick,
  onCopy,
  onEdit,
}: EntryCardProps) {
  const freshness = getFreshnessStatus(entry.updated_at);
  const confidenceLevel = getConfidenceLevel(entry.confidence_score);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(entry.answer);
    onCopy?.();
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit?.();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
      className={`bg-white rounded-lg border p-4 cursor-pointer transition-all hover:border-orange-300 group ${
        isSelected
          ? 'border-orange-500 bg-orange-50'
          : 'border-slate-200'
      }`}
    >
      {/* Top Row - Status Badges */}
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        {/* Freshness Indicator */}
        <div
          className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
            freshness === 'fresh' ? 'bg-emerald-500' :
            freshness === 'aging' ? 'bg-yellow-500' : 'bg-red-500'
          }`}
          title={`Last updated: ${new Date(entry.updated_at).toLocaleDateString()}`}
        />

        {/* Approval Badge */}
        {entry.approved ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded border border-green-200">
            <Check className="w-3 h-3" />
            Approved
          </span>
        ) : (
          <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded">
            Draft
          </span>
        )}

        {/* Win Rate Badge */}
        {entry.win_rate !== undefined && entry.win_rate > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-100 text-orange-700 text-xs rounded border border-orange-200">
            <Trophy className="w-3 h-3" />
            {entry.win_rate}%
          </span>
        )}

        {/* Category */}
        {entry.category && (
          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 text-xs rounded">
            {entry.category}
          </span>
        )}

        {/* Lock indicator */}
        {entry.lock && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full" title={`Editing by ${entry.lock.locked_by_name}`}>
            <Lock className="w-3 h-3" />
          </span>
        )}
      </div>

      {/* Question */}
      <h3 className="font-semibold text-slate-900 mb-2 line-clamp-2 text-sm">
        {entry.question}
      </h3>

      {/* Answer Preview */}
      <p className="text-slate-600 text-sm line-clamp-2 mb-3">
        {truncateText(entry.answer.replace(/<[^>]*>/g, ''), 150)}
      </p>

      {/* Tags */}
      {entry.tags && entry.tags.length > 0 && (
        <div className="flex items-center gap-1.5 mb-3 flex-wrap">
          {entry.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded"
            >
              #{tag}
            </span>
          ))}
          {entry.tags.length > 3 && (
            <span className="text-xs text-slate-400">
              +{entry.tags.length - 3} more
            </span>
          )}
        </div>
      )}

      {/* Bottom Row - Stats & Actions */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
        {/* Stats */}
        <div className="flex items-center gap-4 text-xs text-slate-500">
          {/* Usage Count */}
          <div className="flex items-center gap-1" title="Times used">
            <Eye className="w-3.5 h-3.5" />
            <span>{entry.usage_count}</span>
          </div>

          {/* Variations Count */}
          {entry.variations_count !== undefined && entry.variations_count > 0 && (
            <div className="flex items-center gap-1" title="Variations">
              <Layers className="w-3.5 h-3.5" />
              <span>{entry.variations_count}</span>
            </div>
          )}

          {/* Pricing Links Count */}
          {entry.pricing_links_count !== undefined && entry.pricing_links_count > 0 && (
            <div className="flex items-center gap-1" title="Linked pricing">
              <Link2 className="w-3.5 h-3.5" />
              <span>{entry.pricing_links_count}</span>
            </div>
          )}

          {/* Confidence Bar */}
          <div className="w-12 h-1.5 bg-slate-200 rounded-full overflow-hidden" title={`Confidence: ${Math.round(entry.confidence_score * 100)}%`}>
            <div
              className={`h-full rounded-full ${
                confidenceLevel === 'high' ? 'bg-emerald-500' :
                confidenceLevel === 'medium' ? 'bg-amber-500' : 'bg-red-500'
              }`}
              style={{ width: `${entry.confidence_score * 100}%` }}
            />
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={handleCopy}
            className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
            title="Copy answer"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            onClick={handleEdit}
            className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
            title="Edit"
          >
            <Edit2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
