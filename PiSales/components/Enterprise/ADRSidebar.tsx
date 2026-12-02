"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Download,
  Copy,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  AlertCircle,
  Lightbulb,
  Scale,
  HelpCircle,
  Plus,
} from 'lucide-react';
import type { NoteArtifact, AppliedPattern } from '@/hooks/useArchitectureBuilder';

interface ADRSidebarProps {
  notes: NoteArtifact[];
  appliedPatterns: AppliedPattern[];
  onCreateADR: () => void;
  isOpen: boolean;
  onClose: () => void;
}

const NOTE_TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string; bgColor: string }> = {
  adr: { icon: FileText, color: 'text-blue-600', bgColor: 'bg-blue-100' },
  decision: { icon: Lightbulb, color: 'text-amber-600', bgColor: 'bg-amber-100' },
  rationale: { icon: HelpCircle, color: 'text-purple-600', bgColor: 'bg-purple-100' },
  tradeoff: { icon: Scale, color: 'text-green-600', bgColor: 'bg-green-100' },
  assumption: { icon: AlertCircle, color: 'text-orange-600', bgColor: 'bg-orange-100' },
};

export default function ADRSidebar({
  notes,
  appliedPatterns,
  onCreateADR,
  isOpen,
  onClose,
}: ADRSidebarProps) {
  const [expandedNote, setExpandedNote] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'adrs' | 'patterns'>('adrs');

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const generateMarkdown = (note: NoteArtifact): string => {
    let md = `# ${note.title}\n\n`;
    md += `**Type:** ${note.type.toUpperCase()}\n`;
    md += `**Date:** ${new Date(note.timestamp).toISOString().split('T')[0]}\n\n`;
    
    if (note.context) {
      md += `## Context\n\n${note.context}\n\n`;
    }
    
    md += `## Description\n\n${note.content}\n\n`;
    
    if (note.decision) {
      md += `## Decision\n\n${note.decision}\n\n`;
    }
    
    if (note.consequences && note.consequences.length > 0) {
      md += `## Consequences\n\n`;
      note.consequences.forEach((c, i) => {
        md += `${i + 1}. ${c}\n`;
      });
    }
    
    return md;
  };

  const downloadMarkdown = (note: NoteArtifact) => {
    const md = generateMarkdown(note);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.replace(/\s+/g, '-').toLowerCase()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportAllADRs = () => {
    const allMd = notes.map(generateMarkdown).join('\n\n---\n\n');
    const blob = new Blob([allMd], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'architecture-decisions.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0, x: -300 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -300 }}
      className="fixed left-0 top-0 h-full w-80 bg-white shadow-2xl z-50 flex flex-col"
    >
      {/* Header */}
      <div className="p-4 border-b bg-gradient-to-r from-slate-800 to-slate-700 text-white">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            <h2 className="font-semibold text-lg">Architecture Decisions</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-white/20 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Tabs */}
        <div className="flex gap-1 bg-white/10 rounded-lg p-1">
          <button
            onClick={() => setActiveTab('adrs')}
            className={`flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'adrs'
                ? 'bg-white text-slate-800'
                : 'text-white/80 hover:text-white'
            }`}
          >
            ADRs ({notes.length})
          </button>
          <button
            onClick={() => setActiveTab('patterns')}
            className={`flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'patterns'
                ? 'bg-white text-slate-800'
                : 'text-white/80 hover:text-white'
            }`}
          >
            Patterns ({appliedPatterns.length})
          </button>
        </div>
      </div>

      {/* Actions Bar */}
      <div className="p-3 border-b bg-slate-50 flex gap-2">
        <button
          onClick={onCreateADR}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          New ADR
        </button>
        {notes.length > 0 && (
          <button
            onClick={exportAllADRs}
            className="flex items-center justify-center gap-2 px-3 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-100 transition-colors"
            title="Export all as Markdown"
          >
            <Download className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3">
        <AnimatePresence mode="wait">
          {activeTab === 'adrs' && (
            <motion.div
              key="adrs"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              {notes.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <FileText className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">No decisions documented yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Diana will document architectural decisions as ADRs
                  </p>
                </div>
              ) : (
                notes.map((note) => {
                  const config = NOTE_TYPE_CONFIG[note.type] ?? NOTE_TYPE_CONFIG.adr!;
                  const Icon = config.icon;
                  
                  return (
                    <div key={note.id} className="border rounded-lg overflow-hidden bg-white">
                      <button
                        onClick={() => setExpandedNote(expandedNote === note.id ? null : note.id)}
                        className="w-full flex items-center gap-3 p-3 hover:bg-slate-50 transition-colors"
                      >
                        <div className={`p-2 rounded-lg ${config.bgColor}`}>
                          <Icon className={`w-4 h-4 ${config.color}`} />
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <h3 className="font-medium text-slate-800 text-sm truncate">
                            {note.title}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {note.type.toUpperCase()} • {new Date(note.timestamp).toLocaleDateString()}
                          </p>
                        </div>
                        {expandedNote === note.id ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        )}
                      </button>
                      
                      <AnimatePresence>
                        {expandedNote === note.id && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="border-t bg-slate-50"
                          >
                            <div className="p-3 space-y-3">
                              {note.context && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-600 mb-1">Context</h4>
                                  <p className="text-sm text-slate-700">{note.context}</p>
                                </div>
                              )}
                              
                              <div>
                                <h4 className="text-xs font-semibold text-slate-600 mb-1">Description</h4>
                                <p className="text-sm text-slate-700">{note.content}</p>
                              </div>
                              
                              {note.decision && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-600 mb-1">Decision</h4>
                                  <p className="text-sm text-slate-700">{note.decision}</p>
                                </div>
                              )}
                              
                              {note.consequences && note.consequences.length > 0 && (
                                <div>
                                  <h4 className="text-xs font-semibold text-slate-600 mb-1">Consequences</h4>
                                  <ul className="text-sm text-slate-700 space-y-0.5">
                                    {note.consequences.map((c, i) => (
                                      <li key={i} className="flex items-start gap-1.5">
                                        <span className="text-slate-400">•</span>
                                        {c}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              
                              <div className="flex gap-2 pt-2 border-t">
                                <button
                                  onClick={() => copyToClipboard(generateMarkdown(note), note.id)}
                                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded transition-colors"
                                >
                                  {copiedId === note.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-green-500" />
                                      Copied!
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      Copy
                                    </>
                                  )}
                                </button>
                                <button
                                  onClick={() => downloadMarkdown(note)}
                                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded transition-colors"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })
              )}
            </motion.div>
          )}

          {activeTab === 'patterns' && (
            <motion.div
              key="patterns"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              {appliedPatterns.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Lightbulb className="w-12 h-12 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">No patterns applied yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Ask Diana to apply architecture patterns
                  </p>
                </div>
              ) : (
                appliedPatterns.map((pattern) => (
                  <div key={pattern.id} className="border rounded-lg p-3 bg-white">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-indigo-100 rounded-lg">
                        <Lightbulb className="w-4 h-4 text-indigo-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-slate-800 text-sm">
                          {pattern.patternName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {pattern.category} • Applied {new Date(pattern.appliedAt).toLocaleDateString()}
                        </p>
                        <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                          {pattern.description}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
