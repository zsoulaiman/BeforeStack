"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Trash2, 
  Copy, 
  Link2, 
  Palette, 
  Lock, 
  Unlock,
  AlignCenter, 
  AlignLeft, 
  AlignRight,
  AlignStartVertical,
  AlignEndVertical,
  AlignCenterVertical,
  MoreHorizontal,
  ChevronDown
} from 'lucide-react';

interface QuickAction {
  icon: React.ReactNode;
  label: string;
  action: string;
  hotkey?: string;
  danger?: boolean;
}

interface QuickActionsToolbarProps {
  selectedNodeIds: string[];
  selectedEdgeIds: string[];
  onAction: (action: string, ids: string[]) => void;
  isLocked?: boolean;
}

const nodeActions: QuickAction[] = [
  { icon: <Copy className="w-4 h-4" />, label: 'Duplicate', action: 'duplicate', hotkey: 'Ctrl+D' },
  { icon: <Link2 className="w-4 h-4" />, label: 'Connect', action: 'connect', hotkey: 'C' },
  { icon: <Palette className="w-4 h-4" />, label: 'Style', action: 'style', hotkey: 'S' },
  { icon: <Lock className="w-4 h-4" />, label: 'Lock', action: 'lock', hotkey: 'L' },
  { icon: <Trash2 className="w-4 h-4" />, label: 'Delete', action: 'delete', hotkey: 'Del', danger: true },
];

const alignActions: QuickAction[] = [
  { icon: <AlignLeft className="w-4 h-4" />, label: 'Align Left', action: 'align-left' },
  { icon: <AlignCenter className="w-4 h-4" />, label: 'Align Center', action: 'align-center' },
  { icon: <AlignRight className="w-4 h-4" />, label: 'Align Right', action: 'align-right' },
  { icon: <AlignStartVertical className="w-4 h-4" />, label: 'Align Top', action: 'align-top' },
  { icon: <AlignCenterVertical className="w-4 h-4" />, label: 'Align Middle', action: 'align-middle' },
  { icon: <AlignEndVertical className="w-4 h-4" />, label: 'Align Bottom', action: 'align-bottom' },
];

const edgeActions: QuickAction[] = [
  { icon: <Palette className="w-4 h-4" />, label: 'Style', action: 'style-edge', hotkey: 'S' },
  { icon: <Trash2 className="w-4 h-4" />, label: 'Delete', action: 'delete-edge', hotkey: 'Del', danger: true },
];

export function QuickActionsToolbar({ 
  selectedNodeIds, 
  selectedEdgeIds,
  onAction,
  isLocked = false
}: QuickActionsToolbarProps) {
  const [showAlignMenu, setShowAlignMenu] = useState(false);
  
  const hasNodeSelection = selectedNodeIds.length > 0;
  const hasEdgeSelection = selectedEdgeIds.length > 0;
  const hasMultipleNodes = selectedNodeIds.length > 1;

  if (!hasNodeSelection && !hasEdgeSelection) return null;

  const handleAction = (action: string) => {
    if (hasNodeSelection) {
      onAction(action, selectedNodeIds);
    } else if (hasEdgeSelection) {
      onAction(action, selectedEdgeIds);
    }
    setShowAlignMenu(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50"
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 px-2 py-2 flex items-center gap-1">
        {/* Selection Info */}
        <div className="px-3 py-1.5 bg-gray-100 rounded-xl text-xs font-medium text-gray-600 mr-2">
          {hasNodeSelection && `${selectedNodeIds.length} node${selectedNodeIds.length > 1 ? 's' : ''}`}
          {hasEdgeSelection && `${selectedEdgeIds.length} edge${selectedEdgeIds.length > 1 ? 's' : ''}`}
        </div>

        {/* Node Actions */}
        {hasNodeSelection && (
          <>
            {nodeActions.map((action) => (
              <button
                key={action.action}
                onClick={() => handleAction(action.action)}
                disabled={isLocked && action.action !== 'unlock'}
                className={`
                  relative group flex items-center justify-center w-10 h-10 rounded-xl transition-all
                  ${action.danger 
                    ? 'hover:bg-red-50 hover:text-red-600' 
                    : 'hover:bg-gray-100 text-gray-600 hover:text-gray-900'
                  }
                  ${isLocked && action.action !== 'unlock' ? 'opacity-50 cursor-not-allowed' : ''}
                `}
                title={`${action.label}${action.hotkey ? ` (${action.hotkey})` : ''}`}
              >
                {action.action === 'lock' && isLocked ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  action.icon
                )}
                
                {/* Tooltip */}
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                  {action.label}
                  {action.hotkey && (
                    <span className="ml-1 text-gray-400">({action.hotkey})</span>
                  )}
                </div>
              </button>
            ))}

            {/* Align Menu (only for multiple nodes) */}
            {hasMultipleNodes && (
              <div className="relative">
                <button
                  onClick={() => setShowAlignMenu(!showAlignMenu)}
                  className="flex items-center justify-center w-10 h-10 rounded-xl hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-all"
                  title="Align"
                >
                  <AlignCenter className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3 ml-0.5" />
                </button>

                <AnimatePresence>
                  {showAlignMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-xl border border-gray-200 p-2 grid grid-cols-3 gap-1"
                    >
                      {alignActions.map((action) => (
                        <button
                          key={action.action}
                          onClick={() => handleAction(action.action)}
                          className="flex items-center justify-center w-10 h-10 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-all"
                          title={action.label}
                        >
                          {action.icon}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </>
        )}

        {/* Edge Actions */}
        {hasEdgeSelection && !hasNodeSelection && (
          <>
            {edgeActions.map((action) => (
              <button
                key={action.action}
                onClick={() => handleAction(action.action)}
                className={`
                  relative group flex items-center justify-center w-10 h-10 rounded-xl transition-all
                  ${action.danger 
                    ? 'hover:bg-red-50 hover:text-red-600' 
                    : 'hover:bg-gray-100 text-gray-600 hover:text-gray-900'
                  }
                `}
                title={`${action.label}${action.hotkey ? ` (${action.hotkey})` : ''}`}
              >
                {action.icon}
                
                {/* Tooltip */}
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                  {action.label}
                  {action.hotkey && (
                    <span className="ml-1 text-gray-400">({action.hotkey})</span>
                  )}
                </div>
              </button>
            ))}
          </>
        )}

        {/* More Options */}
        <div className="w-px h-6 bg-gray-200 mx-1" />
        <button
          className="flex items-center justify-center w-10 h-10 rounded-xl hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-all"
          title="More options"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}

export default QuickActionsToolbar;
