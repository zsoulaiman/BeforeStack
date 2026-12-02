"use client";

import { useEffect, useRef } from 'react';
import { User, Bot } from 'lucide-react';

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
  isDiana: boolean;
}

interface TranscriptionViewProps {
  transcript: TranscriptEntry[];
  currentDianaText?: string;
}

export function TranscriptionView({ transcript, currentDianaText }: TranscriptionViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new entries arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcript, currentDianaText]);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div 
      ref={scrollRef}
      className="h-64 overflow-y-auto space-y-3 p-4 bg-slate-50 rounded-lg"
    >
      {transcript.length === 0 && !currentDianaText && (
        <div className="text-center text-slate-400 text-sm py-8">
          <p>Meeting transcript will appear here...</p>
        </div>
      )}

      {transcript.map((entry, index) => (
        <div
          key={index}
          className={`flex gap-3 ${entry.isDiana ? 'flex-row-reverse' : ''}`}
        >
          {/* Avatar */}
          <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
            entry.isDiana ? 'bg-indigo-100' : 'bg-slate-200'
          }`}>
            {entry.isDiana ? (
              <Bot className="w-4 h-4 text-indigo-600" />
            ) : (
              <User className="w-4 h-4 text-slate-600" />
            )}
          </div>

          {/* Message */}
          <div className={`flex-1 max-w-[80%] ${entry.isDiana ? 'text-right' : ''}`}>
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-xs font-medium ${
                entry.isDiana ? 'text-indigo-600' : 'text-slate-600'
              }`}>
                {entry.speaker}
              </span>
              <span className="text-xs text-slate-400">
                {formatTime(entry.timestamp)}
              </span>
            </div>
            <div className={`inline-block px-3 py-2 rounded-lg text-sm ${
              entry.isDiana 
                ? 'bg-indigo-100 text-indigo-900' 
                : 'bg-white border border-slate-200 text-slate-700'
            }`}>
              {entry.text}
            </div>
          </div>
        </div>
      ))}

      {/* Current Diana response (streaming) */}
      {currentDianaText && (
        <div className="flex gap-3 flex-row-reverse">
          <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-indigo-100">
            <Bot className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="flex-1 max-w-[80%] text-right">
            <div className="flex items-center gap-2 mb-1 justify-end">
              <span className="text-xs font-medium text-indigo-600">Diana</span>
              <span className="text-xs text-slate-400">now</span>
            </div>
            <div className="inline-block px-3 py-2 rounded-lg text-sm bg-indigo-100 text-indigo-900">
              {currentDianaText}
              <span className="inline-block w-1 h-4 bg-indigo-600 ml-1 animate-pulse" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
