"use client";

import { useState } from 'react';
import { useReactFlow } from '@xyflow/react';

interface ConnectionStyle {
  id: string;
  name: string;
  preview: string;
  description: string;
}

const connectionStyles: ConnectionStyle[] = [
  { 
    id: 'elbow', 
    name: 'Elbow', 
    preview: 'M 15,15 L 15,35 L 65,35 L 65,55',
    description: 'Clean 90° angles'
  },
  { 
    id: 'curved', 
    name: 'Curved', 
    preview: 'M 15,15 Q 40,50 65,55',
    description: 'Smooth bezier curves'
  },
  { 
    id: 'straight', 
    name: 'Straight', 
    preview: 'M 15,15 L 65,55',
    description: 'Direct path'
  },
  { 
    id: 'step', 
    name: 'Step', 
    preview: 'M 15,15 L 40,15 L 40,55 L 65,55',
    description: 'Stepped routing'
  },
];

interface ConnectionStylePickerProps {
  selectedEdgeId: string | null;
  onStyleChange?: (style: string) => void;
}

export function ConnectionStylePicker({ 
  selectedEdgeId, 
  onStyleChange 
}: ConnectionStylePickerProps) {
  const [currentStyle, setCurrentStyle] = useState('elbow');
  const { setEdges } = useReactFlow();

  if (!selectedEdgeId) return null;

  const handleStyleChange = (styleId: string) => {
    setCurrentStyle(styleId);
    
    // Update the edge style
    setEdges(edges => edges.map(edge => {
      if (edge.id === selectedEdgeId) {
        return {
          ...edge,
          data: { ...edge.data, connectionStyle: styleId },
        };
      }
      return edge;
    }));
    
    onStyleChange?.(styleId);
  };

  return (
    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-white rounded-2xl shadow-2xl border border-gray-200 p-4 z-50 animate-in slide-in-from-bottom duration-300">
      <div className="text-xs font-semibold text-gray-500 mb-3 text-center uppercase tracking-wide">
        Connection Style
      </div>
      
      <div className="grid grid-cols-4 gap-3">
        {connectionStyles.map(style => (
          <button
            key={style.id}
            onClick={() => handleStyleChange(style.id)}
            className={`relative group flex flex-col items-center p-3 rounded-xl transition-all duration-200 ${
              currentStyle === style.id
                ? 'bg-blue-50 border-2 border-blue-500 shadow-md scale-105'
                : 'bg-gray-50 border-2 border-transparent hover:border-gray-300 hover:bg-gray-100'
            }`}
          >
            {/* Preview SVG */}
            <svg width="60" height="50" viewBox="0 0 80 70" className="mb-2">
              {/* Connection line */}
              <path
                d={style.preview}
                fill="none"
                stroke={currentStyle === style.id ? '#3B82F6' : '#9CA3AF'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Start node indicator */}
              <rect
                x="5"
                y="5"
                width="20"
                height="16"
                rx="3"
                fill={currentStyle === style.id ? '#DBEAFE' : '#F3F4F6'}
                stroke={currentStyle === style.id ? '#3B82F6' : '#D1D5DB'}
                strokeWidth="1.5"
              />
              {/* End node indicator */}
              <rect
                x="55"
                y="49"
                width="20"
                height="16"
                rx="3"
                fill={currentStyle === style.id ? '#DBEAFE' : '#F3F4F6'}
                stroke={currentStyle === style.id ? '#3B82F6' : '#D1D5DB'}
                strokeWidth="1.5"
              />
              {/* Arrow marker */}
              <polygon
                points="65,55 60,52 60,58"
                fill={currentStyle === style.id ? '#3B82F6' : '#9CA3AF'}
              />
            </svg>
            
            <div className={`text-xs font-medium ${
              currentStyle === style.id ? 'text-blue-700' : 'text-gray-700'
            }`}>
              {style.name}
            </div>
            
            {/* Tooltip */}
            <div className="absolute bottom-full mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              {style.description}
            </div>
            
            {/* Selected indicator */}
            {currentStyle === style.id && (
              <div className="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
      
      <div className="mt-3 pt-3 border-t border-gray-100 flex justify-center">
        <p className="text-[10px] text-gray-400">
          Select a style for the connection
        </p>
      </div>
    </div>
  );
}
