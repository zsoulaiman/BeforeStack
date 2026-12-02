"use client";

import React, { useState, memo } from 'react';
import { NodeResizer } from '@xyflow/react';
import { GripVertical, Settings, Trash2, Palette } from 'lucide-react';

interface GroupNodeData {
  label: string;
  color?: string;
  backgroundColor?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted';
}

interface GroupNodeProps {
  data: GroupNodeData;
  id: string;
  selected?: boolean;
}

const GROUP_COLORS = [
  { name: 'Gray', bg: 'rgba(107, 114, 128, 0.1)', border: '#6B7280' },
  { name: 'Blue', bg: 'rgba(59, 130, 246, 0.1)', border: '#3B82F6' },
  { name: 'Green', bg: 'rgba(16, 185, 129, 0.1)', border: '#10B981' },
  { name: 'Yellow', bg: 'rgba(245, 158, 11, 0.1)', border: '#F59E0B' },
  { name: 'Red', bg: 'rgba(239, 68, 68, 0.1)', border: '#EF4444' },
  { name: 'Purple', bg: 'rgba(139, 92, 246, 0.1)', border: '#8B5CF6' },
  { name: 'Pink', bg: 'rgba(236, 72, 153, 0.1)', border: '#EC4899' },
  { name: 'Teal', bg: 'rgba(20, 184, 166, 0.1)', border: '#14B8A6' },
];

const GroupNode = memo(({ data, selected }: GroupNodeProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [label, setLabel] = useState(data.label || 'Group');
  const [showColorPicker, setShowColorPicker] = useState(false);

  const borderColor = data.color || '#6B7280';
  const backgroundColor = data.backgroundColor || 'rgba(107, 114, 128, 0.05)';
  const borderStyle = data.borderStyle || 'dashed';

  return (
    <>
      <NodeResizer
        minWidth={200}
        minHeight={150}
        isVisible={selected ?? false}
        lineClassName="!border-blue-500"
        handleClassName="!w-3 !h-3 !bg-blue-500 !border-2 !border-white !rounded-md"
      />
      
      <div
        className={`
          relative w-full h-full rounded-2xl transition-all duration-200
          ${selected ? 'ring-2 ring-blue-500 ring-offset-2' : ''}
        `}
        style={{
          backgroundColor,
          borderWidth: 2,
          borderStyle,
          borderColor,
          minWidth: 200,
          minHeight: 150,
        }}
      >
        {/* Header */}
        <div 
          className="absolute -top-3 left-4 flex items-center gap-2 px-3 py-1 rounded-full"
          style={{ backgroundColor: borderColor }}
        >
          <GripVertical className="w-3 h-3 text-white/70 cursor-grab" />
          
          {isEditing ? (
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={() => setIsEditing(false)}
              onKeyDown={(e) => e.key === 'Enter' && setIsEditing(false)}
              className="bg-transparent text-white text-sm font-medium outline-none w-24"
              autoFocus
            />
          ) : (
            <span 
              className="text-sm font-medium text-white cursor-text"
              onDoubleClick={() => setIsEditing(true)}
            >
              {label}
            </span>
          )}
        </div>

        {/* Actions (visible on hover/select) */}
        {selected && (
          <div className="absolute -top-3 right-4 flex items-center gap-1">
            <div className="relative">
              <button
                onClick={() => setShowColorPicker(!showColorPicker)}
                className="p-1.5 rounded-full bg-white shadow-md hover:bg-gray-50 transition-colors"
                title="Change color"
              >
                <Palette className="w-3 h-3 text-gray-600" />
              </button>
              
              {showColorPicker && (
                <div className="absolute top-full mt-2 right-0 bg-white rounded-xl shadow-xl border border-gray-200 p-2 grid grid-cols-4 gap-1 z-50">
                  {GROUP_COLORS.map((color) => (
                    <button
                      key={color.name}
                      className="w-6 h-6 rounded-lg border-2 border-white hover:scale-110 transition-transform"
                      style={{ backgroundColor: color.border }}
                      title={color.name}
                      onClick={() => {
                        setShowColorPicker(false);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
            
            <button
              className="p-1.5 rounded-full bg-white shadow-md hover:bg-gray-50 transition-colors"
              title="Settings"
            >
              <Settings className="w-3 h-3 text-gray-600" />
            </button>
            
            <button
              className="p-1.5 rounded-full bg-white shadow-md hover:bg-red-50 transition-colors"
              title="Delete group"
            >
              <Trash2 className="w-3 h-3 text-red-500" />
            </button>
          </div>
        )}

        {/* Content area hint */}
        <div className="absolute inset-4 top-6 flex items-center justify-center pointer-events-none">
          <p className="text-xs text-gray-400 text-center">
            Drag services here to group them
          </p>
        </div>
      </div>
    </>
  );
});

GroupNode.displayName = 'GroupNode';

export default GroupNode;
