"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Palette, ArrowRight, Circle, Diamond, Minus } from 'lucide-react';

export interface EdgeStyleConfig {
  strokeColor: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  animated: boolean;
  label?: string;
  labelBgColor?: string;
  markerStart?: 'none' | 'arrow' | 'circle' | 'diamond';
  markerEnd?: 'none' | 'arrow' | 'arrowclosed' | 'circle' | 'diamond';
}

interface EdgeStylePanelProps {
  selectedEdgeId: string | null;
  currentStyle?: EdgeStyleConfig;
  onStyleChange: (edgeId: string, style: EdgeStyleConfig) => void;
  onClose?: () => void;
}

const EDGE_COLORS = [
  { name: 'Blue', value: '#3B82F6' },
  { name: 'Green', value: '#10B981' },
  { name: 'Red', value: '#EF4444' },
  { name: 'Orange', value: '#F59E0B' },
  { name: 'Purple', value: '#8B5CF6' },
  { name: 'Gray', value: '#6B7280' },
  { name: 'Teal', value: '#14B8A6' },
  { name: 'Pink', value: '#EC4899' },
  { name: 'Indigo', value: '#6366F1' },
  { name: 'Cyan', value: '#06B6D4' },
];

const STROKE_WIDTHS = [1, 1.5, 2, 2.5, 3, 4, 5];

const STROKE_STYLES: { name: string; value: 'solid' | 'dashed' | 'dotted'; preview: string }[] = [
  { name: 'Solid', value: 'solid', preview: '────────' },
  { name: 'Dashed', value: 'dashed', preview: '── ── ──' },
  { name: 'Dotted', value: 'dotted', preview: '• • • • • •' },
];

const MARKER_OPTIONS = [
  { name: 'None', value: 'none', icon: <Minus className="w-4 h-4" /> },
  { name: 'Arrow', value: 'arrow', icon: <ArrowRight className="w-4 h-4" /> },
  { name: 'Arrow Closed', value: 'arrowclosed', icon: <ArrowRight className="w-4 h-4 fill-current" /> },
  { name: 'Circle', value: 'circle', icon: <Circle className="w-4 h-4" /> },
  { name: 'Diamond', value: 'diamond', icon: <Diamond className="w-4 h-4" /> },
];

const DEFAULT_STYLE: EdgeStyleConfig = {
  strokeColor: '#3B82F6',
  strokeWidth: 2.5,
  strokeStyle: 'solid',
  animated: false,
  label: '',
  labelBgColor: '#ffffff',
  markerStart: 'none',
  markerEnd: 'arrowclosed',
};

