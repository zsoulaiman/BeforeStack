"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { KnowledgeEntry, KnowledgeCategory } from "@/lib/database/schemas/knowledge-bank-enhanced";

interface CreateEditModalProps {
  entry?: KnowledgeEntry | null;
  categories?: KnowledgeCategory[];
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Partial<KnowledgeEntry>) => void;
}

export default function CreateEditModal({
  entry,
  categories = [],
  isOpen,
  onClose,
  onSave,
}: CreateEditModalProps) {
  const [formData, setFormData] = useState({
    question: '',
    answer: '',
    short_answer: '',
    category: '',
    tags: '',
  });

  useEffect(() => {
    if (entry) {
      setFormData({
        question: entry.question || '',
        answer: entry.answer || '',
        short_answer: entry.short_answer || '',
        category: entry.category || '',
        tags: entry.tags?.join(', ') || '',
      });
    } else {
      setFormData({ question: '', answer: '', short_answer: '', category: '', tags: '' });
    }
  }, [entry, isOpen]);

  const handleSubmit = () => {
    if (!formData.question || !formData.answer) return;
    onSave({
      question: formData.question,
      answer: formData.answer,
      ...(formData.short_answer ? { short_answer: formData.short_answer } : {}),
      ...(formData.category ? { category: formData.category } : {}),
      tags: formData.tags ? formData.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold">{entry ? 'Edit Entry' : 'Add Knowledge Entry'}</h2>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Question *</label>
            <input
              type="text"
              value={formData.question}
              onChange={(e) => setFormData({ ...formData, question: e.target.value })}
              placeholder="e.g., What security certifications do you have?"
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Answer *</label>
            <textarea
              value={formData.answer}
              onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
              placeholder="Provide a comprehensive answer..."
              rows={6}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Short Answer (for executive summaries)</label>
            <textarea
              value={formData.short_answer}
              onChange={(e) => setFormData({ ...formData, short_answer: e.target.value })}
              placeholder="Brief 1-2 sentence summary..."
              rows={2}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
              {categories.length > 0 ? (
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                >
                  <option value="">Select category...</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.name}>{cat.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  placeholder="e.g., Security"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tags (comma-separated)</label>
              <input
                type="text"
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                placeholder="e.g., compliance, soc2, iso"
                className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button onClick={onClose} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button
              onClick={handleSubmit}
              disabled={!formData.question || !formData.answer}
              className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
            >
              {entry ? 'Save Changes' : 'Add Entry'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
