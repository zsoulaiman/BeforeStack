"use client";

import { useState } from "react";
import { 
  X, Copy, Edit2, Trash2, Check, Clock, Eye, Trophy,
  ChevronDown, ChevronRight, Plus, ExternalLink, History, Link2, Layers
} from "lucide-react";
import { KnowledgeEntry, KnowledgeVariation, KnowledgePricingLink, getFreshnessStatus, getConfidenceLevel } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface EntryDetailPanelProps {
  entry: KnowledgeEntry | null;
  variations?: KnowledgeVariation[];
  pricingLinks?: KnowledgePricingLink[];
  isOpen: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onCopy?: () => void;
  onAddVariation?: () => void;
  onAddPricingLink?: () => void;
}

export default function EntryDetailPanel({
  entry,
  variations = [],
  pricingLinks = [],
  isOpen,
  onClose,
  onEdit,
  onDelete,
  onCopy,
  onAddVariation,
  onAddPricingLink,
}: EntryDetailPanelProps) {
  const [activeVariation, setActiveVariation] = useState<string>('default');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['answer', 'variations']));

  if (!entry) return null;

  const freshness = getFreshnessStatus(entry.updated_at);
  const confidenceLevel = getConfidenceLevel(entry.confidence_score);

  const toggleSection = (section: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(section)) {
      newExpanded.delete(section);
    } else {
      newExpanded.add(section);
    }
    setExpandedSections(newExpanded);
  };

  const handleCopy = () => {
    const textToCopy = activeVariation === 'default' 
      ? entry.answer 
      : variations.find(v => v.variation_name === activeVariation)?.answer_override || entry.answer;
    navigator.clipboard.writeText(textToCopy.replace(/<[^>]*>/g, ''));
    onCopy?.();
  };

  const Section = ({ id, title, children, collapsible = true, actions }: { 
    id: string; title: string; children: React.ReactNode; collapsible?: boolean; actions?: React.ReactNode;
  }) => {
    const isExpanded = expandedSections.has(id);
    return (
      <div className="border-b border-slate-100 last:border-0">
        <button
          onClick={() => collapsible && toggleSection(id)}
          className={`w-full flex items-center justify-between p-4 text-left ${collapsible ? 'hover:bg-slate-50' : ''}`}
          disabled={!collapsible}
        >
          <div className="flex items-center gap-2">
            {collapsible && (isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />)}
            <span className="font-medium text-slate-900">{title}</span>
          </div>
          {actions}
        </button>
        {(!collapsible || isExpanded) && <div className="px-4 pb-4">{children}</div>}
      </div>
    );
  };

  return (
    <>
      {isOpen && <div className="fixed inset-0 bg-black/20 z-40" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }} />}
      <div className={`fixed top-0 right-0 h-full w-full max-w-xl bg-white shadow-xl z-50 transform transition-transform duration-300 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg">
              <X className="w-5 h-5" />
            </button>
            {entry.approved ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-700 text-sm rounded-full">
                <Check className="w-3.5 h-3.5" />Approved
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-slate-100 text-slate-600 text-sm rounded-full">Draft</span>
            )}
            <div className={`w-2.5 h-2.5 rounded-full ${freshness === 'fresh' ? 'bg-emerald-500' : freshness === 'aging' ? 'bg-yellow-500' : 'bg-red-500'}`} title={`Last updated: ${new Date(entry.updated_at).toLocaleDateString()}`} />
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleCopy} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="Copy answer"><Copy className="w-5 h-5" /></button>
            {onEdit && <button onClick={onEdit} className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="Edit"><Edit2 className="w-5 h-5" /></button>}
            {onDelete && <button onClick={onDelete} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Delete"><Trash2 className="w-5 h-5" /></button>}
          </div>
        </div>

        {/* Content */}
        <div className="h-[calc(100%-64px)] overflow-y-auto">
          <Section id="question" title="Question" collapsible={false}>
            <p className="text-slate-900 text-lg">{entry.question}</p>
            <div className="flex flex-wrap items-center gap-3 mt-4 text-sm text-slate-500">
              {entry.category && <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">{entry.category}</span>}
              {entry.tags?.map(tag => <span key={tag} className="text-slate-400">#{tag}</span>)}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-slate-400">
              <span>Created by {entry.created_by_name || 'Unknown'}</span>
              <span>•</span>
              <span>{new Date(entry.created_at).toLocaleDateString()}</span>
            </div>
          </Section>

          <Section id="answer" title="Answer" collapsible={false}>
            <div className="prose prose-slate max-w-none">
              <div className="whitespace-pre-wrap text-slate-700" dangerouslySetInnerHTML={{ __html: entry.answer }} />
            </div>
            <button onClick={handleCopy} className="mt-3 flex items-center gap-2 text-sm text-amber-600 hover:text-amber-700">
              <Copy className="w-4 h-4" />Copy to clipboard
            </button>
          </Section>

          {entry.short_answer && (
            <Section id="summary" title="Executive Summary">
              <p className="text-slate-600 text-sm">{entry.short_answer}</p>
            </Section>
          )}

          <Section id="variations" title="Variations" actions={
            <div className="flex items-center gap-2">
              {variations.length > 0 && <span className="text-xs text-slate-400">{variations.length} variations</span>}
              {onAddVariation && (
                <button onClick={(e) => { e.stopPropagation(); onAddVariation(); }} className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded">
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
          }>
            {variations.length === 0 ? (
              <div className="text-center py-6 text-slate-400">
                <Layers className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No variations yet</p>
                {onAddVariation && <button onClick={onAddVariation} className="mt-2 text-xs text-amber-600 hover:text-amber-700">Add industry-specific variation</button>}
              </div>
            ) : (
              <div>
                <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
                  <button onClick={() => setActiveVariation('default')} className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap ${activeVariation === 'default' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>Default</button>
                  {variations.map(v => (
                    <button key={v.id} onClick={() => setActiveVariation(v.variation_name)} className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap ${activeVariation === v.variation_name ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{v.variation_name}</button>
                  ))}
                </div>
                {activeVariation === 'default' ? (
                  <p className="text-slate-600 text-sm">{entry.answer.replace(/<[^>]*>/g, '')}</p>
                ) : (
                  <div>
                    <p className="text-slate-600 text-sm">{variations.find(v => v.variation_name === activeVariation)?.answer_override}</p>
                    {variations.find(v => v.variation_name === activeVariation)?.notes && (
                      <p className="mt-2 text-xs text-slate-400 italic">Note: {variations.find(v => v.variation_name === activeVariation)?.notes}</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </Section>

          <Section id="pricing" title="Linked Estimates" actions={
            onAddPricingLink && (
              <button onClick={(e) => { e.stopPropagation(); onAddPricingLink(); }} className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded">
                <Plus className="w-4 h-4" />
              </button>
            )
          }>
            {pricingLinks.length === 0 ? (
              <div className="text-center py-6 text-slate-400">
                <Link2 className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No linked estimates</p>
                {onAddPricingLink && <button onClick={onAddPricingLink} className="mt-2 text-xs text-amber-600 hover:text-amber-700">Link a pricing template</button>}
              </div>
            ) : (
              <div className="space-y-2">
                {pricingLinks.map(link => (
                  <div key={link.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div>
                      <p className="font-medium text-slate-900 text-sm">{link.pricing_template?.name}</p>
                      {link.pricing_template?.estimated_cost_low && link.pricing_template?.estimated_cost_high && (
                        <p className="text-xs text-slate-500">${link.pricing_template.estimated_cost_low.toLocaleString()} - ${link.pricing_template.estimated_cost_high.toLocaleString()}</p>
                      )}
                    </div>
                    <button className="p-1.5 text-slate-400 hover:text-amber-600"><ExternalLink className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section id="performance" title="Performance">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-slate-500 text-xs mb-1"><Eye className="w-3.5 h-3.5" />Used in proposals</div>
                <p className="text-xl font-semibold text-slate-900">{entry.usage_count}</p>
              </div>
              {entry.win_rate !== undefined && (
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-2 text-slate-500 text-xs mb-1"><Trophy className="w-3.5 h-3.5" />Win rate when used</div>
                  <p className="text-xl font-semibold text-slate-900">{entry.win_rate}%</p>
                </div>
              )}
              {entry.last_used_at && (
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div className="flex items-center gap-2 text-slate-500 text-xs mb-1"><Clock className="w-3.5 h-3.5" />Last used</div>
                  <p className="text-sm font-medium text-slate-900">{new Date(entry.last_used_at).toLocaleDateString()}</p>
                </div>
              )}
              <div className="p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2 text-slate-500 text-xs mb-1">Confidence</div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${confidenceLevel === 'high' ? 'bg-emerald-500' : confidenceLevel === 'medium' ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${entry.confidence_score * 100}%` }} />
                  </div>
                  <span className="text-sm font-medium text-slate-900">{Math.round(entry.confidence_score * 100)}%</span>
                </div>
              </div>
            </div>
          </Section>

          <Section id="history" title="History">
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <History className="w-4 h-4" />
              <span>Version {entry.version}</span>
              <span>•</span>
              <span>Last updated {new Date(entry.updated_at).toLocaleDateString()}</span>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
