"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { 
  Search, X, PenTool, FileText, Library, BookOpen, 
  Briefcase, FolderOpen, ArrowRight, Clock, Command
} from "lucide-react";

interface SearchResult {
  id: string | number;
  title: string;
  type: string;
  subtitle: string;
  path: string;
  date?: string;
}

const TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string; label: string }> = {
  architecture: { icon: PenTool, color: "text-blue-600", bg: "bg-blue-50", label: "Architecture" },
  deal: { icon: Briefcase, color: "text-green-600", bg: "bg-green-50", label: "Deal" },
  knowledge: { icon: Library, color: "text-purple-600", bg: "bg-purple-50", label: "Knowledge" },
  pattern: { icon: BookOpen, color: "text-amber-600", bg: "bg-amber-50", label: "Pattern" },
  documentation: { icon: FileText, color: "text-orange-600", bg: "bg-orange-50", label: "Documentation" },
  project: { icon: FolderOpen, color: "text-slate-600", bg: "bg-slate-100", label: "Project" },
};

const QUICK_LINKS = [
  { label: "New Architecture", path: "/design-architecture/designer?new=1", icon: PenTool },
  { label: "Knowledge Bank", path: "/platform/knowledge-bank", icon: Library },
  { label: "Presales Cycle", path: "/platform/presales-cycle", icon: Briefcase },
  { label: "Documentation", path: "/platform/documentation", icon: FileText },
  { label: "Dashboard", path: "/platform/dashboard", icon: FolderOpen },
];

export default function GlobalSearch() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Open/close with Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen(prev => !prev);
      }
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setQuery("");
      setResults([]);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  // Debounced search
  const doSearch = useCallback(async (q: string) => {
    if (q.length < 2) {
      setResults([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.results || []);
      }
    } catch {
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(query), 250);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, doSearch]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const totalItems = query.length < 2 ? QUICK_LINKS.length : results.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % Math.max(totalItems, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + Math.max(totalItems, 1)) % Math.max(totalItems, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (query.length < 2) {
        const quickLink = QUICK_LINKS[selectedIndex];
        if (quickLink) {
          router.push(quickLink.path);
          setIsOpen(false);
        }
      } else {
        const result = results[selectedIndex];
        if (result) {
          router.push(result.path);
          setIsOpen(false);
        }
      }
    }
  };

  const navigateTo = (path: string) => {
    router.push(path);
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh]">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={() => setIsOpen(false)}
        onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setIsOpen(false); }}
      />
      
      {/* Search Dialog */}
      <div className="relative w-full max-w-2xl mx-4 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100">
          <Search className="w-5 h-5 text-slate-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search architectures, deals, knowledge, docs..."
            className="flex-1 text-base text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
          />
          {query && (
            <button onClick={() => setQuery("")} className="p-1 hover:bg-slate-100 rounded-lg">
              <X className="w-4 h-4 text-slate-400" />
            </button>
          )}
          <kbd className="hidden sm:flex items-center gap-1 px-2 py-1 bg-slate-100 rounded-lg text-xs text-slate-500 font-medium">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[400px] overflow-y-auto">
          {query.length < 2 ? (
            /* Quick Links */
            <div className="p-3">
              <p className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">Quick Navigation</p>
              {QUICK_LINKS.map((link, i) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.path}
                    onClick={() => navigateTo(link.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      i === selectedIndex ? 'bg-amber-50 text-amber-800' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                      i === selectedIndex ? 'bg-amber-100' : 'bg-slate-100'
                    }`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-medium">{link.label}</span>
                    <ArrowRight className={`w-4 h-4 ml-auto ${i === selectedIndex ? 'text-amber-500' : 'text-slate-300'}`} />
                  </button>
                );
              })}
            </div>
          ) : isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <span className="ml-3 text-sm text-slate-500">Searching...</span>
            </div>
          ) : results.length > 0 ? (
            <div className="p-3">
              <p className="px-3 py-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {results.length} result{results.length !== 1 ? 's' : ''} found
              </p>
              {results.map((result, i) => {
                const config = TYPE_CONFIG[result.type] ?? TYPE_CONFIG.project;
                const Icon = config!.icon;
                return (
                  <button
                    key={`${result.type}-${result.id}`}
                    onClick={() => navigateTo(result.path)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      i === selectedIndex ? 'bg-amber-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${config!.bg}`}>
                      <Icon className={`w-4 h-4 ${config!.color}`} />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-sm font-medium text-slate-800 truncate">{result.title}</p>
                      <p className="text-xs text-slate-500 truncate">{result.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${config!.bg} ${config!.color}`}>
                        {config!.label}
                      </span>
                      {result.date && (
                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                          <Clock className="w-3 h-3" />
                          {new Date(result.date).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12">
              <Search className="w-10 h-10 text-slate-200 mb-3" />
              <p className="text-sm font-medium text-slate-600">No results for &quot;{query}&quot;</p>
              <p className="text-xs text-slate-400 mt-1">Try a different search term</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">↑↓</kbd> Navigate</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">↵</kbd> Open</span>
            <span className="flex items-center gap-1"><kbd className="px-1.5 py-0.5 bg-white border border-slate-200 rounded text-[10px]">esc</kbd> Close</span>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Command className="w-3 h-3" />
            <span>K to search</span>
          </div>
        </div>
      </div>
    </div>
  );
}
