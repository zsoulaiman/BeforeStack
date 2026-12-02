"use client";

import { useState } from "react";
import { X, Sparkles, Check, AlertTriangle, Copy, Download, Loader2 } from "lucide-react";

interface MatchResult {
  rfpQuestion: string;
  suggestions: Array<{
    entry: { id: number; question: string; answer: string; category?: string };
    score: number;
  }>;
  hasGap: boolean;
  bestMatch: { entry: { id: number; question: string; answer: string }; score: number } | null;
}

interface AIMatcherPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onMatch: (questions: string[]) => Promise<{ matches: MatchResult[]; summary: { totalQuestions: number; questionsWithMatches: number; gaps: number; coveragePercent: number } }>;
  onCreateEntry?: (question: string) => void;
}

export default function AIMatcherPanel({ isOpen, onClose, onMatch, onCreateEntry }: AIMatcherPanelProps) {
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<MatchResult[] | null>(null);
  const [summary, setSummary] = useState<{ totalQuestions: number; questionsWithMatches: number; gaps: number; coveragePercent: number } | null>(null);
  const [selectedMatches, setSelectedMatches] = useState<Record<string, number>>({});

  const handleAnalyze = async () => {
    if (!inputText.trim()) return;
    setIsLoading(true);
    try {
      const questions = inputText.split('\n').map(q => q.trim()).filter(q => q.length > 10);
      const result = await onMatch(questions);
      setResults(result.matches);
      setSummary(result.summary);
      const initialSelections: Record<string, number> = {};
      result.matches.forEach((m, idx) => {
        if (m.bestMatch) initialSelections[idx] = m.bestMatch.entry.id;
      });
      setSelectedMatches(initialSelections);
    } catch (err) {
      console.error('Match failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = () => {
    if (!results) return;
    const exportData = results.map((r, idx) => ({
      question: r.rfpQuestion,
      matchedAnswer: selectedMatches[idx] ? r.suggestions.find(s => s.entry.id === selectedMatches[idx])?.entry.answer : 'No match',
      confidence: r.bestMatch?.score || 0,
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rfp-matches.json';
    a.click();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg"><Sparkles className="w-5 h-5 text-purple-600" /></div>
            <div>
              <h2 className="text-lg font-semibold">AI RFP Matcher</h2>
              <p className="text-sm text-slate-500">Match RFP questions to your knowledge bank</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {!results ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Paste RFP questions (one per line)</label>
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="What security certifications do you have?&#10;How do you handle data privacy?&#10;What is your disaster recovery plan?"
                  rows={12}
                  className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none font-mono text-sm"
                />
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handleAnalyze}
                  disabled={!inputText.trim() || isLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                >
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Analyze & Match
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary */}
              {summary && (
                <div className="grid grid-cols-4 gap-4 p-4 bg-slate-50 rounded-lg">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-slate-900">{summary.totalQuestions}</p>
                    <p className="text-xs text-slate-500">Questions</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-emerald-600">{summary.questionsWithMatches}</p>
                    <p className="text-xs text-slate-500">Matched</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-amber-600">{summary.gaps}</p>
                    <p className="text-xs text-slate-500">Gaps</p>
                  </div>
                  <div className="text-center">
                    <p className="text-2xl font-bold text-purple-600">{summary.coveragePercent}%</p>
                    <p className="text-xs text-slate-500">Coverage</p>
                  </div>
                </div>
              )}

              {/* Results */}
              <div className="space-y-3">
                {results.map((result, idx) => (
                  <div key={idx} className={`p-4 rounded-lg border ${result.hasGap ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-start gap-3">
                      {result.hasGap ? (
                        <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                      ) : (
                        <Check className="w-5 h-5 text-emerald-500 flex-shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-slate-900 mb-2">{result.rfpQuestion}</p>
                        {result.suggestions.length > 0 ? (
                          <div className="space-y-2">
                            {result.suggestions.slice(0, 3).map((suggestion) => (
                              <label key={suggestion.entry.id} className="flex items-start gap-2 p-2 rounded hover:bg-slate-100 cursor-pointer">
                                <input
                                  type="radio"
                                  name={`match-${idx}`}
                                  checked={selectedMatches[idx] === suggestion.entry.id}
                                  onChange={() => setSelectedMatches({ ...selectedMatches, [idx]: suggestion.entry.id })}
                                  className="mt-1"
                                />
                                <div className="flex-1">
                                  <p className="text-sm text-slate-700">{suggestion.entry.question}</p>
                                  <p className="text-xs text-slate-500 line-clamp-2 mt-1">{suggestion.entry.answer.replace(/<[^>]*>/g, '').substring(0, 150)}...</p>
                                </div>
                                <span className={`text-xs px-2 py-0.5 rounded-full ${suggestion.score > 0.7 ? 'bg-emerald-100 text-emerald-700' : suggestion.score > 0.4 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                                  {Math.round(suggestion.score * 100)}%
                                </span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-sm text-amber-600">No matches found</span>
                            {onCreateEntry && (
                              <button onClick={() => onCreateEntry(result.rfpQuestion)} className="text-xs text-purple-600 hover:text-purple-700 underline">
                                Create new entry
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {results && (
          <div className="flex items-center justify-between p-4 border-t border-slate-200 bg-slate-50">
            <button onClick={() => { setResults(null); setSummary(null); setInputText(''); }} className="text-sm text-slate-600 hover:text-slate-900">
              Start Over
            </button>
            <div className="flex items-center gap-3">
              <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-white">
                <Download className="w-4 h-4" />Export
              </button>
              <button className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700">
                <Copy className="w-4 h-4" />Copy Selected
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
