"use client";

import { useState, useRef, useCallback } from "react";
import { 
  X, Upload, FileText, Check, Loader2, Trash2, 
  FileSpreadsheet, CheckSquare, Square, AlertCircle
} from "lucide-react";

interface ExtractedQA {
  id: string;
  question: string;
  answer: string;
  sourceFile: string;
  sourcePage?: number | undefined;
  sourceRow?: number | undefined;
  confidence: number;
  suggestedCategory?: string | undefined;
  suggestedTags?: string[] | undefined;
  isDuplicate?: boolean | undefined;
  duplicateOf?: string | undefined;
  selected: boolean;
  category?: string | undefined;
  tags?: string[] | undefined;
}

interface UploadedFile {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string | undefined;
  qaCount?: number | undefined;
}

interface Summary {
  totalFiles: number;
  successfulFiles: number;
  failedFiles: number;
  totalQAs: number;
  duplicates: number;
  highConfidence: number;
  mediumConfidence: number;
  lowConfidence: number;
  suggestedCategories: string[];
  suggestedTags: string[];
}

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (entries: { question: string; answer: string; category?: string | undefined; tags?: string[] | undefined }[]) => Promise<{ success: number; failed: number }>;
}

const ACCEPTED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/plain',
];

const FILE_EXTENSIONS = '.pdf,.docx,.doc,.xlsx,.xls,.csv,.txt';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function getFileIcon(type: string) {
  if (type.includes('spreadsheet') || type.includes('excel') || type.includes('csv')) {
    return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
  }
  return <FileText className="w-5 h-5 text-blue-600" />;
}

