"use client";

import { useState, useCallback, useRef } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import { 
  FileText,
  Loader2,
  CheckCircle,
  ChevronDown,
  X,
  Calendar,
  DollarSign,
  Target,
  Lock,
  FileUp,
  Layers,
  Shield,
  AlertTriangle,
  Building,
  Send,
  Bot,
  User,
  Package,
  Cpu,
  FileSearch,
  ExternalLink,
  MessageSquare,
  Sparkles,
  RefreshCw,
  Cloud
} from "lucide-react";

interface UploadedFile {
  id: string;
  file: File;
  name: string;
  size: number;
  status: 'pending' | 'analyzing' | 'completed' | 'error';
  analysis?: RFPAnalysis;
  rawContent?: string;
  error?: string | undefined;
}

interface AnalysisItem {
  id: string;
  title: string;
  description: string;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  status?: 'met' | 'partial' | 'unmet' | 'review';
  details?: string[];
  pageRef?: string;
}

interface AnalysisSection {
  id: string;
  title: string;
  icon: string;
  items: AnalysisItem[];
}

interface ToolRecommendation {
  id: string;
  title: string;
  description: string;
  provider: 'GCP' | 'AWS' | 'Azure' | 'Databricks';
  details?: string[];
  pageRef?: string;
}

interface RFPAnalysis {
  projectTitle: string;
  clientName: string;
  submissionDeadline: string;
  budget: string;
  summary: string;
  sections: AnalysisSection[];
  toolRecommendations?: ToolRecommendation[];
  documentPages?: { page: number; text: string }[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const API_BASE = '';

const sectionIcons: Record<string, React.ReactNode> = {
  'requirements': <Target className="w-5 h-5" />,
  'compliance': <Shield className="w-5 h-5" />,
  'technologies': <Cpu className="w-5 h-5" />,
  'timeline': <Calendar className="w-5 h-5" />,
  'security': <Lock className="w-5 h-5" />,
  'scope': <Package className="w-5 h-5" />,
};

export default function RFPAnalysisPage() {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['requirements']));
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [selectedItem, setSelectedItem] = useState<AnalysisItem | null>(null);
  const [activePage, setActivePage] = useState<number>(1);
  const [highlightedText, setHighlightedText] = useState<string>('');
  const [isChatOpen, setIsChatOpen] = useState(false);

