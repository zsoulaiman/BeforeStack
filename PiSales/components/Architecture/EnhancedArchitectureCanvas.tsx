"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Node,
  Edge,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  ConnectionMode,
  MarkerType,
  EdgeProps,
  getSmoothStepPath,
  useReactFlow,
} from '@xyflow/react';
import { createPortal } from 'react-dom';
import '@xyflow/react/dist/style.css';
import { useRouter } from 'next/navigation';

import dynamic from 'next/dynamic';
import { FileCode2, Workflow } from 'lucide-react';

import EnhancedServiceNode from './EnhancedServiceNode';
import type { GCPNode, GCPEdge } from '@/components/ArchitectureCanvas';
import type { TfArchEdge, TfArchNode } from '@/lib/terraform/types';
import { layoutArchitecture, type BandMeta } from '@/lib/architecture/layout';

// The Terraform IDE relies on Monaco (browser-only), so load it lazily.
const TerraformIDE = dynamic(() => import('@/components/Terraform/TerraformIDE'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-900 text-sm text-slate-400">
      Loading Terraform editor…
    </div>
  ),
});

type CanvasViewMode = 'architecture' | 'terraform';

// Custom Edge with Tooltip (same as original)
const CustomEdgeWithTooltip = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const { getViewport } = useReactFlow();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [containerRect, setContainerRect] = useState<DOMRect | null>(null);
  
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const edgeData = data as { label?: string; message?: string } | undefined;
  const message = edgeData?.message || edgeData?.label || 'Connection';
  const label = edgeData?.label;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const reactFlowContainer = document.querySelector('.react-flow') as HTMLElement;
      if (reactFlowContainer) {
        const rect = reactFlowContainer.getBoundingClientRect();
        setContainerRect(rect);
      }
    }
  }, [showTooltip, isPinned]);

  const iconCenterX = labelX;
  const iconTopY = labelY + (label ? 10 : -10);
  const viewport = getViewport();
  
  const iconScreenX = containerRect ? (iconCenterX * viewport.zoom) + viewport.x + containerRect.left : 0;
  const iconScreenY = containerRect ? (iconTopY * viewport.zoom) + viewport.y + containerRect.top : 0;
  const screenX = iconScreenX;
  const screenY = iconScreenY - 78;

  const handleMouseEnter = () => {
    if (!isPinned) setShowTooltip(true);
  };

  const handleMouseLeave = () => {
    if (!isPinned) setShowTooltip(false);
  };

  const handleIconClick = () => {
    setIsPinned(!isPinned);
    setShowTooltip(!isPinned);
  };

  return (
    <>
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: 'pointer' }}
      />
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={(style?.stroke as string) || '#64748b'}
        strokeWidth={(style?.strokeWidth as number) || 2}
        markerEnd={markerEnd as string}
        className="animated"
        style={{ 
          strokeDasharray: 5,
          animation: 'dashdraw 0.5s linear infinite',
        }}
      />
      {label && (
        <foreignObject
          x={labelX - 40}
          y={labelY - 12}
          width={80}
          height={24}
          style={{ overflow: 'visible' }}
        >
          <div
            className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-[10px] font-medium text-gray-600 border border-gray-200 shadow-sm text-center truncate cursor-pointer"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {String(label)}
          </div>
        </foreignObject>
      )}
      <foreignObject
        x={labelX - 10}
        y={labelY + (label ? 10 : -10)}
        width={20}
        height={20}
        style={{ overflow: 'visible' }}
      >
        <div
          className="w-5 h-5 bg-orange-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-orange-600 transition-colors shadow-md"
          role="button"
          tabIndex={0}
          aria-label="Service information"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={handleIconClick}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
        >
          <span className="text-white text-[10px] font-bold">i</span>
        </div>
      </foreignObject>
      {showTooltip && typeof window !== 'undefined' && createPortal(
        <div
          ref={tooltipRef}
          className="fixed bg-gray-900 text-white text-xs p-3 rounded-lg shadow-2xl max-w-[240px] z-[9999] pointer-events-none"
          style={{
            left: `${screenX - 120}px`,
            top: `${screenY}px`,
          }}
        >
          <div className="font-semibold mb-1 text-orange-300">💡 Data Flow</div>
          <div className="text-gray-200 leading-relaxed">{String(message)}</div>
        </div>,
        document.body
      )}
    </>
  );
};

// Node types mapping with enhanced node
const nodeTypes = {
  gcpService: EnhancedServiceNode,
  groupBand: GroupBandNode,
};

// Edge types mapping
const edgeTypes = {
  custom: CustomEdgeWithTooltip,
};