export function EdgeStylePanel({ 
  selectedEdgeId, 
  currentStyle,
  onStyleChange,
  onClose 
}: EdgeStylePanelProps) {
  const [style, setStyle] = useState<EdgeStyleConfig>(currentStyle || DEFAULT_STYLE);

  useEffect(() => {
    if (currentStyle) {
      setStyle(currentStyle);
    }
  }, [currentStyle]);

  const updateStyle = (updates: Partial<EdgeStyleConfig>) => {
    const newStyle = { ...style, ...updates };
    setStyle(newStyle);
    if (selectedEdgeId) {
      onStyleChange(selectedEdgeId, newStyle);
    }
  };

  if (!selectedEdgeId) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        className="absolute right-4 top-20 w-72 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-blue-600" />
            <span className="font-semibold text-gray-800">Edge Style</span>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/50 transition-colors"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-5 max-h-[500px] overflow-y-auto">
          {/* Color Selection */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Stroke Color
            </label>
            <div className="grid grid-cols-5 gap-2">
              {EDGE_COLORS.map((color) => (
                <button
                  key={color.value}
                  onClick={() => updateStyle({ strokeColor: color.value })}
                  className={`w-10 h-10 rounded-xl transition-all duration-200 ${
                    style.strokeColor === color.value
                      ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.value }}
                  title={color.name}
                />
              ))}
            </div>
          </div>

          {/* Stroke Width */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Stroke Width: {style.strokeWidth}px
            </label>
            <div className="flex items-center gap-2">
              {STROKE_WIDTHS.map((width) => (
                <button
                  key={width}
                  onClick={() => updateStyle({ strokeWidth: width })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                    style.strokeWidth === width
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {width}
                </button>
              ))}
            </div>
          </div>

          {/* Stroke Style */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Stroke Style
            </label>
            <div className="space-y-2">
              {STROKE_STYLES.map((strokeStyle) => (
                <button
                  key={strokeStyle.value}
                  onClick={() => updateStyle({ strokeStyle: strokeStyle.value })}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all ${
                    style.strokeStyle === strokeStyle.value
                      ? 'bg-blue-50 border-2 border-blue-500'
                      : 'bg-gray-50 border-2 border-transparent hover:bg-gray-100'
                  }`}
                >
                  <span className="text-sm font-medium text-gray-700">{strokeStyle.name}</span>
                  <span className="text-gray-400 font-mono text-xs">{strokeStyle.preview}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Animation Toggle */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Animation
            </label>
            <button
              onClick={() => updateStyle({ animated: !style.animated })}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${
                style.animated
                  ? 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span className="font-medium">Animated Flow</span>
              <div className={`w-12 h-6 rounded-full transition-all ${
                style.animated ? 'bg-white/30' : 'bg-gray-300'
              }`}>
                <div className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                  style.animated ? 'translate-x-6' : 'translate-x-0.5'
                } mt-0.5`} />
              </div>
            </button>
          </div>

          {/* Markers */}
          <div className="grid grid-cols-2 gap-4">
            {/* Start Marker */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Start Marker
              </label>
              <div className="space-y-1">
                {MARKER_OPTIONS.slice(0, 4).map((marker) => (
                  <button
                    key={`start-${marker.value}`}
                    onClick={() => updateStyle({ markerStart: marker.value as any })}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-all ${
                      style.markerStart === marker.value
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {marker.icon}
                    <span>{marker.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* End Marker */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                End Marker
              </label>
              <div className="space-y-1">
                {MARKER_OPTIONS.map((marker) => (
                  <button
                    key={`end-${marker.value}`}
                    onClick={() => updateStyle({ markerEnd: marker.value as any })}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs transition-all ${
                      style.markerEnd === marker.value
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {marker.icon}
                    <span>{marker.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Label */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Edge Label
            </label>
            <input
              type="text"
              value={style.label || ''}
              onChange={(e) => updateStyle({ label: e.target.value })}
              placeholder="Enter label text..."
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Preview */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Preview
            </label>
            <div className="bg-gray-50 rounded-xl p-4 flex items-center justify-center">
              <svg width="200" height="40" viewBox="0 0 200 40">
                <defs>
                  {style.markerEnd === 'arrowclosed' && (
                    <marker
                      id="preview-arrow"
                      markerWidth="10"
                      markerHeight="10"
                      refX="9"
                      refY="3"
                      orient="auto"
                      markerUnits="strokeWidth"
                    >
                      <path d="M0,0 L0,6 L9,3 z" fill={style.strokeColor} />
                    </marker>
                  )}
                  {style.markerEnd === 'circle' && (
                    <marker
                      id="preview-circle"
                      markerWidth="8"
                      markerHeight="8"
                      refX="4"
                      refY="4"
                      orient="auto"
                    >
                      <circle cx="4" cy="4" r="3" fill={style.strokeColor} />
                    </marker>
                  )}
                </defs>
                <path
                  d="M 20 20 L 180 20"
                  stroke={style.strokeColor}
                  strokeWidth={style.strokeWidth}
                  strokeDasharray={
                    style.strokeStyle === 'dashed' ? '8 4' :
                    style.strokeStyle === 'dotted' ? '2 2' : 'none'
                  }
                  fill="none"
                  markerEnd={
                    style.markerEnd === 'arrowclosed' ? 'url(#preview-arrow)' :
                    style.markerEnd === 'circle' ? 'url(#preview-circle)' : undefined
                  }
                  className={style.animated ? 'animate-pulse' : ''}
                />
                {style.label && (
                  <text
                    x="100"
                    y="15"
                    textAnchor="middle"
                    className="text-xs fill-gray-600"
                  >
                    {style.label}
                  </text>
                )}
              </svg>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export default EdgeStylePanel;
