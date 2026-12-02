"use client";

import { useState, useEffect } from "react";
import { Search, Sparkles, X } from "lucide-react";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onModeChange?: (mode: 'text' | 'semantic') => void;
  mode?: 'text' | 'semantic';
  placeholder?: string;
}

export default function SearchBar({
  value,
  onChange,
  onModeChange,
  mode = 'text',
  placeholder = "Search questions or answers...",
}: SearchBarProps) {
  const [localValue, setLocalValue] = useState(value);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localValue !== value) {
        onChange(localValue);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localValue, onChange, value]);

  // Sync external value changes
  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  return (
    <div className="flex-1 min-w-[300px]">
      <div className="relative flex items-center bg-white border border-slate-200 rounded-xl hover:border-slate-300 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-100 transition-all">
        {/* Search Icon */}
        <div className="pl-4 pr-2">
          <Search className="w-5 h-5 text-slate-400" />
        </div>

        {/* Input */}
        <input
          type="text"
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          placeholder={placeholder}
          className="flex-1 py-2.5 pr-2 bg-transparent outline-none text-slate-900 placeholder:text-slate-400"
        />

        {/* Clear Button */}
        {localValue && (
          <button
            onClick={() => { setLocalValue(''); onChange(''); }}
            className="p-1.5 mr-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* AI Mode Toggle */}
        {onModeChange && (
          <div className="flex items-center border-l border-slate-200 pl-2 pr-2">
            <button
              onClick={() => onModeChange(mode === 'text' ? 'semantic' : 'text')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                mode === 'semantic'
                  ? 'bg-purple-100 text-purple-700'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
              title={mode === 'semantic' ? 'AI-powered semantic search' : 'Standard text search'}
            >
              <Sparkles className={`w-4 h-4 ${mode === 'semantic' ? 'text-purple-500' : ''}`} />
              <span className="hidden sm:inline">
                {mode === 'semantic' ? 'AI' : 'Text'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
