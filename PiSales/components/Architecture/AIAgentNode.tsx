"use client";

import React from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import Image from 'next/image';
import { getCategoryFromServiceKey, AI_ICON_MAP } from '@/lib/diana/constants';

// AI Agent Node data interface
export interface AIAgentNodeData {
  label: string;
  serviceKey: string;
  nodeStyle?: 'circle' | 'rounded' | 'pill' | 'hexagon';
  category?: 'agent' | 'perception' | 'cognition' | 'action' | 'memory' | 'tool' | 'model' | 'default';
  iconPath?: string;
  description?: string;
  spec?: string; // Hardware/Capacity spec
  cluster?: string;
  provider?: string;
}

// Category colors for different AI component types - Modern Palette
const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string; iconBg: string }> = {
  agent: { bg: '#F0F9FF', border: '#3B82F6', text: '#1E40AF', iconBg: '#DBEAFE' }, // Blue
  perception: { bg: '#F0FDF4', border: '#22C55E', text: '#166534', iconBg: '#DCFCE7' }, // Green
  cognition: { bg: '#FAF5FF', border: '#A855F7', text: '#6B21A8', iconBg: '#F3E8FF' }, // Purple
  action: { bg: '#FFF7ED', border: '#F97316', text: '#9A3412', iconBg: '#FFEDD5' }, // Orange
  memory: { bg: '#FDF2F8', border: '#EC4899', text: '#9D174D', iconBg: '#FCE7F3' }, // Pink
  tool: { bg: '#F0FDFA', border: '#14B8A6', text: '#115E59', iconBg: '#CCFBF1' }, // Teal
  model: { bg: '#F5F3FF', border: '#8B5CF6', text: '#5B21B6', iconBg: '#EDE9FE' }, // Violet
  default: { bg: '#F8FAFC', border: '#94A3B8', text: '#475569', iconBg: '#E2E8F0' }, // Slate
};

// AI Cluster Node Component - Container block for grouping components
export interface AIClusterNodeData {
  label: string;
  category?: 'perception' | 'cognition' | 'action' | 'memory' | 'tools' | 'models' | 'agents' | 'default';
  description?: string;
  width?: number;
  height?: number;
}

const CLUSTER_COLORS: Record<string, { bg: string; border: string; header: string; text: string }> = {
  perception: { bg: '#E8F5E9', border: '#43A047', header: '#43A047', text: '#1B5E20' },
  cognition: { bg: '#F3E5F5', border: '#8E24AA', header: '#8E24AA', text: '#4A148C' },
  action: { bg: '#FFF3E0', border: '#FB8C00', header: '#FB8C00', text: '#E65100' },
  memory: { bg: '#FCE4EC', border: '#E91E63', header: '#E91E63', text: '#880E4F' },
  tools: { bg: '#E0F2F1', border: '#00897B', header: '#00897B', text: '#004D40' },
  models: { bg: '#EDE7F6', border: '#673AB7', header: '#673AB7', text: '#311B92' },
  agents: { bg: '#E3F2FD', border: '#1976D2', header: '#1976D2', text: '#0D47A1' },
  default: { bg: '#F5F5F5', border: '#9E9E9E', header: '#757575', text: '#424242' },
};

