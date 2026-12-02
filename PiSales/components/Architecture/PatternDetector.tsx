"use client";

import React from 'react';
import { 
  detectArchitecturePatterns, 
  ARCHITECTURE_PATTERNS
} from '@/lib/serviceMetadata';
// Icons not needed for simplified design

interface PatternDetectorProps {
  serviceKeys: string[];
  showDetails?: boolean;
}

export default function PatternDetector({ 
  serviceKeys, 
  showDetails = true 
}: PatternDetectorProps) {
  const detectedPatterns = detectArchitecturePatterns(serviceKeys);
  
  if (detectedPatterns.length === 0) {
    return null;
  }
  
  return (
    <div className="space-y-2">
      {detectedPatterns.map((patternKey) => {
        const pattern = ARCHITECTURE_PATTERNS[patternKey];
        return (
          <div 
            key={patternKey}
            className="flex items-start gap-3 p-3 rounded-xl bg-white border border-gray-100"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0 shadow-sm">
              <span className="text-lg text-white">{pattern.icon}</span>
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-semibold text-gray-900 text-sm">{pattern.name}</h4>
              {showDetails && (
                <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{pattern.description}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Compact badge version
export function PatternBadges({ serviceKeys }: { serviceKeys: string[] }) {
  const detectedPatterns = detectArchitecturePatterns(serviceKeys);
  
  if (detectedPatterns.length === 0) return null;
  
  return (
    <div className="flex flex-wrap gap-1.5">
      {detectedPatterns.map((patternKey) => {
        const pattern = ARCHITECTURE_PATTERNS[patternKey];
        return (
          <span
            key={patternKey}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium bg-purple-100 text-purple-700"
            title={pattern.description}
          >
            <span>{pattern.icon}</span>
            {pattern.name}
          </span>
        );
      })}
    </div>
  );
}
