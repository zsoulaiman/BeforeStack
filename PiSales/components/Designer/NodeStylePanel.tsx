"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Palette, Square } from 'lucide-react';

export interface NodeStyleConfig {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  shadowSize: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  labelColor: string;
  labelSize: number;
  iconSize: number;
}

interface NodeStylePanelProps {
  selectedNodeId: string | null;
  currentStyle?: NodeStyleConfig;
  onStyleChange: (nodeId: string, style: NodeStyleConfig) => void;
  onClose?: () => void;
}

const NODE_COLORS = [
  { name: 'White', bg: '#FFFFFF', border: '#E5E7EB' },
  { name: 'Blue', bg: '#DBEAFE', border: '#3B82F6' },
  { name: 'Green', bg: '#D1FAE5', border: '#10B981' },
  { name: 'Yellow', bg: '#FEF3C7', border: '#F59E0B' },
  { name: 'Red', bg: '#FEE2E2', border: '#EF4444' },
  { name: 'Purple', bg: '#EDE9FE', border: '#8B5CF6' },
  { name: 'Pink', bg: '#FCE7F3', border: '#EC4899' },
  { name: 'Teal', bg: '#CCFBF1', border: '#14B8A6' },
  { name: 'Indigo', bg: '#E0E7FF', border: '#6366F1' },
  { name: 'Gray', bg: '#F3F4F6', border: '#6B7280' },
];

const NODE_PRESETS = [
  { name: 'Default', config: { backgroundColor: '#FFFFFF', borderColor: '#E5E7EB', borderWidth: 2, borderRadius: 16, shadowSize: 'md' as const, labelColor: '#374151', labelSize: 14, iconSize: 40 } },
  { name: 'Primary', config: { backgroundColor: '#DBEAFE', borderColor: '#3B82F6', borderWidth: 2, borderRadius: 16, shadowSize: 'lg' as const, labelColor: '#1E40AF', labelSize: 14, iconSize: 40 } },
  { name: 'Success', config: { backgroundColor: '#D1FAE5', borderColor: '#10B981', borderWidth: 2, borderRadius: 16, shadowSize: 'md' as const, labelColor: '#065F46', labelSize: 14, iconSize: 40 } },
  { name: 'Warning', config: { backgroundColor: '#FEF3C7', borderColor: '#F59E0B', borderWidth: 2, borderRadius: 16, shadowSize: 'md' as const, labelColor: '#92400E', labelSize: 14, iconSize: 40 } },
  { name: 'Danger', config: { backgroundColor: '#FEE2E2', borderColor: '#EF4444', borderWidth: 2, borderRadius: 16, shadowSize: 'md' as const, labelColor: '#991B1B', labelSize: 14, iconSize: 40 } },
  { name: 'Minimal', config: { backgroundColor: '#FFFFFF', borderColor: '#E5E7EB', borderWidth: 1, borderRadius: 8, shadowSize: 'sm' as const, labelColor: '#6B7280', labelSize: 12, iconSize: 32 } },
  { name: 'Bold', config: { backgroundColor: '#1F2937', borderColor: '#374151', borderWidth: 3, borderRadius: 20, shadowSize: 'xl' as const, labelColor: '#F9FAFB', labelSize: 16, iconSize: 48 } },
];

const BORDER_WIDTHS = [1, 2, 3, 4];
const BORDER_RADII = [0, 4, 8, 12, 16, 20, 24, 9999];
const SHADOW_SIZES = ['none', 'sm', 'md', 'lg', 'xl'] as const;
const LABEL_SIZES = [10, 12, 14, 16, 18, 20];
const ICON_SIZES = [24, 32, 40, 48, 56, 64];

const DEFAULT_STYLE: NodeStyleConfig = {
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E7EB',
  borderWidth: 2,
  borderRadius: 16,
  shadowSize: 'md',
  labelColor: '#374151',
  labelSize: 14,
  iconSize: 40,
};