  const selectedFile = uploadedFiles.find(f => f.id === selectedFileId);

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
    const files = Array.from(e.dataTransfer.files).filter(
      f => f.type === 'application/pdf' || 
           f.type === 'application/msword' ||
           f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    addFiles(files);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(Array.from(e.target.files));
    }
  };

  const addFiles = (files: File[]) => {
    const newFiles: UploadedFile[] = files.map(file => ({
      id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      file,
      name: file.name,
      size: file.size,
      status: 'pending'
    }));
    setUploadedFiles(prev => [...prev, ...newFiles]);
    if (newFiles.length > 0 && !selectedFileId && newFiles[0]) {
      setSelectedFileId(newFiles[0].id);
    }
  };

  const removeFile = (id: string) => {
    const remaining = uploadedFiles.filter(f => f.id !== id);
    setUploadedFiles(remaining);
    if (selectedFileId === id) {
      setSelectedFileId(remaining[0]?.id ?? null);
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const analyzeFile = async (fileId: string) => {
    const file = uploadedFiles.find(f => f.id === fileId);
    if (!file) return;

    setUploadedFiles(prev => prev.map(f => 
      f.id === fileId
        ? (() => {
            const { error, ...rest } = f;
            return { ...rest, status: 'analyzing' as const };
          })()
        : f
    ));

    try {
      const formData = new FormData();
      formData.append('file', file.file);
      formData.append('user_email', user?.email || '');

      const response = await fetch(`${API_BASE}/api/rfp/analyze`, {
        method: 'POST',
        body: formData
      });

      if (response.ok) {
        const result = await response.json();
        setUploadedFiles(prev => prev.map(f => 
          f.id === fileId ? { ...f, status: 'completed', analysis: result } : f
        ));
      } else {
        let detail = '';
        try {
          const errJson = await response.json();
          detail = errJson?.detail || errJson?.error || JSON.stringify(errJson);
        } catch {
          try {
            detail = await response.text();
          } catch {
            detail = '';
          }
        }
        throw new Error(detail ? `Analysis failed: ${detail}` : 'Analysis failed');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Analysis error:', message);
      setUploadedFiles(prev => prev.map(f => 
        f.id === fileId ? { ...f, status: 'error', error: message } : f
      ));
    }
  };

  const analyzeAllFiles = async () => {
    for (const file of uploadedFiles) {
      if (file.status === 'pending') {
        await analyzeFile(file.id);
      }
    }
  };

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };

  const sendChatMessage = async () => {
    if (!chatInput.trim() || !selectedFile?.analysis) return;

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: chatInput,
      timestamp: new Date()
    };
    setChatMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const res = await fetch(`/api/rfp/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage.content,
          analysis: selectedFile.analysis,
          fileName: selectedFile.name,
          user_email: user?.email || ''
        })
      });

      if (!res.ok) {
        let detail = '';
        try {
          const errJson = await res.json();
          detail = errJson?.detail || errJson?.error || JSON.stringify(errJson);
        } catch {
          detail = await res.text();
        }
        throw new Error(detail ? `Chat failed: ${detail}` : 'Chat failed');
      }

      const data = await res.json();
      const assistantMessage: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: data?.response || data?.message || 'No response',
        timestamp: new Date()
      };
      setChatMessages(prev => [...prev, assistantMessage]);
    } catch (err) {
      const assistantMessage: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: err instanceof Error ? err.message : String(err),
        timestamp: new Date()
      };
      setChatMessages(prev => [...prev, assistantMessage]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const openItemInDocument = (item: AnalysisItem) => {
    if (!item.pageRef || !selectedFile?.analysis?.documentPages) return;
    const match = item.pageRef.match(/(\d+)/);
    if (!match) return;
    const pageNum = Number.parseInt(match[1], 10);
    if (!Number.isFinite(pageNum)) return;
    
    setActivePage(pageNum);
    setSelectedItem(item);
    
    const searchText = item.title.substring(0, 50);
    setHighlightedText(searchText);
    
    if (documentRef.current) {
      documentRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getPriorityBadge = (priority?: string) => {
    const colors: Record<string, string> = {
      'critical': 'bg-red-100 text-red-700',
      'high': 'bg-orange-100 text-orange-700',
      'medium': 'bg-yellow-100 text-yellow-700',
      'low': 'bg-green-100 text-green-700',
    };
    return priority ? (
      <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[priority] || 'bg-slate-100 text-slate-700'}`}>
        {priority.toUpperCase()}
      </span>
    ) : null;
  };

  const getStatusBadge = (status?: string) => {
    const colors: Record<string, string> = {
      'met': 'bg-green-100 text-green-700',
      'partial': 'bg-yellow-100 text-yellow-700',
      'unmet': 'bg-red-100 text-red-700',
      'review': 'bg-blue-100 text-blue-700',
    };
    return status ? (
      <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[status] || 'bg-slate-100 text-slate-700'}`}>
        {status.toUpperCase()}
      </span>
    ) : null;
  };

  const resetAll = () => {
    setUploadedFiles([]);
    setSelectedFileId(null);
    setChatMessages([]);
    setSelectedItem(null);
  };

  const highlightTextInDocument = (text: string) => {
    if (!highlightedText) return text;
    const parts = text.split(new RegExp(`(${highlightedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return parts.map((part, i) => 
      part.toLowerCase() === highlightedText.toLowerCase() ? 
        <mark key={i} className="bg-yellow-200">{part}</mark> : part
    );
  };

  const hasPendingFiles = uploadedFiles.some(f => f.status === 'pending');
  const isAnalyzing = uploadedFiles.some(f => f.status === 'analyzing');

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg flex items-center justify-center">
              <FileSearch className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">RFP Analysis</h1>
              <p className="text-slate-500 text-sm">AI-powered document analysis with Gemini</p>
            </div>
          </div>
          
          {uploadedFiles.length > 0 && (
            <button
              onClick={resetAll}
              className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              New Analysis
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Upload State - Show when no files */}
        {uploadedFiles.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-xl w-full">
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click(); } }}
                className={`border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all ${
                  isDragging 
                    ? 'border-violet-400 bg-violet-50' 
                    : 'border-slate-300 hover:border-violet-400 hover:bg-slate-100'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                
                <div className="w-16 h-16 bg-violet-100 rounded-xl flex items-center justify-center mx-auto mb-4">
                  <FileUp className="w-8 h-8 text-violet-600" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900 mb-2">
                  Upload RFP Documents
                </h2>
                <p className="text-slate-500 mb-4">
                  Drop your files here or click to browse
                </p>
                <div className="flex items-center justify-center gap-2 text-sm text-slate-400">
                  <span className="px-2 py-1 bg-slate-100 rounded">PDF</span>
                  <span className="px-2 py-1 bg-slate-100 rounded">DOC</span>
                  <span className="px-2 py-1 bg-slate-100 rounded">DOCX</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 mt-6">
                {[
                  { icon: Target, title: 'Requirements', desc: 'Extract requirements' },
                  { icon: Shield, title: 'Compliance', desc: 'Identify compliance' },
                  { icon: Cpu, title: 'Technologies', desc: 'Map technologies' },
                  { icon: Lock, title: 'Security', desc: 'Security analysis' },
                  { icon: Calendar, title: 'Timeline', desc: 'Project milestones' },
                  { icon: Package, title: 'Scope', desc: 'Deliverables' }
                ].map((feature) => (
                  <div key={feature.title} className="p-3 bg-white border border-slate-200 rounded-lg">
                    <feature.icon className="w-5 h-5 text-violet-500 mb-2" />
                    <h4 className="text-sm font-medium text-slate-900">{feature.title}</h4>
                    <p className="text-xs text-slate-500">{feature.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Left Panel - Narrow File List */}
            <div className="w-64 border-r border-slate-200 bg-white flex flex-col">
              <div className="p-3 border-b border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-medium text-slate-900 text-sm flex items-center gap-2">
                    <Layers className="w-4 h-4 text-violet-500" />
                    Files ({uploadedFiles.length})
                  </h3>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs text-violet-600 hover:text-violet-700"
                  >
                    + Add
                  </button>
                </div>
                
                {hasPendingFiles && (
                  <button
                    onClick={analyzeAllFiles}
                    disabled={isAnalyzing}
                    className="w-full flex items-center justify-center gap-2 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" />
                        Analyze
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-auto p-2">
                {uploadedFiles.map(file => (
                  <div
                    key={file.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedFileId(file.id)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedFileId(file.id); } }}
                    className={`p-2 rounded-lg cursor-pointer mb-1 transition-all ${
                      selectedFileId === file.id
                        ? 'bg-violet-50 border border-violet-200'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className={`w-6 h-6 rounded flex items-center justify-center flex-shrink-0 ${
                        file.status === 'completed' ? 'bg-green-100' :
                        file.status === 'analyzing' ? 'bg-violet-100' :
                        file.status === 'error' ? 'bg-red-100' :
                        'bg-slate-100'
                      }`}>
                        {file.status === 'analyzing' ? (
                          <Loader2 className="w-3 h-3 text-violet-600 animate-spin" />
                        ) : file.status === 'completed' ? (
                          <CheckCircle className="w-3 h-3 text-green-600" />
                        ) : file.status === 'error' ? (
                          <AlertTriangle className="w-3 h-3 text-red-600" />
                        ) : (
                          <FileText className="w-3 h-3 text-slate-500" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">{file.name}</p>
                        <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                        {file.status === 'error' && file.error && (
                          <p className="text-xs text-red-600 mt-0.5 line-clamp-2">{file.error}</p>
                        )}
                      </div>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(file.id);
                        }}
                        className="p-0.5 text-slate-400 hover:text-red-500 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Center - Document Viewer (Always Visible) */}
            <div className="flex-1 flex flex-col overflow-hidden bg-white">
              {selectedFile?.status === 'completed' && selectedFile.analysis ? (
                <>
                  <div className="p-3 border-b border-slate-200 bg-slate-50">
                    <h2 className="text-base font-semibold text-slate-900 mb-1">{selectedFile.analysis.projectTitle}</h2>
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Building className="w-3 h-3" />
                        {selectedFile.analysis.clientName}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {selectedFile.analysis.submissionDeadline}
                      </span>
                      <span className="flex items-center gap-1 text-green-600">
                        <DollarSign className="w-3 h-3" />
                        {selectedFile.analysis.budget}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200">
                    <div className="text-sm font-medium text-slate-900">Document</div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">Page</span>
                      <input
                        type="number"
                        min={1}
                        value={activePage}
                        onChange={(e) => setActivePage(Number.parseInt(e.target.value || '1', 10))}
                        className="w-16 px-2 py-1 border border-slate-200 rounded text-xs"
                      />
                    </div>
                  </div>
                  
                  <div ref={documentRef} className="flex-1 overflow-auto p-4">
                    {selectedFile.analysis.documentPages && selectedFile.analysis.documentPages.length > 0 ? (
                      <div className={`p-4 rounded-lg ${selectedItem ? 'bg-yellow-50 border-2 border-yellow-200' : 'bg-slate-50 border border-slate-200'}`}>
                        <pre className="whitespace-pre-wrap text-sm text-slate-800 leading-relaxed font-sans">
                          {highlightTextInDocument((selectedFile.analysis.documentPages.find(p => p.page === activePage) || selectedFile.analysis.documentPages[0])?.text || '')}
                        </pre>
                      </div>
                    ) : (
                      <div className="text-sm text-slate-500">Document text not available.</div>
                    )}
                  </div>
                </>
              ) : selectedFile?.status === 'analyzing' ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <Loader2 className="w-10 h-10 text-violet-500 animate-spin mx-auto mb-3" />
                    <h3 className="text-base font-medium text-slate-900 mb-1">Analyzing Document</h3>
                    <p className="text-sm text-slate-500">Extracting insights with Gemini AI...</p>
                  </div>
                </div>
              ) : selectedFile?.status === 'error' ? (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="max-w-sm w-full bg-white border border-slate-200 rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-red-100 rounded flex items-center justify-center flex-shrink-0">
                        <AlertTriangle className="w-4 h-4 text-red-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="text-slate-900 font-semibold text-sm">Analysis failed</h3>
                        <p className="text-xs text-slate-600 mt-1">{selectedFile.error || 'Unknown error'}</p>
                        <button
                          onClick={() => analyzeFile(selectedFile.id)}
                          className="mt-3 px-3 py-1.5 bg-violet-600 text-white rounded-lg hover:bg-violet-700 text-xs font-medium"
                        >
                          Retry
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center text-slate-500">
                    <FileText className="w-10 h-10 mx-auto mb-3 text-slate-300" />
                    <p className="text-sm">Select a file and analyze</p>
                  </div>
                </div>
              )}
            </div>

            {/* Right Panel - Analysis Results */}
            <div className="w-96 border-l border-slate-200 bg-white flex flex-col overflow-hidden">
              {selectedFile?.status === 'completed' && selectedFile.analysis ? (
                <>
                  <div className="p-3 border-b border-slate-200 bg-gradient-to-r from-violet-50 to-purple-50">
                    <h3 className="font-semibold text-slate-900 text-sm">Analysis</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{selectedFile.analysis.summary}</p>
                  </div>

                  <div className="flex-1 overflow-auto p-3">
                    <div className="space-y-2">
                      {selectedFile.analysis.sections.map(section => (
                        <div key={section.id} className="bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
                          <button
                            onClick={() => toggleSection(section.id)}
                            className="w-full flex items-center justify-between p-2 hover:bg-slate-100 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 bg-violet-100 rounded flex items-center justify-center">
                                {sectionIcons[section.id] || <FileText className="w-3 h-3 text-violet-600" />}
                              </div>
                              <div className="text-left">
                                <h3 className="text-xs font-medium text-slate-900">{section.title}</h3>
                                <p className="text-xs text-slate-500">{section.items.length} items</p>
                              </div>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform ${
                                expandedSections.has(section.id) ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          <AnimatePresence>
                            {expandedSections.has(section.id) && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="border-t border-slate-200"
                              >
                                <div className="p-2 space-y-1.5">
                                  {section.items.map(item => (
                                    <div
                                      key={item.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => openItemInDocument(item)}
                                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openItemInDocument(item); } }}
                                      className={`p-2 rounded-lg border cursor-pointer transition-all ${
                                        selectedItem?.id === item.id
                                          ? 'border-violet-300 bg-violet-50'
                                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between mb-0.5">
                                        <h4 className="font-medium text-slate-900 text-xs">{item.title}</h4>
                                        <div className="flex items-center gap-1">
                                          {getPriorityBadge(item.priority)}
                                          {getStatusBadge(item.status)}
                                        </div>
                                      </div>
                                      <p className="text-xs text-slate-600 mb-1">{item.description}</p>
                                      {item.pageRef && (
                                        <div className="flex items-center gap-1 text-xs text-violet-600">
                                          <ExternalLink className="w-3 h-3" />
                                          {item.pageRef}
                                        </div>
                                      )}
                                      {item.details && item.details.length > 0 && (
                                        <div className="mt-1 flex flex-wrap gap-1">
                                          {item.details.map((detail, i) => (
                                            <span
                                              key={i}
                                              className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-xs"
                                            >
                                              {detail}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      ))}
                    </div>

                    {selectedFile.analysis.toolRecommendations && selectedFile.analysis.toolRecommendations.length > 0 && (
                      <div className="mt-3 bg-gradient-to-br from-blue-50 to-violet-50 border border-blue-200 rounded-lg overflow-hidden">
                        <div className="p-2 border-b border-blue-200">
                          <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                            <Cloud className="w-4 h-4 text-blue-600" />
                            Tool Recommendations
                          </h3>
                        </div>
                        <div className="p-2 space-y-1.5">
                          {selectedFile.analysis.toolRecommendations.map((rec) => (
                            <div
                              key={rec.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => openItemInDocument({ ...rec, id: rec.id, title: rec.title, description: rec.description })}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openItemInDocument({ ...rec, id: rec.id, title: rec.title, description: rec.description }); } }}
                              className="p-2 rounded-lg border border-blue-200 bg-white hover:border-blue-300 hover:bg-blue-50/50 cursor-pointer transition-all"
                            >
                              <div className="flex items-start justify-between mb-0.5">
                                <h4 className="font-medium text-slate-900 text-xs">{rec.title}</h4>
                                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                                  rec.provider === 'GCP' ? 'bg-blue-100 text-blue-700' :
                                  rec.provider === 'AWS' ? 'bg-orange-100 text-orange-700' :
                                  rec.provider === 'Azure' ? 'bg-sky-100 text-sky-700' :
                                  'bg-red-100 text-red-700'
                                }`}>
                                  {rec.provider}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mb-1">{rec.description}</p>
                              {rec.pageRef && (
                                <div className="flex items-center gap-1 text-xs text-violet-600 mb-1">
                                  <ExternalLink className="w-3 h-3" />
                                  {rec.pageRef}
                                </div>
                              )}
                              {rec.details && rec.details.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {rec.details.map((detail, i) => (
                                    <span
                                      key={i}
                                      className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs"
                                    >
                                      {detail}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-6">
                  <div className="text-center text-slate-400">
                    <FileSearch className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="text-xs">Analysis will appear here</p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Floating Gemini Chat Bubble */}
      {selectedFile?.analysis && (
        <>
          <AnimatePresence>
            {!isChatOpen && (
              <motion.button
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                onClick={() => setIsChatOpen(true)}
                className="fixed bottom-6 right-6 w-14 h-14 bg-gradient-to-br from-violet-500 to-purple-600 rounded-full shadow-lg flex items-center justify-center hover:shadow-xl transition-shadow z-50"
              >
                <Bot className="w-6 h-6 text-white" />
              </motion.button>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {isChatOpen && (
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                className="fixed bottom-6 right-6 w-96 h-[500px] bg-white rounded-xl shadow-2xl border border-slate-200 flex flex-col z-50"
              >
                <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-violet-50 to-purple-50 rounded-t-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-gradient-to-br from-violet-500 to-purple-600 rounded-full flex items-center justify-center">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 text-sm">Ask Gemini</h3>
                        <p className="text-xs text-slate-500">About {selectedFile.name}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsChatOpen(false)}
                      className="p-1 hover:bg-slate-200 rounded transition-colors"
                    >
                      <X className="w-4 h-4 text-slate-600" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto p-4">
                  {chatMessages.length === 0 ? (
                    <div className="text-center text-slate-400 mt-12">
                      <Bot className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                      <p className="text-sm">Ask anything about the document</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {chatMessages.map(message => (
                        <div key={message.id} className={`flex gap-2 ${message.role === 'user' ? 'justify-end' : ''}`}>
                          {message.role === 'assistant' && (
                            <div className="w-6 h-6 bg-violet-100 rounded-full flex items-center justify-center flex-shrink-0">
                              <Bot className="w-3 h-3 text-violet-600" />
                            </div>
                          )}
                          <div className={`max-w-[80%] p-2.5 rounded-lg text-xs ${
                            message.role === 'user'
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-100 text-slate-900'
                          }`}>
                            {message.content}
                          </div>
                          {message.role === 'user' && (
                            <div className="w-6 h-6 bg-slate-200 rounded-full flex items-center justify-center flex-shrink-0">
                              <User className="w-3 h-3 text-slate-600" />
                            </div>
                          )}
                        </div>
                      ))}
                      {isChatLoading && (
                        <div className="flex gap-2">
                          <div className="w-6 h-6 bg-violet-100 rounded-full flex items-center justify-center">
                            <Bot className="w-3 h-3 text-violet-600" />
                          </div>
                          <div className="bg-slate-100 rounded-lg p-2.5">
                            <Loader2 className="w-3 h-3 animate-spin text-violet-500" />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-3 border-t border-slate-200">
                  <div className="flex gap-2">
                    <input
                      ref={chatInputRef}
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && sendChatMessage()}
                      placeholder="Ask about this RFP..."
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                    />
                    <button
                      onClick={sendChatMessage}
                      disabled={!chatInput.trim() || isChatLoading}
                      className="px-3 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}