// Background "band" node: a translucent labelled zone rendered behind the
// service nodes to group them by role (arch-clause.md C2.3 / DC.6).
type BandNodeData = {
  label: string;
  sublabel?: string;
  width: number;
  height: number;
  band: string;
};

function GroupBandNode({ data }: { data: BandNodeData }) {
  const isCrosscut = data.band === 'crosscut';
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={`pointer-events-none select-none rounded-2xl border ${
        isCrosscut ? 'border-amber-300/70 bg-amber-50/50' : 'border-slate-200 bg-slate-50/50'
      }`}
    >
      <div
        className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider ${
          isCrosscut ? 'text-amber-700' : 'text-slate-400'
        }`}
      >
        {data.label}
        {data.sublabel ? (
          <span className="ml-1.5 font-normal normal-case text-slate-400">· {data.sublabel}</span>
        ) : null}
      </div>
    </div>
  );
}

function buildBandNode(b: BandMeta): Node {
  return {
    id: b.id,
    type: 'groupBand',
    position: { x: b.x, y: b.y },
    data: { label: b.label, sublabel: b.sublabel, width: b.width, height: b.height, band: b.band },
    width: b.width,
    height: b.height,
    draggable: false,
    selectable: false,
    connectable: false,
    focusable: false,
    zIndex: -1,
  } as Node;
}

// Props for EnhancedArchitectureCanvas
interface EnhancedArchitectureCanvasProps {
  nodes: GCPNode[];
  edges: GCPEdge[];
  onNodesChange?: (nodes: GCPNode[]) => void;
  onEdgesChange?: (edges: GCPEdge[]) => void;
  sessionId?: string | null;
  conversationId?: number | null;
  isBuilding?: boolean;
  showLearningPanel?: boolean;
}

// Inner component that uses useReactFlow (must be inside ReactFlowProvider)
function EnhancedArchitectureCanvasInner({
  nodes: initialNodes,
  edges: initialEdges,
  onNodesChange,
  onEdgesChange,
  sessionId,
  conversationId,
  isBuilding: _isBuilding = false,
  showLearningPanel: _initialShowPanel = true,
}: EnhancedArchitectureCanvasProps) {
  // Reserved for future use
  void _isBuilding;
  void _initialShowPanel;
  
  const router = useRouter();
  
  const prevNodesRef = useRef<string>('');
  const prevEdgesRef = useRef<string>('');
  const layoutTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const prevNodeCountRef = useRef<number>(0);
  
  const [displayNodes, setNodes, handleNodesChange] = useNodesState<Node>([]);
  const [displayEdges, setEdges, handleEdgesChange] = useEdgesState<Edge>([]);
  const [viewMode, setViewMode] = useState<CanvasViewMode>('architecture');
  
  // Get reactFlow instance for fitView
  const reactFlowInstance = useReactFlow();
  
  // Layout effect
  useEffect(() => {
    const nodesKey = JSON.stringify(initialNodes.map(n => n.id).sort((a, b) => String(a).localeCompare(String(b))));
    const edgesKey = JSON.stringify(initialEdges.map(e => `${e.source}-${e.target}`).sort((a, b) => a.localeCompare(b)));
    
    if (nodesKey === prevNodesRef.current && edgesKey === prevEdgesRef.current) {
      return;
    }
    
    if (initialNodes.length === 0 && prevNodesRef.current !== '[]') {
      prevNodesRef.current = '[]';
      prevEdgesRef.current = '[]';
      setNodes([]);
      setEdges([]);
      return;
    }
    
    if (initialNodes.length === 0) return;
    
    if (layoutTimeoutRef.current) {
      clearTimeout(layoutTimeoutRef.current);
    }
    
    layoutTimeoutRef.current = setTimeout(() => {
      prevNodesRef.current = nodesKey;
      prevEdgesRef.current = edgesKey;
      
      const { nodes: serviceNodes, edges: flowEdges, bands } = layoutArchitecture(
        initialNodes,
        initialEdges,
      );
      const bandNodes = bands.map(buildBandNode);

      const styledEdges = flowEdges.map(edge => ({
        ...edge,
        type: 'custom',
        animated: true,
        style: { stroke: '#64748b', strokeWidth: 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#64748b',
          width: 20,
          height: 20,
        },
      }));

      setNodes([...bandNodes, ...serviceNodes] as Node[]);
      setEdges(styledEdges as Edge[]);
      
      // Auto-fit view when nodes change (with slight delay for render)
      const nodeCountChanged = initialNodes.length !== prevNodeCountRef.current;
      prevNodeCountRef.current = initialNodes.length;
      
      if (nodeCountChanged && initialNodes.length > 0) {
        setTimeout(() => {
          reactFlowInstance.fitView({
            padding: 0.2,
            duration: 300,
            maxZoom: 1.2,
          });
        }, 100);
      }
    }, 50);
    
    return () => {
      if (layoutTimeoutRef.current) {
        clearTimeout(layoutTimeoutRef.current);
      }
    };
  }, [initialNodes, initialEdges, setNodes, setEdges, reactFlowInstance]);

  const onNodesChangeHandler = useCallback(
    (changes: Parameters<typeof handleNodesChange>[0]) => {
      handleNodesChange(changes);
      if (onNodesChange) {
        onNodesChange(displayNodes.filter((n) => n.type !== 'groupBand') as GCPNode[]);
      }
    },
    [handleNodesChange, displayNodes, onNodesChange]
  );

  const onEdgesChangeHandler = useCallback(
    (changes: Parameters<typeof handleEdgesChange>[0]) => {
      handleEdgesChange(changes);
      if (onEdgesChange) {
        onEdgesChange(displayEdges as GCPEdge[]);
      }
    },
    [handleEdgesChange, displayEdges, onEdgesChange]
  );

  const handleMoveToCanvas = useCallback(() => {
    if (displayNodes.length === 0) {
      alert('No architecture to move. Please create some services first.');
      return;
    }

    const architectureData = {
      nodes: displayNodes.filter((n) => n.type !== 'groupBand').map(node => ({
        id: node.id,
        type: node.type,
        data: node.data,
        position: node.position,
      })),
      edges: displayEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: (edge as GCPEdge).label,
        data: edge.data,
      })),
      timestamp: new Date().toISOString(),
      // Store session context for returning to chat
      sessionId: sessionId || null,
      conversationId: conversationId || null,
    };

    localStorage.setItem('dianaArchitecture', JSON.stringify(architectureData));
    router.push('/diana/designer?load=diana');
  }, [displayNodes, displayEdges, router, sessionId, conversationId]);
  // Exposed for a future "Move to Canvas" action; referenced to satisfy noUnusedLocals.
  void handleMoveToCanvas;

  const hasArchitecture = displayNodes.length > 0;

  return (
    <div className="w-full h-full relative">
      {/* Floating view switch: Architecture | Terraform.
          Docked to the right edge, vertically centered, rotated 90° so it reads
          as a vertical "spine" tab — keeps the canvas/code area unobstructed. */}
      <div className="absolute right-2 top-1/2 z-40 -translate-y-1/2">
        <div
          className="inline-flex flex-col items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur"
          role="tablist"
          aria-label="Canvas view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'architecture'}
            onClick={() => setViewMode('architecture')}
            title="Architecture"
            className={`flex flex-col items-center gap-2 rounded-lg px-2 py-3 text-sm font-medium transition ${
              viewMode === 'architecture'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Workflow className="h-4 w-4 shrink-0" />
            <span className="[writing-mode:vertical-rl] rotate-180">Architecture</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'terraform'}
            onClick={() => setViewMode('terraform')}
            title="Terraform"
            className={`flex flex-col items-center gap-2 rounded-lg px-2 py-3 text-sm font-medium transition ${
              viewMode === 'terraform'
                ? 'bg-orange-500 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <FileCode2 className="h-4 w-4 shrink-0" />
            <span className="[writing-mode:vertical-rl] rotate-180">Terraform</span>
          </button>
        </div>
      </div>

      {/* Content area */}
      <div className="relative h-full w-full">
        {/* ReactFlow Canvas (kept mounted to preserve view state) */}
        <ReactFlow
          nodes={displayNodes}
          edges={displayEdges}
          onNodesChange={onNodesChangeHandler}
          onEdgesChange={onEdgesChangeHandler}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          connectionMode={ConnectionMode.Loose}
          fitView
          fitViewOptions={{
            padding: 0.2,
            minZoom: 0.5,
            maxZoom: 1.5,
          }}
          minZoom={0.1}
          maxZoom={2}
          defaultEdgeOptions={{
            type: 'custom',
            animated: true,
            style: { stroke: '#64748b', strokeWidth: 2 },
          }}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#E5E7EB" gap={20} size={0.5} />
          <Controls showInteractive={false} className="bg-white border border-slate-200 rounded-lg shadow-sm" />
        </ReactFlow>

        {/* Terraform IDE overlay */}
        {viewMode === 'terraform' && (
          <div className="absolute inset-0 z-20">
            <TerraformIDE
              nodes={(hasArchitecture ? displayNodes : []) as unknown as TfArchNode[]}
              edges={displayEdges as unknown as TfArchEdge[]}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// Wrapper component with ReactFlowProvider
export default function EnhancedArchitectureCanvas(props: EnhancedArchitectureCanvasProps) {
  return (
    <ReactFlowProvider>
      <EnhancedArchitectureCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