export default function BulkImportModal({ isOpen, onClose, onImport }: BulkImportModalProps) {
  const [step, setStep] = useState<'upload' | 'processing' | 'review' | 'importing' | 'complete'>('upload');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [extractedQAs, setExtractedQAs] = useState<ExtractedQA[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [result, setResult] = useState<{ success: number; failed: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [batchCategory, setBatchCategory] = useState('');
  const [batchTags, setBatchTags] = useState('');
  const [filterConfidence, setFilterConfidence] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [showDuplicates, setShowDuplicates] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rawTextFallback, setRawTextFallback] = useState<{ fileName: string; text: string }[]>([]);
  const [showRawText, setShowRawText] = useState(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  }, []);

  const addFiles = (newFiles: File[]) => {
    const validFiles = newFiles.filter(f => 
      ACCEPTED_TYPES.includes(f.type) || 
      f.name.match(/\.(pdf|docx?|xlsx?|csv|txt)$/i)
    );
    
    const uploadedFiles: UploadedFile[] = validFiles.map(file => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'pending',
    }));
    
    setFiles(prev => [...prev, ...uploadedFiles]);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const processFiles = async () => {
    if (files.length === 0) return;
    
    setStep('processing');
    setErrorMessage(null);
    setRawTextFallback([]);
    
    // Update all files to processing
    setFiles(prev => prev.map(f => ({ ...f, status: 'processing' as const })));
    setProcessingStatus('Uploading files...');
    
    try {
      const formData = new FormData();
      files.forEach(f => formData.append('files', f.file));
      formData.append('check_duplicates', 'true');
      
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('currentTenantId') || 'default' : 'default';
      formData.append('tenant_id', tenantId);
      
      setProcessingStatus('Analyzing documents with AI...');
      
      const res = await fetch('/api/knowledge-bank/extract', {
        method: 'POST',
        body: formData,
      });
      
      const data = await res.json();
      
      // Check for API error
      if (!res.ok || data.error) {
        setErrorMessage(data.error || 'Failed to process files');
        setFiles(prev => prev.map(f => ({ ...f, status: 'error', error: data.error || 'Processing failed' })));
        
        // Collect raw text for fallback
        if (data.fileResults) {
          const rawTexts = data.fileResults
            .filter((r: { rawText?: string }) => r.rawText)
            .map((r: { fileName: string; rawText: string }) => ({ fileName: r.fileName, text: r.rawText }));
          setRawTextFallback(rawTexts);
        }
        
        setStep('review');
        return;
      }
      
      setProcessingStatus('Extracting Q&A pairs...');
      
      // Update file statuses
      setFiles(prev => prev.map(f => {
        const fileResult = data.fileResults?.find((r: { fileName: string }) => r.fileName === f.name);
        return {
          ...f,
          status: fileResult?.success ? 'done' : 'error',
          error: fileResult?.error,
          qaCount: fileResult?.qaCount,
        };
      }));
      
      // Collect raw text for fallback (in case AI extraction returned 0 results)
      let collectedRawTexts: { fileName: string; text: string }[] = [];
      if (data.fileResults) {
        collectedRawTexts = data.fileResults
          .filter((r: { rawText?: string }) => r.rawText)
          .map((r: { fileName: string; rawText: string }) => ({ fileName: r.fileName, text: r.rawText }));
        setRawTextFallback(collectedRawTexts);
      }
      
      // Set extracted QAs with selection state
      const qas: ExtractedQA[] = (data.extractedQAs || []).map((qa: Omit<ExtractedQA, 'id' | 'selected'>, idx: number) => ({
        ...qa,
        id: `qa-${idx}`,
        selected: !qa.isDuplicate,
      }));
      
      setExtractedQAs(qas);
      setSummary(data.summary);
      
      // Show warning if no Q&As extracted
      if (qas.length === 0 && collectedRawTexts.length > 0) {
        setErrorMessage('AI could not extract Q&A pairs automatically. You can view the raw text and create entries manually.');
      }
      
      setStep('review');
    } catch (err) {
      console.error('Processing failed:', err);
      setErrorMessage(err instanceof Error ? err.message : 'Failed to process files');
      setFiles(prev => prev.map(f => ({ ...f, status: 'error', error: 'Processing failed' })));
      setStep('review');
    }
  };

  const toggleQASelection = (id: string) => {
    setExtractedQAs(prev => prev.map(qa => 
      qa.id === id ? { ...qa, selected: !qa.selected } : qa
    ));
  };

  const selectAll = () => {
    setExtractedQAs(prev => prev.map(qa => ({ ...qa, selected: true })));
  };

  const deselectAll = () => {
    setExtractedQAs(prev => prev.map(qa => ({ ...qa, selected: false })));
  };

  const applyBatchCategory = () => {
    if (!batchCategory.trim()) return;
    setExtractedQAs(prev => prev.map(qa => 
      qa.selected ? { ...qa, category: batchCategory.trim() } : qa
    ));
    setBatchCategory('');
  };

  const applyBatchTags = () => {
    if (!batchTags.trim()) return;
    const tags = batchTags.split(',').map(t => t.trim()).filter(Boolean);
    setExtractedQAs(prev => prev.map(qa => 
      qa.selected ? { ...qa, tags: [...(qa.tags || []), ...tags] } : qa
    ));
    setBatchTags('');
  };

  const getFilteredQAs = () => {
    let filtered = extractedQAs;
    
    if (!showDuplicates) {
      filtered = filtered.filter(qa => !qa.isDuplicate);
    }
    
    if (filterConfidence === 'high') {
      filtered = filtered.filter(qa => qa.confidence >= 0.7);
    } else if (filterConfidence === 'medium') {
      filtered = filtered.filter(qa => qa.confidence >= 0.5 && qa.confidence < 0.7);
    } else if (filterConfidence === 'low') {
      filtered = filtered.filter(qa => qa.confidence < 0.5);
    }
    
    return filtered;
  };

  const handleImport = async () => {
    const selectedQAs = extractedQAs.filter(qa => qa.selected);
    if (selectedQAs.length === 0) return;
    
    setStep('importing');
    
    try {
      const toImport = selectedQAs.map(qa => ({
        question: qa.question,
        answer: qa.answer,
        category: qa.category || qa.suggestedCategory,
        tags: qa.tags || qa.suggestedTags,
      }));
      
      const importResult = await onImport(toImport);
      setResult(importResult);
      setStep('complete');
    } catch (err) {
      console.error('Import failed:', err);
      setStep('review');
    }
  };

  const handleClose = () => {
    setStep('upload');
    setFiles([]);
    setExtractedQAs([]);
    setSummary(null);
    setResult(null);
    setBatchCategory('');
    setBatchTags('');
    setErrorMessage(null);
    setRawTextFallback([]);
    setShowRawText(false);
    setProcessingStatus('');
    onClose();
  };

  const selectedCount = extractedQAs.filter(qa => qa.selected).length;
  const filteredQAs = getFilteredQAs();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-full max-w-5xl mx-4 max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg"><Upload className="w-5 h-5 text-amber-600" /></div>
            <div>
              <h2 className="text-lg font-semibold">Multi-File Import</h2>
              <p className="text-sm text-slate-500">
                {step === 'upload' && 'Drag & drop multiple RFP files to extract Q&A pairs'}
                {step === 'processing' && 'Processing files...'}
                {step === 'review' && `Review ${extractedQAs.length} extracted Q&A pairs`}
                {step === 'importing' && 'Importing selected entries...'}
                {step === 'complete' && 'Import complete!'}
              </p>
            </div>
          </div>
          <button onClick={handleClose} className="p-2 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* STEP: Upload */}
          {step === 'upload' && (
            <div>
              {/* Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
                  isDragging ? 'border-amber-500 bg-amber-50' : 'border-slate-300 hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={FILE_EXTENSIONS}
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <Upload className={`w-12 h-12 mx-auto mb-4 ${isDragging ? 'text-amber-600' : 'text-slate-400'}`} />
                <h3 className="text-lg font-medium text-slate-900 mb-2">
                  {isDragging ? 'Drop files here' : 'Drag & drop files here'}
                </h3>
                <p className="text-sm text-slate-500 mb-4">
                  Supports PDF, DOCX, XLSX, CSV, TXT
                </p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700"
                >
                  Browse Files
                </button>
              </div>

              {/* File List */}
              {files.length > 0 && (
                <div className="mt-6">
                  <h4 className="font-medium text-slate-900 mb-3">{files.length} file(s) selected</h4>
                  <div className="space-y-2">
                    {files.map(file => (
                      <div key={file.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                        {getFileIcon(file.type)}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                          <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                        </div>
                        <button
                          onClick={() => removeFile(file.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP: Processing */}
          {step === 'processing' && (
            <div className="text-center py-12">
              <Loader2 className="w-12 h-12 text-amber-600 animate-spin mx-auto mb-4" />
              <h3 className="text-lg font-medium text-slate-900 mb-2">Processing {files.length} files...</h3>
              <p className="text-sm text-amber-600 font-medium mb-2">{processingStatus}</p>
              <p className="text-sm text-slate-500">Using Claude AI to extract Q&A pairs</p>
              <div className="mt-6 space-y-2 max-w-md mx-auto">
                {files.map(file => (
                  <div key={file.id} className="flex items-center gap-3 p-2 bg-slate-50 rounded-lg">
                    {file.status === 'processing' && <Loader2 className="w-4 h-4 text-amber-600 animate-spin" />}
                    {file.status === 'done' && <Check className="w-4 h-4 text-emerald-600" />}
                    {file.status === 'error' && <AlertCircle className="w-4 h-4 text-red-600" />}
                    {file.status === 'pending' && <div className="w-4 h-4 rounded-full border-2 border-slate-300" />}
                    <span className="text-sm text-slate-700 truncate flex-1">{file.name}</span>
                    {file.qaCount !== undefined && (
                      <span className="text-xs text-slate-500">{file.qaCount} Q&As</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP: Review */}
          {step === 'review' && (
            <div>
              {/* Error Message */}
              {errorMessage && (
                <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm text-red-800 font-medium">Extraction Issue</p>
                    <p className="text-sm text-red-700 mt-1">{errorMessage}</p>
                    {rawTextFallback.length > 0 && (
                      <button
                        onClick={() => setShowRawText(!showRawText)}
                        className="mt-2 text-sm text-red-600 hover:underline"
                      >
                        {showRawText ? 'Hide raw text' : 'View raw document text'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Raw Text Fallback */}
              {showRawText && rawTextFallback.length > 0 && (
                <div className="mb-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                  <h4 className="font-medium text-slate-900 mb-2">Raw Document Text</h4>
                  <p className="text-xs text-slate-500 mb-3">You can copy text from here to manually create Q&A entries</p>
                  {rawTextFallback.map((doc, idx) => (
                    <div key={idx} className="mb-4 last:mb-0">
                      <p className="text-sm font-medium text-slate-700 mb-1">{doc.fileName}</p>
                      <pre className="text-xs text-slate-600 bg-white p-3 rounded border border-slate-200 max-h-48 overflow-y-auto whitespace-pre-wrap">
                        {doc.text}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {/* Summary Stats */}
              {summary && (
                <div className="grid grid-cols-4 gap-4 mb-6">
                  <div className="bg-slate-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-slate-900">{summary.totalQAs}</p>
                    <p className="text-xs text-slate-500">Total Q&As</p>
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-emerald-600">{summary.highConfidence}</p>
                    <p className="text-xs text-slate-500">High Confidence</p>
                  </div>
                  <div className="bg-yellow-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-yellow-600">{summary.mediumConfidence}</p>
                    <p className="text-xs text-slate-500">Medium</p>
                  </div>
                  <div className="bg-red-50 rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-red-600">{summary.duplicates}</p>
                    <p className="text-xs text-slate-500">Duplicates</p>
                  </div>
                </div>
              )}

              {/* Filters & Batch Actions */}
              <div className="flex flex-wrap items-center gap-3 mb-4 p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center gap-2">
                  <button onClick={selectAll} className="text-xs text-amber-600 hover:underline">Select All</button>
                  <span className="text-slate-300">|</span>
                  <button onClick={deselectAll} className="text-xs text-slate-500 hover:underline">Deselect All</button>
                </div>
                <div className="flex-1" />
                <select
                  value={filterConfidence}
                  onChange={(e) => setFilterConfidence(e.target.value as typeof filterConfidence)}
                  className="text-sm border border-slate-200 rounded px-2 py-1"
                >
                  <option value="all">All Confidence</option>
                  <option value="high">High Only</option>
                  <option value="medium">Medium Only</option>
                  <option value="low">Low Only</option>
                </select>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={showDuplicates}
                    onChange={(e) => setShowDuplicates(e.target.checked)}
                    className="rounded"
                  />
                  Show Duplicates
                </label>
              </div>

              {/* Batch Category/Tags */}
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center gap-2 flex-1">
                  <input
                    type="text"
                    value={batchCategory}
                    onChange={(e) => setBatchCategory(e.target.value)}
                    placeholder="Batch assign category..."
                    className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <button
                    onClick={applyBatchCategory}
                    disabled={!batchCategory.trim() || selectedCount === 0}
                    className="px-3 py-2 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 disabled:opacity-50"
                  >
                    Apply to {selectedCount}
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-1">
                  <input
                    type="text"
                    value={batchTags}
                    onChange={(e) => setBatchTags(e.target.value)}
                    placeholder="Batch add tags (comma-separated)..."
                    className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-2"
                  />
                  <button
                    onClick={applyBatchTags}
                    disabled={!batchTags.trim() || selectedCount === 0}
                    className="px-3 py-2 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 disabled:opacity-50"
                  >
                    Add Tags
                  </button>
                </div>
              </div>

              {/* Q&A List */}
              <div className="border border-slate-200 rounded-lg overflow-hidden max-h-[400px] overflow-y-auto">
                {filteredQAs.map(qa => (
                  <div
                    key={qa.id}
                    className={`p-3 border-b border-slate-100 last:border-b-0 ${
                      qa.isDuplicate ? 'bg-red-50' : qa.selected ? 'bg-amber-50' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleQASelection(qa.id)}
                        className="mt-1 flex-shrink-0"
                      >
                        {qa.selected ? (
                          <CheckSquare className="w-5 h-5 text-amber-600" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs px-1.5 py-0.5 rounded ${
                            qa.confidence >= 0.7 ? 'bg-emerald-100 text-emerald-700' :
                            qa.confidence >= 0.5 ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {Math.round(qa.confidence * 100)}%
                          </span>
                          <span className="text-xs text-slate-500">{qa.sourceFile}</span>
                          {qa.sourcePage && <span className="text-xs text-slate-400">p.{qa.sourcePage}</span>}
                          {qa.sourceRow && <span className="text-xs text-slate-400">row {qa.sourceRow}</span>}
                          {qa.isDuplicate && (
                            <span className="text-xs px-1.5 py-0.5 bg-red-100 text-red-700 rounded">Duplicate</span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-slate-900 mb-1">{qa.question}</p>
                        <p className="text-sm text-slate-600 line-clamp-2">{qa.answer}</p>
                        <div className="flex items-center gap-2 mt-2">
                          {(qa.category || qa.suggestedCategory) && (
                            <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded">
                              {qa.category || qa.suggestedCategory}
                            </span>
                          )}
                          {(qa.tags || qa.suggestedTags || []).slice(0, 3).map(tag => (
                            <span key={tag} className="text-xs text-slate-500">#{tag}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP: Importing */}
          {step === 'importing' && (
            <div className="text-center py-12">
              <Loader2 className="w-12 h-12 text-amber-600 animate-spin mx-auto mb-4" />
              <h3 className="text-lg font-medium text-slate-900">Importing {selectedCount} entries...</h3>
              <p className="text-sm text-slate-500">This may take a moment</p>
            </div>
          )}

          {/* STEP: Complete */}
          {step === 'complete' && result && (
            <div className="text-center py-12">
              <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="w-8 h-8 text-emerald-600" />
              </div>
              <h3 className="text-lg font-medium text-slate-900 mb-2">Import Complete! 🎉</h3>
              <div className="flex items-center justify-center gap-6 mt-4">
                <div className="text-center">
                  <p className="text-2xl font-bold text-emerald-600">{result.success}</p>
                  <p className="text-sm text-slate-500">Imported</p>
                </div>
                {result.failed > 0 && (
                  <div className="text-center">
                    <p className="text-2xl font-bold text-red-600">{result.failed}</p>
                    <p className="text-sm text-slate-500">Failed</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-slate-200 bg-slate-50">
          <div className="text-sm text-slate-500">
            {step === 'review' && `${selectedCount} of ${extractedQAs.length} selected`}
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleClose} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
              {step === 'complete' ? 'Close' : 'Cancel'}
            </button>
            {step === 'upload' && files.length > 0 && (
              <button
                onClick={processFiles}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700"
              >
                Process {files.length} Files
              </button>
            )}
            {step === 'review' && (
              <button
                onClick={handleImport}
                disabled={selectedCount === 0}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                Import {selectedCount} Entries
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