export function AIClusterNode({ data }: NodeProps) {
  const nodeData = (data || {}) as Partial<AIClusterNodeData>;
  const category = nodeData.category || 'default';
  const colors = CLUSTER_COLORS[category as keyof typeof CLUSTER_COLORS] || CLUSTER_COLORS.default;
  const width = nodeData.width || 300;
  const height = nodeData.height || 200;
  
  return (
    <div
      style={{
        width: `${width}px`,
        height: `${height}px`,
        background: `${colors?.bg ?? '#F5F5F5'}40`, // Low opacity background
        border: `2px dashed ${colors?.border ?? '#9E9E9E'}`,
        borderRadius: '16px',
        position: 'relative',
        transition: 'all 0.2s ease',
      }}
    >
      {/* Label Badge */}
      <div
        style={{
          position: 'absolute',
          top: '-14px',
          left: '20px',
          background: colors?.header ?? '#757575',
          color: 'white',
          padding: '4px 12px',
          borderRadius: '12px',
          fontSize: '12px',
          fontWeight: 600,
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        <span>{nodeData.label || 'Cluster'}</span>
      </div>

      {/* Handles for cluster-level connections - hidden */}
      <Handle type="target" position={Position.Top} className="!opacity-0 !w-1 !h-1" />
      <Handle type="source" position={Position.Bottom} className="!opacity-0 !w-1 !h-1" />
    </div>
  );
}

// Helper to resolve AI icon path
export function resolveAIIconPath(serviceKey: string | undefined, providedPath?: string): string {
  if (providedPath) return providedPath;
  if (!serviceKey) return '/icons/ai/agent.svg';
  
  const normalizedKey = serviceKey.toLowerCase().replace(/-/g, '_');
  
  // Direct match
  if (AI_ICON_MAP[normalizedKey]) {
    return `/icons/ai/${AI_ICON_MAP[normalizedKey]}.svg`;
  }
  
  // Partial match
  for (const [key, iconName] of Object.entries(AI_ICON_MAP)) {
    if (normalizedKey.includes(key) || key.includes(normalizedKey)) {
      return `/icons/ai/${iconName}.svg`;
    }
  }
  
  // Try with hyphens
  const hyphenKey = serviceKey.toLowerCase().replace(/_/g, '-');
  return `/icons/ai/${hyphenKey}.svg`;
}

// Consistent node dimensions matching layout-utils
const NODE_WIDTH = 180; // Wider to fit metadata
const NODE_HEIGHT = 100; // Adjusted height

// AI Agent Node Component - Redesigned for beauty and metadata
export function AIAgentNode({ id, data, selected }: NodeProps) {
  const nodeData = (data || {}) as Partial<AIAgentNodeData & { width?: number; height?: number }>;
  const category = nodeData.category || getCategoryFromServiceKey(nodeData.serviceKey || '');
  const colors = CATEGORY_COLORS[category as keyof typeof CATEGORY_COLORS] || CATEGORY_COLORS.default;
  
  // Get icon path with proper resolution
  const iconPath = resolveAIIconPath(nodeData.serviceKey, nodeData.iconPath);
  
  // Use consistent sizing
  const width = nodeData.width || NODE_WIDTH;
  // Use minimum height but allow expansion if needed (though ELK prefers fixed)
  const minHeight = NODE_HEIGHT;
  
  const iconSize = 24;

  const portStyleBase = {
    background: '#FFFFFF',
    width: 6,
    height: 6,
    border: `1.5px solid ${colors?.border ?? '#94A3B8'}`,
    zIndex: 10,
  } as const;
  
  return (
    <div
      className="group relative flex flex-row items-start gap-3 p-3 transition-all duration-300 ease-out"
      style={{
        width: `${width}px`,
        minHeight: `${minHeight}px`,
        background: 'white',
        border: `1px solid ${selected ? (colors?.border ?? '#E2E8F0') : '#E2E8F0'}`,
        borderRadius: '12px',
        boxShadow: selected 
          ? `0 0 0 2px ${(colors?.border ?? '#E2E8F0')}40, 0 8px 20px -4px rgba(0,0,0,0.1)` 
          : '0 2px 6px -1px rgba(0,0,0,0.06), 0 1px 4px -1px rgba(0,0,0,0.04)',
      }}
    >
      {/* Icon Container */}
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
        style={{
          background: colors?.iconBg ?? '#F1F5F9',
        }}
      >
        <Image
          src={iconPath}
          alt={nodeData.label || 'Component'}
          width={iconSize}
          height={iconSize}
          className="h-6 w-6 object-contain"
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/icons/ai/agent.svg';
          }}
        />
      </div>

      {/* Content Container */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Label */}
        <div
          className="mb-0.5 truncate text-xs font-bold leading-tight"
          style={{ color: colors?.text ?? '#1E293B' }}
          title={nodeData.label}
        >
          {nodeData.label || 'Component'}
        </div>

        {/* Spec / Provider Badge */}
        {(nodeData.spec || nodeData.provider) && (
          <div className="mb-1.5 flex flex-wrap gap-1">
             {nodeData.provider && (
               <span className="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-600 uppercase tracking-wider">
                 {nodeData.provider}
               </span>
             )}
             {nodeData.spec && (
               <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-medium text-blue-700 truncate max-w-full" title={nodeData.spec}>
                 {nodeData.spec}
               </span>
             )}
          </div>
        )}

        {/* Description - 2 lines max */}
        {nodeData.description && (
          <div className="text-[10px] leading-3 text-slate-500 line-clamp-2" title={nodeData.description}>
            {nodeData.description}
          </div>
        )}
      </div>

      {/* Connection Handles - Clean, symmetric, auto-layout friendly */}
      {/* Top Ports */}
      <Handle type="target" position={Position.Top} id={`${id}-n0`} style={{ left: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Top} id={`${id}-n0`} style={{ left: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Top} id={`${id}-n1`} style={{ left: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Top} id={`${id}-n1`} style={{ left: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Top} id={`${id}-n2`} style={{ left: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Top} id={`${id}-n2`} style={{ left: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />

      {/* Right Ports */}
      <Handle type="source" position={Position.Right} id={`${id}-e0`} style={{ top: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Right} id={`${id}-e0`} style={{ top: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Right} id={`${id}-e1`} style={{ top: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Right} id={`${id}-e1`} style={{ top: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Right} id={`${id}-e2`} style={{ top: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Right} id={`${id}-e2`} style={{ top: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />

      {/* Bottom Ports */}
      <Handle type="source" position={Position.Bottom} id={`${id}-s0`} style={{ left: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Bottom} id={`${id}-s0`} style={{ left: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Bottom} id={`${id}-s1`} style={{ left: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Bottom} id={`${id}-s1`} style={{ left: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Bottom} id={`${id}-s2`} style={{ left: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Bottom} id={`${id}-s2`} style={{ left: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />

      {/* Left Ports */}
      <Handle type="target" position={Position.Left} id={`${id}-w0`} style={{ top: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Left} id={`${id}-w0`} style={{ top: '25%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Left} id={`${id}-w1`} style={{ top: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Left} id={`${id}-w1`} style={{ top: '50%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="target" position={Position.Left} id={`${id}-w2`} style={{ top: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
      <Handle type="source" position={Position.Left} id={`${id}-w2`} style={{ top: '75%', ...portStyleBase }} className="opacity-0 group-hover:opacity-100" />
    </div>
  );
}

export default AIAgentNode;