export function NodeStylePanel({ 
  selectedNodeId, 
  currentStyle,
  onStyleChange,
  onClose 
}: NodeStylePanelProps) {
  const [style, setStyle] = useState<NodeStyleConfig>(currentStyle || DEFAULT_STYLE);

  useEffect(() => {
    if (currentStyle) {
      setStyle(currentStyle);
    }
  }, [currentStyle]);

  const updateStyle = (updates: Partial<NodeStyleConfig>) => {
    const newStyle = { ...style, ...updates };
    setStyle(newStyle);
    if (selectedNodeId) {
      onStyleChange(selectedNodeId, newStyle);
    }
  };

  const applyPreset = (preset: typeof NODE_PRESETS[0]) => {
    setStyle(preset.config);
    if (selectedNodeId) {
      onStyleChange(selectedNodeId, preset.config);
    }
  };

  if (!selectedNodeId) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        className="absolute right-4 top-20 w-80 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-purple-50 to-pink-50 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-purple-600" />
            <span className="font-semibold text-gray-800">Node Style</span>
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

        <div className="p-4 space-y-5 max-h-[600px] overflow-y-auto">
          {/* Presets */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Quick Presets
            </label>
            <div className="grid grid-cols-4 gap-2">
              {NODE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => applyPreset(preset)}
                  className="flex flex-col items-center gap-1 p-2 rounded-lg hover:bg-gray-50 transition-all group"
                  title={preset.name}
                >
                  <div
                    className="w-8 h-8 rounded-lg border-2 transition-transform group-hover:scale-110"
                    style={{
                      backgroundColor: preset.config.backgroundColor,
                      borderColor: preset.config.borderColor,
                      borderRadius: Math.min(preset.config.borderRadius, 8),
                    }}
                  />
                  <span className="text-[10px] text-gray-500">{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Background & Border Color */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Colors
            </label>
            <div className="grid grid-cols-5 gap-2">
              {NODE_COLORS.map((color) => (
                <button
                  key={color.name}
                  onClick={() => updateStyle({ 
                    backgroundColor: color.bg, 
                    borderColor: color.border 
                  })}
                  className={`w-10 h-10 rounded-xl border-2 transition-all duration-200 ${
                    style.backgroundColor === color.bg
                      ? 'ring-2 ring-offset-2 ring-purple-500 scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ 
                    backgroundColor: color.bg,
                    borderColor: color.border 
                  }}
                  title={color.name}
                />
              ))}
            </div>
          </div>

          {/* Border Width */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Border Width: {style.borderWidth}px
            </label>
            <div className="flex items-center gap-2">
              {BORDER_WIDTHS.map((width) => (
                <button
                  key={width}
                  onClick={() => updateStyle({ borderWidth: width })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                    style.borderWidth === width
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {width}px
                </button>
              ))}
            </div>
          </div>

          {/* Border Radius */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Border Radius: {style.borderRadius === 9999 ? 'Full' : `${style.borderRadius}px`}
            </label>
            <div className="flex items-center gap-1">
              {BORDER_RADII.map((radius) => (
                <button
                  key={radius}
                  onClick={() => updateStyle({ borderRadius: radius })}
                  className={`flex-1 py-2 rounded-lg transition-all ${
                    style.borderRadius === radius
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <div 
                    className="w-4 h-4 mx-auto border-2 border-current"
                    style={{ borderRadius: Math.min(radius, 8) }}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Shadow Size */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Shadow
            </label>
            <div className="flex items-center gap-2">
              {SHADOW_SIZES.map((shadow) => (
                <button
                  key={shadow}
                  onClick={() => updateStyle({ shadowSize: shadow })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                    style.shadowSize === shadow
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {shadow === 'none' ? 'None' : shadow.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Label Size */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Label Size: {style.labelSize}px
            </label>
            <div className="flex items-center gap-2">
              {LABEL_SIZES.map((size) => (
                <button
                  key={size}
                  onClick={() => updateStyle({ labelSize: size })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                    style.labelSize === size
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Icon Size */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Icon Size: {style.iconSize}px
            </label>
            <div className="flex items-center gap-2">
              {ICON_SIZES.map((size) => (
                <button
                  key={size}
                  onClick={() => updateStyle({ iconSize: size })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                    style.iconSize === size
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Preview */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Preview
            </label>
            <div className="bg-gray-100 rounded-xl p-6 flex items-center justify-center">
              <div
                className={`flex flex-col items-center justify-center p-4 transition-all ${
                  style.shadowSize === 'none' ? '' :
                  style.shadowSize === 'sm' ? 'shadow-sm' :
                  style.shadowSize === 'md' ? 'shadow-md' :
                  style.shadowSize === 'lg' ? 'shadow-lg' : 'shadow-xl'
                }`}
                style={{
                  backgroundColor: style.backgroundColor,
                  borderColor: style.borderColor,
                  borderWidth: style.borderWidth,
                  borderStyle: 'solid',
                  borderRadius: style.borderRadius,
                  width: 120,
                  height: 100,
                }}
              >
                <div
                  className="bg-gray-200 rounded-lg mb-2 flex items-center justify-center"
                  style={{ width: style.iconSize, height: style.iconSize }}
                >
                  <Square className="w-1/2 h-1/2 text-gray-400" />
                </div>
                <span
                  className="font-medium text-center"
                  style={{ 
                    color: style.labelColor,
                    fontSize: style.labelSize 
                  }}
                >
                  Service
                </span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

export default NodeStylePanel;
