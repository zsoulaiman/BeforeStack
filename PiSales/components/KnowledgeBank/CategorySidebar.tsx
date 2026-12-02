"use client";

import { useState } from "react";
import { 
  ChevronRight, 
  ChevronDown, 
  Folder, 
  Plus,
  MoreHorizontal,
  Edit2,
  Trash2,
  Library
} from "lucide-react";
import { KnowledgeCategory } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface CategorySidebarProps {
  categories: KnowledgeCategory[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  onAddCategory?: (parentId?: number) => void;
  onEditCategory?: (category: KnowledgeCategory) => void;
  onDeleteCategory?: (id: number) => void;
  totalEntries?: number;
}

export default function CategorySidebar({
  categories,
  selectedId,
  onSelect,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  totalEntries = 0,
}: CategorySidebarProps) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [contextMenu, setContextMenu] = useState<{ id: number; x: number; y: number } | null>(null);

  const toggleExpand = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const newExpanded = new Set(expandedIds);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedIds(newExpanded);
  };

  const handleContextMenu = (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ id, x: e.clientX, y: e.clientY });
  };

  const closeContextMenu = () => setContextMenu(null);

  // Build tree structure from flat list
  const buildTree = (items: KnowledgeCategory[], parentId?: number): KnowledgeCategory[] => {
    return items
      .filter(item => item.parent_id === parentId)
      .map(item => ({
        ...item,
        children: buildTree(items, item.id),
      }))
      .sort((a, b) => a.sort_order - b.sort_order);
  };

  const categoryTree = buildTree(categories, undefined);

  const renderCategory = (category: KnowledgeCategory, depth: number = 0) => {
    const hasChildren = category.children && category.children.length > 0;
    const isExpanded = expandedIds.has(category.id);
    const isSelected = selectedId === category.id;

    return (
      <div key={category.id}>
        <button
          onClick={() => onSelect(category.id)}
          onContextMenu={(e) => handleContextMenu(e, category.id)}
          className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors group ${
            isSelected
              ? 'bg-orange-50 text-orange-700 border border-orange-200'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
          style={{ paddingLeft: `${12 + depth * 16}px` }}
        >
          {/* Expand/Collapse */}
          {hasChildren ? (
            <button
              onClick={(e) => toggleExpand(category.id, e)}
              className="p-0.5 hover:bg-slate-200 rounded"
            >
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="w-4" />
          )}

          {/* Icon */}
          <div
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: category.color }}
          />

          {/* Name */}
          <span className="flex-1 text-left truncate">{category.name}</span>

          {/* Count */}
          <span className={`text-xs px-1.5 py-0.5 rounded ${
            isSelected ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'
          }`}>
            {category.entry_count}
          </span>

          {/* More button */}
          <button
            onClick={(e) => handleContextMenu(e, category.id)}
            className="p-1 opacity-0 group-hover:opacity-100 hover:bg-slate-200 rounded transition-opacity"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </button>

        {/* Children */}
        {hasChildren && isExpanded && (
          <div>
            {category.children!.map(child => renderCategory(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col" onClick={closeContextMenu} onKeyDown={(e) => { if (e.key === "Escape") closeContextMenu(); }}>
      {/* Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-white">
        <h2 className="text-sm font-semibold text-slate-900">Categories</h2>
        {onAddCategory && (
          <button
            onClick={() => onAddCategory()}
            className="p-1.5 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
            title="Add category"
          >
            <Plus className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* All Entries */}
      <div className="p-2">
        <button
          onClick={() => onSelect(null)}
          className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
            selectedId === null
              ? 'bg-orange-50 text-orange-700 border border-orange-200'
              : 'text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Library className="w-4 h-4" />
          <span className="flex-1 text-left">All Entries</span>
          <span className={`text-xs px-1.5 py-0.5 rounded ${
            selectedId === null ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'
          }`}>
            {totalEntries}
          </span>
        </button>
      </div>

      {/* Category Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {categoryTree.map(category => renderCategory(category))}
      </div>

      {/* Uncategorized */}
      <div className="p-2 border-t border-slate-200">
        <button
          onClick={() => onSelect(-1)} // -1 = uncategorized
          className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
            selectedId === -1
              ? 'bg-orange-50 text-orange-700 border border-orange-200'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Folder className="w-4 h-4" />
          <span className="flex-1 text-left">Uncategorized</span>
        </button>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed bg-white rounded-lg shadow-lg border border-slate-200 py-1 z-50 min-w-[140px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {onAddCategory && (
            <button
              onClick={() => { onAddCategory(contextMenu.id); closeContextMenu(); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4" />
              Add Subcategory
            </button>
          )}
          {onEditCategory && (
            <button
              onClick={() => {
                const cat = categories.find(c => c.id === contextMenu.id);
                if (cat) onEditCategory(cat);
                closeContextMenu();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              <Edit2 className="w-4 h-4" />
              Edit
            </button>
          )}
          {onDeleteCategory && (
            <button
              onClick={() => { onDeleteCategory(contextMenu.id); closeContextMenu(); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
