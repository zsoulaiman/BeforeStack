'use client';

import React, { useState } from 'react';
import { Code2, Eye, ChevronRight, Layers, Sparkles } from 'lucide-react';
import { Node, Edge } from '@xyflow/react';

interface ArchitecturePreviewCardProps {
  name: string;
  nodes: Node[];
  edges: Edge[];
  timestamp?: string;
  onView?: () => void;
  onOpenDiana?: () => void;
  onMoveToCanvas?: () => void;
  isLatest?: boolean;
  version?: string;
}

export default function ArchitecturePreviewCard({
  name,
  nodes,
  edges,
  timestamp,
  onView,
  onOpenDiana,
  onMoveToCanvas,
  isLatest = true,
  version
}: ArchitecturePreviewCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const serviceCount = nodes.length;
  const connectionCount = edges.length;

  // Get unique clusters
  const clusters = [...new Set(nodes.map(n => n.data?.cluster).filter(Boolean))];

  return (
    <div
      className={`
        mt-4 border rounded-xl overflow-hidden transition-all duration-200
        ${isHovered ? 'border-amber-300 shadow-lg' : 'border-slate-200 shadow-sm'}
        ${isLatest ? 'bg-gradient-to-r from-amber-50 to-orange-50' : 'bg-slate-50'}
      `}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/50">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isLatest ? 'bg-amber-100' : 'bg-slate-200'}`}>
            <Layers className={`w-4 h-4 ${isLatest ? 'text-amber-600' : 'text-slate-600'}`} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="font-medium text-slate-900 text-sm">{name}</h4>
              {version && (
                <span className="text-xs px-2 py-0.5 bg-slate-200 text-slate-600 rounded-full">
                  {version}
                </span>
              )}
              {isLatest && (
                <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-medium">
                  Latest
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Cloud Architecture • {serviceCount} services • {connectionCount} connections
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {onView && (
            <button
              onClick={onView}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          )}
          {onOpenDiana && (
            <button
              onClick={onOpenDiana}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-700 hover:text-amber-900 hover:bg-amber-100 rounded-lg transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Diana Canvas
            </button>
          )}
          {onMoveToCanvas && (
            <button
              onClick={onMoveToCanvas}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-amber-500 hover:bg-amber-600 rounded-lg transition-colors"
            >
              Open in Canvas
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
                className="text-xs px-2 py-1 bg-white border border-slate-200 rounded-md text-slate-600"
              >
                {String(cluster)}
              </span>
            ))}
            {clusters.length > 5 && (
              <span className="text-xs px-2 py-1 bg-slate-100 rounded-md text-slate-500">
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
              className="flex items-center gap-2 px-2 py-1.5 bg-white rounded-lg border border-slate-100 text-xs text-slate-700"
            >
              <Code2 className="w-3 h-3 text-slate-400 flex-shrink-0" />
              <span className="truncate">{String(node.data?.label || node.id)}</span>
            </div>
          ))}
          {nodes.length > 6 && (
            <div className="flex items-center justify-center px-2 py-1.5 bg-slate-100 rounded-lg text-xs text-slate-500">
              +{nodes.length - 6} more services
            </div>
          )}
        </div>

        {/* Timestamp */}
        {timestamp && (
          <p className="mt-3 text-xs text-slate-400">
            Generated {new Date(timestamp).toLocaleString()}
          </p>
        )}
      </div>
    </div>
  );
}
