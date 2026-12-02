"use client";

import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { useReactFlow, Node } from '@xyflow/react';

interface ConnectionDrawerContextType {
  isDrawing: boolean;
  startNode: Node | null;
  startPort: string | null;
  targetNode: Node | null;
  cursorPosition: { x: number; y: number };
  startConnection: (nodeId: string, port: string) => void;
  endConnection: () => void;
  cancelConnection: () => void;
}

const ConnectionDrawerContext = createContext<ConnectionDrawerContextType | null>(null);

export function useConnectionDrawer() {
  const context = useContext(ConnectionDrawerContext);
  if (!context) {
    // Return a default implementation when not in provider
    return {
      isDrawing: false,
      startNode: null,
      startPort: null,
      targetNode: null,
      cursorPosition: { x: 0, y: 0 },
      startConnection: () => {},
      endConnection: () => {},
      cancelConnection: () => {},
    };
  }
  return context;
}

export function ConnectionDrawerProvider({ children }: { children: React.ReactNode }) {
  const [isDrawing, setIsDrawing] = useState(false);
  const [startNode, setStartNode] = useState<Node | null>(null);
  const [startPort, setStartPort] = useState<string | null>(null);
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 });
  const [targetNode, setTargetNode] = useState<Node | null>(null);
  const { addEdges, getNodes } = useReactFlow();

  const startConnection = useCallback((nodeId: string, port: string) => {
    const nodes = getNodes();
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      setStartNode(node);
      setStartPort(port);
      setIsDrawing(true);
    }
  }, [getNodes]);

  const cancelConnection = useCallback(() => {
    setIsDrawing(false);
    setStartNode(null);
    setTargetNode(null);
    setStartPort(null);
  }, []);

  const endConnection = useCallback(() => {
    if (startNode && targetNode && startNode.id !== targetNode.id) {
      // Create connection
      const newEdge = {
        id: `${startNode.id}-${targetNode.id}-${Date.now()}`,
        source: startNode.id,
        target: targetNode.id,
        sourceHandle: startPort,
        type: 'custom',
        animated: false,
        style: { stroke: '#3B82F6', strokeWidth: 2.5 },
      };
      
      addEdges([newEdge]);
    }
    
    // Reset
    cancelConnection();
  }, [startNode, targetNode, startPort, addEdges, cancelConnection]);

  useEffect(() => {
    if (!isDrawing) return;

    const handleMouseMove = (e: MouseEvent) => {
      setCursorPosition({ x: e.clientX, y: e.clientY });
      
      // Check if hovering over a valid target node
      const element = document.elementFromPoint(e.clientX, e.clientY);
      const nodeElement = element?.closest('[data-id]');
      if (nodeElement) {
        const nodeId = nodeElement.getAttribute('data-id');
        const nodes = getNodes();
        const hoveredNode = nodes.find(n => n.id === nodeId);
        if (hoveredNode && hoveredNode.id !== startNode?.id) {
          setTargetNode(hoveredNode);
        } else {
          setTargetNode(null);
        }
      } else {
        setTargetNode(null);
      }
    };

    const handleMouseUp = () => {
      endConnection();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelConnection();
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawing, startNode, endConnection, cancelConnection, getNodes]);

  return (
    <ConnectionDrawerContext.Provider
      value={{
        isDrawing,
        startNode,
        startPort,
        targetNode,
        cursorPosition,
        startConnection,
        endConnection,
        cancelConnection,
      }}
    >
      {children}
    </ConnectionDrawerContext.Provider>
  );
}

// Visual component for drawing line
export function ConnectionDrawingOverlay() {
  const { isDrawing, startNode, targetNode, cursorPosition } = useConnectionDrawer();
  
  if (!isDrawing || !startNode) return null;

  // Get the ReactFlow container for coordinate conversion
  const reactFlowContainer = document.querySelector('.react-flow');
  const containerRect = reactFlowContainer?.getBoundingClientRect();
  
  if (!containerRect) return null;

  // Calculate start position (center of node, relative to viewport)
  const startX = containerRect.left + (startNode.position?.x || 0) + 90;
  const startY = containerRect.top + (startNode.position?.y || 0) + 80;
  const endX = cursorPosition.x;
  const endY = cursorPosition.y;

  return (
    <svg
      className="fixed inset-0 pointer-events-none z-[9999]"
      style={{ width: '100vw', height: '100vh' }}
    >
      {/* Animated connection line */}
      <path
        d={`M ${startX},${startY} L ${endX},${endY}`}
        fill="none"
        stroke={targetNode ? '#10B981' : '#3B82F6'}
        strokeWidth={3}
        strokeDasharray="8 4"
        strokeLinecap="round"
        className="animate-pulse"
      />
      
      {/* Start point glow */}
      <circle
        cx={startX}
        cy={startY}
        r={6}
        fill="#3B82F6"
        opacity={0.8}
      />
      <circle
        cx={startX}
        cy={startY}
        r={12}
        fill="none"
        stroke="#3B82F6"
        strokeWidth={2}
        opacity={0.4}
        className="animate-ping"
      />
      
      {/* Cursor indicator */}
      <circle
        cx={endX}
        cy={endY}
        r={targetNode ? 10 : 6}
        fill={targetNode ? '#10B981' : '#3B82F6'}
        opacity={0.6}
      />
      
      {/* Target highlight */}
      {targetNode && containerRect && (
        <rect
          x={containerRect.left + (targetNode.position?.x || 0) - 5}
          y={containerRect.top + (targetNode.position?.y || 0) - 5}
          width={190}
          height={170}
          fill="none"
          stroke="#10B981"
          strokeWidth={3}
          rx={16}
          className="animate-pulse"
        />
      )}
      
      {/* Connection hint text */}
      <text
        x={endX + 15}
        y={endY - 10}
        fill={targetNode ? '#10B981' : '#6B7280'}
        fontSize={12}
        fontWeight={500}
      >
        {targetNode ? '✓ Release to connect' : 'Drag to a service'}
      </text>
    </svg>
  );
}
