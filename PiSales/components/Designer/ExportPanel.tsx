"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Download, 
  X, 
  Image, 
  FileCode, 
  FileJson, 
  FileText,
  Loader2,
  Check
} from 'lucide-react';

interface ExportOption {
  format: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  extension: string;
}

interface ExportPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (format: string) => Promise<void>;
}

const exportOptions: ExportOption[] = [
  { 
    format: 'png', 
    label: 'PNG Image', 
    description: 'High-quality raster image',
    icon: <Image className="w-5 h-5" />,
    extension: '.png'
  },
  { 
    format: 'svg', 
    label: 'SVG Vector', 
    description: 'Scalable vector graphics',
    icon: <FileCode className="w-5 h-5" />,
    extension: '.svg'
  },
  { 
    format: 'pdf', 
    label: 'PDF Document', 
    description: 'Portable document format',
    icon: <FileText className="w-5 h-5" />,
    extension: '.pdf'
  },
  { 
    format: 'json', 
    label: 'JSON Data', 
    description: 'Architecture data structure',
    icon: <FileJson className="w-5 h-5" />,
    extension: '.json'
  },
  { 
    format: 'terraform', 
    label: 'Terraform', 
    description: 'Infrastructure as Code',
    icon: <FileCode className="w-5 h-5 text-purple-600" />,
    extension: '.tf'
  },
  { 
    format: 'mermaid', 
    label: 'Mermaid Diagram', 
    description: 'Markdown diagram syntax',
    icon: <FileCode className="w-5 h-5 text-pink-600" />,
    extension: '.md'
  },
];

export function ExportPanel({ isOpen, onClose, onExport }: ExportPanelProps) {
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);
  const [exportedFormat, setExportedFormat] = useState<string | null>(null);

  const handleExport = async (format: string) => {
    setExportingFormat(format);
    setExportedFormat(null);
    
    try {
      await onExport(format);
      setExportedFormat(format);
      setTimeout(() => setExportedFormat(null), 2000);
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50"
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                  <Download className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Export Architecture</h2>
                  <p className="text-sm text-gray-500">Choose an export format</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl hover:bg-white/50 transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            {/* Export Options */}
            <div className="p-4 grid grid-cols-2 gap-3">
              {exportOptions.map((option) => (
                <button
                  key={option.format}
                  onClick={() => handleExport(option.format)}
                  disabled={exportingFormat !== null}
                  className={`
                    relative flex items-start gap-3 p-4 rounded-xl border-2 transition-all text-left
                    ${exportedFormat === option.format
                      ? 'border-green-500 bg-green-50'
                      : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/50'
                    }
                    ${exportingFormat !== null && exportingFormat !== option.format ? 'opacity-50' : ''}
                  `}
                >
                  <div className={`
                    w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0
                    ${exportedFormat === option.format
                      ? 'bg-green-100 text-green-600'
                      : 'bg-gray-100 text-gray-600'
                    }
                  `}>
                    {exportingFormat === option.format ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : exportedFormat === option.format ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      option.icon
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800">{option.label}</span>
                      <span className="text-xs text-gray-400 font-mono">{option.extension}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{option.description}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100">
              <p className="text-xs text-gray-500 text-center">
                Exports will be downloaded to your default downloads folder
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export default ExportPanel;
