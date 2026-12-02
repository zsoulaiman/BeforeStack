"use client";

import React, { memo } from 'react';
import {
  EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  EdgeLabelRenderer,
  BaseEdge,
} from '@xyflow/react';

interface CustomEdgeData {
  label?: string;
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: 'solid' | 'dashed' | 'dotted';
  animated?: boolean;
}

const getStrokeDasharray = (style?: string) => {
  switch (style) {
    case 'dashed':
      return '8 4';
    case 'dotted':
      return '2 2';
    default:
      return undefined;
  }
};

const getEffectiveStrokeDasharray = (edgeData: CustomEdgeData | undefined, style: React.CSSProperties) => {
  const fromStyle = (style as any)?.strokeDasharray;
  if (fromStyle !== undefined) {
    const v = String(fromStyle).trim();
    // '0', 'none', or empty string means solid (no dash)
    if (v === '0' || v === 'none' || v.length === 0) return undefined;
    return v;
  }

  return getStrokeDasharray(edgeData?.strokeStyle);
};

export const CustomDesignerEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) => {
  const edgeData = data as CustomEdgeData | undefined;
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 16,
  });

  const strokeColor = edgeData?.strokeColor || (style as any)?.stroke || '#3B82F6';
  const strokeWidth = edgeData?.strokeWidth || (style as any)?.strokeWidth || 2.5;
  const strokeDasharray = getEffectiveStrokeDasharray(edgeData, style as React.CSSProperties);
  const isAnimated = edgeData?.animated;

  return (
    <>
      <path
        id={id}
        className={`react-flow__edge-path ${isAnimated ? 'animate-dash' : ''}`}
        d={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray,
          fill: 'none',
        }}
        markerEnd={markerEnd}
      />
      {selected && (
        <path
          d={edgePath}
          style={{
            stroke: strokeColor,
            strokeWidth: strokeWidth + 8,
            strokeOpacity: 0.2,
            fill: 'none',
          }}
        />
      )}
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-sm"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

CustomDesignerEdge.displayName = 'CustomDesignerEdge';

export const BezierEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) => {
  const edgeData = data as CustomEdgeData | undefined;
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const strokeColor = edgeData?.strokeColor || (style as any)?.stroke || '#3B82F6';
  const strokeWidth = edgeData?.strokeWidth || (style as any)?.strokeWidth || 2.5;
  const strokeDasharray = getEffectiveStrokeDasharray(edgeData, style as React.CSSProperties);

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd ?? ''} style={{ stroke: strokeColor, strokeWidth, strokeDasharray }} />
      {selected && (
        <path
          d={edgePath}
          style={{
            stroke: strokeColor,
            strokeWidth: strokeWidth + 8,
            strokeOpacity: 0.2,
            fill: 'none',
          }}
        />
      )}
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-sm"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

BezierEdge.displayName = 'BezierEdge';

export const StraightEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) => {
  const edgeData = data as CustomEdgeData | undefined;
  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
  });

  const strokeColor = edgeData?.strokeColor || (style as any)?.stroke || '#3B82F6';
  const strokeWidth = edgeData?.strokeWidth || (style as any)?.strokeWidth || 2.5;
  const strokeDasharray = getEffectiveStrokeDasharray(edgeData, style as React.CSSProperties);

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd ?? ''} style={{ stroke: strokeColor, strokeWidth, strokeDasharray }} />
      {selected && (
        <path
          d={edgePath}
          style={{
            stroke: strokeColor,
            strokeWidth: strokeWidth + 8,
            strokeOpacity: 0.2,
            fill: 'none',
          }}
        />
      )}
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-sm"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

StraightEdge.displayName = 'StraightEdge';

export const AnimatedFlowEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) => {
  const edgeData = data as CustomEdgeData | undefined;
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 16,
  });

  const strokeColor = edgeData?.strokeColor || (style as any)?.stroke || '#3B82F6';
  const strokeWidth = edgeData?.strokeWidth || (style as any)?.strokeWidth || 2.5;
  const strokeDasharray = getEffectiveStrokeDasharray(edgeData, style as React.CSSProperties);

  return (
    <>
      <path
        id={id}
        d={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray,
          fill: 'none',
        }}
        markerEnd={markerEnd}
      />
      {selected && (
        <path
          d={edgePath}
          style={{
            stroke: strokeColor,
            strokeWidth: strokeWidth + 8,
            strokeOpacity: 0.2,
            fill: 'none',
          }}
        />
      )}
      <circle r="4" fill={strokeColor}>
        <animateMotion dur="2s" repeatCount="indefinite" path={edgePath} />
      </circle>
      <circle r="4" fill={strokeColor} opacity="0.5">
        <animateMotion dur="2s" repeatCount="indefinite" path={edgePath} begin="0.5s" />
      </circle>
      <circle r="4" fill={strokeColor} opacity="0.3">
        <animateMotion dur="2s" repeatCount="indefinite" path={edgePath} begin="1s" />
      </circle>
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-sm"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

AnimatedFlowEdge.displayName = 'AnimatedFlowEdge';

export const OrthogonalEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) => {
  const edgeData = data as CustomEdgeData | undefined;
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 0,
  });

  const strokeColor = edgeData?.strokeColor || (style as any)?.stroke || '#3B82F6';
  const strokeWidth = edgeData?.strokeWidth || (style as any)?.strokeWidth || 2.5;
  const strokeDasharray = getEffectiveStrokeDasharray(edgeData, style as React.CSSProperties);

  return (
    <>
      <path
        id={id}
        d={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray,
          fill: 'none',
        }}
        markerEnd={markerEnd}
      />
      {selected && (
        <path
          d={edgePath}
          style={{
            stroke: strokeColor,
            strokeWidth: strokeWidth + 8,
            strokeOpacity: 0.2,
            fill: 'none',
          }}
        />
      )}
      {edgeData?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-1 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-700 shadow-sm"
          >
            {edgeData.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

OrthogonalEdge.displayName = 'OrthogonalEdge';

export const edgeTypes = {
  custom: CustomDesignerEdge,
  smoothstep: CustomDesignerEdge,
  bezier: BezierEdge,
  straight: StraightEdge,
  step: OrthogonalEdge,
  orthogonal: OrthogonalEdge,
  animated: AnimatedFlowEdge,
};

export default edgeTypes;
