"use client";

import { useEffect, useState } from 'react';

type DianaState = 'IDLE' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'INTERRUPTED';

interface DianaStatusProps {
  state: DianaState;
}

const stateConfig: Record<DianaState, { color: string; bgColor: string; label: string }> = {
  IDLE: { color: 'bg-slate-400', bgColor: 'bg-slate-100', label: 'Idle' },
  LISTENING: { color: 'bg-blue-500', bgColor: 'bg-blue-100', label: 'Listening...' },
  THINKING: { color: 'bg-amber-500', bgColor: 'bg-amber-100', label: 'Thinking...' },
  SPEAKING: { color: 'bg-green-500', bgColor: 'bg-green-100', label: 'Speaking...' },
  INTERRUPTED: { color: 'bg-red-500', bgColor: 'bg-red-100', label: 'Interrupted' },
};

export function DianaStatus({ state }: DianaStatusProps) {
  const config = stateConfig[state];
  const [waveformBars, setWaveformBars] = useState<number[]>([0.3, 0.5, 0.7, 0.5, 0.3]);

  // Animate waveform when speaking
  useEffect(() => {
    if (state !== 'SPEAKING') {
      setWaveformBars([0.3, 0.5, 0.7, 0.5, 0.3]);
      return;
    }

    const interval = setInterval(() => {
      setWaveformBars(prev => 
        prev.map(() => 0.2 + Math.random() * 0.8)
      );
    }, 100);

    return () => clearInterval(interval);
  }, [state]);

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-lg ${config.bgColor}`}>
      {/* Status Dot */}
      <div className="relative">
        <div className={`w-3 h-3 rounded-full ${config.color}`} />
        {(state === 'LISTENING' || state === 'SPEAKING') && (
          <div className={`absolute inset-0 w-3 h-3 rounded-full ${config.color} animate-ping opacity-75`} />
        )}
      </div>

      {/* Status Label */}
      <span className="text-sm font-medium text-slate-700">{config.label}</span>

      {/* Waveform Animation (when speaking) */}
      {state === 'SPEAKING' && (
        <div className="flex items-center gap-0.5 ml-2">
          {waveformBars.map((height, i) => (
            <div
              key={i}
              className="w-1 bg-green-500 rounded-full transition-all duration-100"
              style={{ height: `${height * 20}px` }}
            />
          ))}
        </div>
      )}

      {/* Thinking Animation */}
      {state === 'THINKING' && (
        <div className="flex items-center gap-1 ml-2">
          <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      )}
    </div>
  );
}
