"use client";

import React, { useState } from 'react';
import { ChevronDown, Shapes, GitMerge, Server, ArrowRight, Layout } from 'lucide-react';

// Shape definition for ReactFlow
export interface ReactFlowShapeDefinition {
  id: string;
  name: string;
  category: string;
  defaultWidth: number;
  defaultHeight: number;
  shapeType: string;
  preview: React.ReactNode;
}

// Category definitions
export const SHAPE_CATEGORIES: Record<string, { name: string; icon: React.ReactNode }> = {
  basic: { name: 'Basic Shapes', icon: <Shapes className="w-4 h-4" /> },
  flowchart: { name: 'Flowchart', icon: <GitMerge className="w-4 h-4" /> },
  network: { name: 'Network', icon: <Server className="w-4 h-4" /> },
  arrows: { name: 'Arrows', icon: <ArrowRight className="w-4 h-4" /> },
  ui: { name: 'UI Elements', icon: <Layout className="w-4 h-4" /> },
};

// Shape library with previews
export const REACTFLOW_SHAPES: ReactFlowShapeDefinition[] = [
  // === BASIC SHAPES ===
  {
    id: 'rectangle',
    name: 'Rectangle',
    category: 'basic',
    shapeType: 'rectangle',
    defaultWidth: 100,
    defaultHeight: 80,
    preview: <rect x="2" y="2" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'rounded_rectangle',
    name: 'Rounded Rectangle',
    category: 'basic',
    shapeType: 'rounded_rectangle',
    defaultWidth: 100,
    defaultHeight: 80,
    preview: <rect x="2" y="2" width="28" height="28" rx="6" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'circle',
    name: 'Circle',
    category: 'basic',
    shapeType: 'circle',
    defaultWidth: 100,
    defaultHeight: 100,
    preview: <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'triangle',
    name: 'Triangle',
    category: 'basic',
    shapeType: 'triangle',
    defaultWidth: 100,
    defaultHeight: 100,
    preview: <path d="M16 2 L30 30 L2 30 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'diamond',
    name: 'Diamond',
    category: 'basic',
    shapeType: 'diamond',
    defaultWidth: 100,
    defaultHeight: 100,
    preview: <path d="M16 2 L30 16 L16 30 L2 16 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'hexagon',
    name: 'Hexagon',
    category: 'basic',
    shapeType: 'hexagon',
    defaultWidth: 100,
    defaultHeight: 100,
    preview: <path d="M8 2 L24 2 L32 16 L24 30 L8 30 L0 16 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'cylinder',
    name: 'Cylinder',
    category: 'basic',
    shapeType: 'cylinder',
    defaultWidth: 80,
    defaultHeight: 100,
    preview: (
      <g>
        <ellipse cx="16" cy="6" rx="12" ry="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M4 6 L4 26 A12 4 0 0 0 28 26 L28 6" fill="none" stroke="currentColor" strokeWidth="2" />
      </g>
    ),
  },
  {
    id: 'cloud',
    name: 'Cloud',
    category: 'basic',
    shapeType: 'cloud',
    defaultWidth: 120,
    defaultHeight: 80,
    preview: <path d="M8 22 C4 22 2 19 2 16 C2 13 4 10 8 10 C8 6 12 3 17 3 C22 3 25 6 26 10 C30 10 32 13 32 17 C32 21 29 24 25 24 L8 24 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },

  // === FLOWCHART ===
  {
    id: 'process',
    name: 'Process',
    category: 'flowchart',
    shapeType: 'rectangle',
    defaultWidth: 120,
    defaultHeight: 60,
    preview: <rect x="2" y="6" width="28" height="20" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'decision',
    name: 'Decision',
    category: 'flowchart',
    shapeType: 'diamond',
    defaultWidth: 100,
    defaultHeight: 80,
    preview: <path d="M16 2 L30 16 L16 30 L2 16 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'terminator',
    name: 'Terminator',
    category: 'flowchart',
    shapeType: 'capsule',
    defaultWidth: 120,
    defaultHeight: 60,
    preview: <rect x="2" y="6" width="28" height="20" rx="10" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'data',
    name: 'Data (I/O)',
    category: 'flowchart',
    shapeType: 'parallelogram',
    defaultWidth: 120,
    defaultHeight: 60,
    preview: <path d="M8 6 L30 6 L24 26 L2 26 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'document',
    name: 'Document',
    category: 'flowchart',
    shapeType: 'document',
    defaultWidth: 100,
    defaultHeight: 80,
    preview: <path d="M2 2 L30 2 L30 24 Q16 32 2 24 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },

  // === ARROWS ===
  {
    id: 'arrow_right',
    name: 'Arrow Right',
    category: 'arrows',
    shapeType: 'arrow_right',
    defaultWidth: 100,
    defaultHeight: 40,
    preview: <path d="M2 12 L18 12 L18 6 L30 16 L18 26 L18 20 L2 20 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },
  {
    id: 'arrow_left',
    name: 'Arrow Left',
    category: 'arrows',
    shapeType: 'arrow_left',
    defaultWidth: 100,
    defaultHeight: 40,
    preview: <path d="M30 12 L14 12 L14 6 L2 16 L14 26 L14 20 L30 20 Z" fill="none" stroke="currentColor" strokeWidth="2" />,
  },

  // === NETWORK ===
  {
    id: 'server',
    name: 'Server',
    category: 'network',
    shapeType: 'server',
    defaultWidth: 60,
    defaultHeight: 100,
    preview: (
      <g>
        <rect x="4" y="2" width="24" height="28" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
        <line x1="8" y1="10" x2="24" y2="10" stroke="currentColor" strokeWidth="2" />
        <line x1="8" y1="22" x2="24" y2="22" stroke="currentColor" strokeWidth="2" />
        <circle cx="16" cy="16" r="2" fill="currentColor" />
      </g>
    ),
  },
  {
    id: 'database',
    name: 'Database',
    category: 'network',
    shapeType: 'cylinder',
    defaultWidth: 80,
    defaultHeight: 100,
    preview: (
      <g>
        <ellipse cx="16" cy="6" rx="12" ry="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M4 6 L4 26 A12 4 0 0 0 28 26 L28 6" fill="none" stroke="currentColor" strokeWidth="2" />
        <ellipse cx="16" cy="16" rx="12" ry="4" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2,2" />
      </g>
    ),
  },
  {
    id: 'router',
    name: 'Router',
    category: 'network',
    shapeType: 'router',
    defaultWidth: 80,
    defaultHeight: 80,
    preview: (
      <g>
        <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="2" />
        <line x1="6" y1="16" x2="26" y2="16" stroke="currentColor" strokeWidth="2" />
        <line x1="16" y1="6" x2="16" y2="26" stroke="currentColor" strokeWidth="2" />
        <line x1="8" y1="8" x2="24" y2="24" stroke="currentColor" strokeWidth="1.5" />
        <line x1="24" y1="8" x2="8" y2="24" stroke="currentColor" strokeWidth="1.5" />
      </g>
    ),
  },

  // === UI ELEMENTS ===
  {
    id: 'container_rect',
    name: 'Container',
    category: 'ui',
    shapeType: 'container',
    defaultWidth: 200,
    defaultHeight: 150,
    preview: <rect x="2" y="2" width="28" height="28" rx="2" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4,2" />,
  },
  {
    id: 'browser_window',
    name: 'Browser',
    category: 'ui',
    shapeType: 'browser',
    defaultWidth: 200,
    defaultHeight: 150,
    preview: (
      <g>
        <rect x="2" y="2" width="28" height="28" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
        <line x1="2" y1="10" x2="30" y2="10" stroke="currentColor" strokeWidth="2" />
        <circle cx="7" cy="6" r="1.5" fill="#FF5F57" />
        <circle cx="12" cy="6" r="1.5" fill="#FFBD2E" />
        <circle cx="17" cy="6" r="1.5" fill="#28C840" />
      </g>
    ),
  },
];

interface ReactFlowShapeLibraryProps {
  onShapeDragStart?: (shape: ReactFlowShapeDefinition, event: React.DragEvent) => void;
  defaultExpanded?: string[];
}

export default function ReactFlowShapeLibrary({ 
  onShapeDragStart,
  defaultExpanded = ['basic', 'flowchart']
}: ReactFlowShapeLibraryProps) {
  const [expandedCategories, setExpandedCategories] = useState<string[]>(defaultExpanded);

  const toggleCategory = (category: string) => {
    setExpandedCategories(prev => 
      prev.includes(category) 
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  const handleDragStart = (shape: ReactFlowShapeDefinition, event: React.DragEvent) => {
    const dragData = JSON.stringify({
      type: 'shape',
      shapeType: shape.shapeType,
      shapeId: shape.id,
      name: shape.name,
      defaultWidth: shape.defaultWidth,
      defaultHeight: shape.defaultHeight,
    });
    
    // Set multiple data types for better browser compatibility
    event.dataTransfer.setData('application/reactflow', dragData);
    event.dataTransfer.setData('text/plain', dragData);
    event.dataTransfer.effectAllowed = 'all';
    
    // Call optional callback
    onShapeDragStart?.(shape, event);
  };

  return (
    <div className="space-y-1">
      {Object.entries(SHAPE_CATEGORIES).map(([catKey, category]) => {
        const isExpanded = expandedCategories.includes(catKey);
        const shapes = REACTFLOW_SHAPES.filter(s => s.category === catKey);
        
        return (
          <div key={catKey} className="border-b border-slate-100 last:border-0">
            <button
              onClick={() => toggleCategory(catKey)}
              className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span className="flex items-center gap-2">
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${
                    isExpanded ? '' : '-rotate-90'
                  }`}
                />
                <span className="text-slate-500">{category.icon}</span>
                {category.name}
              </span>
              <span className="text-xs font-semibold text-slate-400">
                {shapes.length}
              </span>
            </button>
            
            {isExpanded && (
              <div className="grid grid-cols-4 gap-2 p-2 pb-3">
                {shapes.map(shape => (
                  <button
                    key={shape.id}
                    draggable
                    onDragStart={(e) => handleDragStart(shape, e)}
                    className="group flex flex-col items-center gap-1 rounded-lg p-2 transition-all hover:bg-slate-100 cursor-grab active:cursor-grabbing"
                    title={`${shape.name} - Drag to canvas`}
                  >
                    <svg
                      width="32"
                      height="32"
                      viewBox="0 0 32 32"
                      className="text-slate-500 group-hover:text-slate-700"
                    >
                      {shape.preview}
                    </svg>
                    <span className="text-[10px] text-slate-500 group-hover:text-slate-700 truncate w-full text-center">
                      {shape.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
