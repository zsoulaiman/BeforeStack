"use client";

import { useState } from 'react';
import { Link2, Sparkles, Trash2, Copy, X } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';

interface FloatingConnectionToolbarProps {
  selectedNodeId: string | null;
  onStartConnection: (nodeId: string) => void;
  onSmartConnect?: () => void;
}

export function FloatingConnectionToolbar({ 
  selectedNodeId, 
  onStartConnection,
  onSmartConnect,
}: FloatingConnectionToolbarProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { getNode, deleteElements, addNodes } = useReactFlow();

  if (!selectedNodeId) return null;

  const selectedNode = getNode(selectedNodeId);
  if (!selectedNode) return null;

  const handleDelete = () => {
    deleteElements({ nodes: [{ id: selectedNodeId }] });
  };

  const handleDuplicate = () => {
    const newNode = {
      ...selectedNode,
      id: `${selectedNode.id}-copy-${Date.now()}`,
      position: {
        x: (selectedNode.position?.x || 0) + 50,
        y: (selectedNode.position?.y || 0) + 50,
      },
      selected: false,
    };
    addNodes([newNode]);
  };

  return (
    <div
      className="absolute z-50 flex items-center space-x-2 animate-in fade-in zoom-in duration-200"
      style={{
        left: `${(selectedNode.position?.x || 0) + 190}px`,
        top: `${(selectedNode.position?.y || 0) + 70}px`,
      }}
    >
      {/* Main connect button */}
      <button
        onClick={() => onStartConnection(selectedNodeId)}
        onMouseEnter={() => setIsExpanded(true)}
        className="w-11 h-11 bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-110 group ring-4 ring-blue-200"
        title="Drag to connect"
      >
        <Link2 className="w-5 h-5 group-hover:rotate-12 transition-transform" />
      </button>

      {/* Expanded options */}
      {isExpanded && (
        <div 
          className="flex items-center space-x-2 animate-in slide-in-from-left duration-200"
          onMouseLeave={() => setIsExpanded(false)}
        >
          {/* Smart Connect */}
          <button 
            onClick={onSmartConnect}
            className="relative w-9 h-9 bg-white hover:bg-purple-50 border-2 border-purple-200 hover:border-purple-400 rounded-full shadow flex items-center justify-center transition-all hover:scale-110 group"
            title="Smart Connect"
          >
            <Sparkles className="w-4 h-4 text-purple-600" />
          </button>

          {/* Duplicate */}
          <button 
            onClick={handleDuplicate}
            className="relative w-9 h-9 bg-white hover:bg-gray-50 border-2 border-gray-200 hover:border-gray-400 rounded-full shadow flex items-center justify-center transition-all hover:scale-110 group"
            title="Duplicate"
          >
            <Copy className="w-4 h-4 text-gray-600" />
          </button>

          {/* Delete */}
          <button 
            onClick={handleDelete}
            className="relative w-9 h-9 bg-white hover:bg-red-50 border-2 border-red-200 hover:border-red-400 rounded-full shadow flex items-center justify-center transition-all hover:scale-110 group"
            title="Delete"
          >
            <Trash2 className="w-4 h-4 text-red-600" />
          </button>

          {/* Close */}
          <button 
            onClick={() => setIsExpanded(false)}
            className="w-7 h-7 bg-gray-100 hover:bg-gray-200 rounded-full flex items-center justify-center transition-all"
          >
            <X className="w-3 h-3 text-gray-500" />
          </button>
        </div>
      )}
    </div>
  );
}
