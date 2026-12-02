'use client';

import React, { useState } from 'react';
import { Code2, Eye, ChevronRight, Layers, Download } from 'lucide-react';
import { Node, Edge } from '@xyflow/react';

interface ArchitecturePreviewCardDarkProps {
  name: string;
  nodes: Node[];
  edges: Edge[];
  timestamp?: string;
  onView?: () => void;
  onMoveToCanvas?: () => void;
  onDownload?: () => void;
  isLatest?: boolean;
  version?: string;
}

export default function ArchitecturePreviewCardDark({
  name,
  nodes,
  edges,
  timestamp,
  onView,
  onMoveToCanvas,
  onDownload,
  isLatest = true,
  version
}: ArchitecturePreviewCardDarkProps) {
  const [isHovered, setIsHovered] = useState(false);

  const serviceCount = nodes.length;
  const connectionCount = edges.length;

  // Get unique clusters
  const clusters = [...new Set(nodes.map(n => n.data?.cluster).filter(Boolean))];

  return (
    <div
      className={`
        mt-4 border rounded-xl overflow-hidden transition-all duration-200
        ${isHovered ? 'border-amber-500/50 shadow-lg shadow-amber-500/10' : 'border-white/10'}
        ${isLatest ? 'bg-gradient-to-r from-amber-500/10 to-orange-500/10' : 'bg-white/5'}
      `}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isLatest ? 'bg-amber-500/20' : 'bg-white/10'}`}>
            <Layers className={`w-4 h-4 ${isLatest ? 'text-amber-500' : 'text-slate-400'}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-medium text-white text-sm">{name}</h4>
              {version && (
                <span className="text-xs px-2 py-0.5 bg-white/10 text-slate-300 rounded-full">
                  {version}
                </span>
              )}
              {isLatest && (
                <span className="text-xs px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded-full font-medium">
                  Latest
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Cloud Architecture • {serviceCount} services • {connectionCount} connections
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {onDownload && (
            <button
              onClick={onDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
          {onView && (
            <button
              onClick={onView}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          )}
          {onMoveToCanvas && (
            <button
              onClick={onMoveToCanvas}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 rounded-lg transition-colors"
            >
              Open Canvas
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Preview Content */}
      <div className="px-4 py-3">
        {/* Cluster badges */}
        {clusters.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {clusters.slice(0, 5).map((cluster, idx) => (
              <span
                key={idx}
                className="text-xs px-2 py-1 bg-white/5 border border-white/10 rounded-md text-slate-300"
              >
                {String(cluster)}
              </span>
            ))}
            {clusters.length > 5 && (
              <span className="text-xs px-2 py-1 bg-white/10 rounded-md text-slate-400">
                +{clusters.length - 5} more
              </span>
            )}
          </div>
        )}

        {/* Mini service list */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {nodes.slice(0, 6).map((node, idx) => (
            <div
              key={node.id || idx}
              className="flex items-center gap-2 px-2 py-1.5 bg-white/5 rounded-lg border border-white/5 text-xs text-slate-300"
            >
              <Code2 className="w-3 h-3 text-slate-500 flex-shrink-0" />
              <span className="truncate">{String(node.data?.label || node.id)}</span>
            </div>
          ))}
          {nodes.length > 6 && (
            <div className="flex items-center justify-center px-2 py-1.5 bg-white/10 rounded-lg text-xs text-slate-400">
              +{nodes.length - 6} more services
            </div>
          )}
        </div>

        {/* Timestamp */}
        {timestamp && (
          <p className="mt-3 text-xs text-slate-500">
            Generated {new Date(timestamp).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
