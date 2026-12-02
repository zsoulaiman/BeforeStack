"use client";

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Background, BackgroundVariant } from '@xyflow/react';
import { X, Grid3X3, Minus, Plus, Hash } from 'lucide-react';

export interface CanvasBackgroundConfig {
  variant: BackgroundVariant;
  color: string;
  gap: number;
  size: number;
}

interface CanvasBackgroundPanelProps {
  isOpen: boolean;
  config: CanvasBackgroundConfig;
  onConfigChange: (config: CanvasBackgroundConfig) => void;
  onClose: () => void;
}

const BACKGROUND_VARIANTS: { name: string; value: BackgroundVariant; icon: React.ReactNode }[] = [
  { name: 'Dots', value: BackgroundVariant.Dots, icon: <div className="grid grid-cols-3 gap-0.5">{[...Array(9)].map((_, i) => <div key={i} className="w-1 h-1 bg-current rounded-full" />)}</div> },
  { name: 'Lines', value: BackgroundVariant.Lines, icon: <Minus className="w-4 h-4" /> },
  { name: 'Cross', value: BackgroundVariant.Cross, icon: <Hash className="w-4 h-4" /> },
];

const BACKGROUND_COLORS = [
  { name: 'Gray', value: '#E5E7EB' },
  { name: 'Blue', value: '#BFDBFE' },
  { name: 'Green', value: '#BBF7D0' },
  { name: 'Purple', value: '#DDD6FE' },
  { name: 'Pink', value: '#FBCFE8' },
  { name: 'Yellow', value: '#FEF08A' },
  { name: 'Slate', value: '#CBD5E1' },
  { name: 'Zinc', value: '#A1A1AA' },
];

const SIZE_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3];

const DEFAULT_CONFIG: CanvasBackgroundConfig = {
  variant: BackgroundVariant.Dots,
  color: '#E5E7EB',
  gap: 20,
  size: 1,
};

export function CanvasBackgroundPanel({ 
  isOpen, 
  config, 
  onConfigChange, 
  onClose 
}: CanvasBackgroundPanelProps) {
  const updateConfig = (updates: Partial<CanvasBackgroundConfig>) => {
    onConfigChange({ ...config, ...updates });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="absolute top-20 left-4 w-64 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-gray-50 to-slate-50 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Grid3X3 className="w-5 h-5 text-gray-600" />
              <span className="font-semibold text-gray-800">Background</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/50 transition-colors"
            >
              <X className="w-4 h-4 text-gray-500" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Pattern Type */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Pattern
              </label>
              <div className="flex gap-2">
                {BACKGROUND_VARIANTS.map((variant) => (
                  <button
                    key={variant.value}
                    onClick={() => updateConfig({ variant: variant.value })}
                    className={`flex-1 flex flex-col items-center gap-1 p-3 rounded-xl transition-all ${
                      config.variant === variant.value
                        ? 'bg-blue-100 border-2 border-blue-500 text-blue-700'
                        : 'bg-gray-50 border-2 border-transparent text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {variant.icon}
                    <span className="text-xs font-medium">{variant.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Color */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Color
              </label>
              <div className="grid grid-cols-4 gap-2">
                {BACKGROUND_COLORS.map((color) => (
                  <button
                    key={color.value}
                    onClick={() => updateConfig({ color: color.value })}
                    className={`w-10 h-10 rounded-xl transition-all ${
                      config.color === color.value
                        ? 'ring-2 ring-offset-2 ring-blue-500 scale-110'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: color.value }}
                    title={color.name}
                  />
                ))}
              </div>
            </div>

            {/* Gap */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Gap: {config.gap}px
              </label>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateConfig({ gap: Math.max(5, config.gap - 5) })}
                  className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min="5"
                  max="50"
                  value={config.gap}
                  onChange={(e) => updateConfig({ gap: Number.parseInt(e.target.value) })}
                  className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <button
                  onClick={() => updateConfig({ gap: Math.min(50, config.gap + 5) })}
                  className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Size */}
            <div>
              <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                Size: {config.size}
              </label>
              <div className="flex gap-1">
                {SIZE_OPTIONS.map((size) => (
                  <button
                    key={size}
                    onClick={() => updateConfig({ size })}
                    className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                      config.size === size
                        ? 'bg-blue-600 text-white'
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
              <div 
                className="h-24 rounded-xl border border-gray-200 overflow-hidden"
                style={{
                  backgroundColor: '#fafafa',
                  backgroundImage: config.variant === BackgroundVariant.Dots
                    ? `radial-gradient(circle at 1px 1px, ${config.color} ${config.size}px, transparent 0)`
                    : config.variant === BackgroundVariant.Lines
                    ? `linear-gradient(${config.color} ${config.size}px, transparent ${config.size}px)`
                    : `linear-gradient(${config.color} ${config.size}px, transparent ${config.size}px), linear-gradient(90deg, ${config.color} ${config.size}px, transparent ${config.size}px)`,
                  backgroundSize: `${config.gap}px ${config.gap}px`,
                }}
              />
            </div>

            {/* Reset Button */}
            <button
              onClick={() => onConfigChange(DEFAULT_CONFIG)}
              className="w-full py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
            >
              Reset to Default
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CanvasBackgroundRenderer({ config }: { config: CanvasBackgroundConfig }) {
  return (
    <Background 
      variant={config.variant}
      color={config.color}
      gap={config.gap}
      size={config.size}
    />
  );
}

export { DEFAULT_CONFIG as DEFAULT_BACKGROUND_CONFIG };
export default CanvasBackgroundPanel;
