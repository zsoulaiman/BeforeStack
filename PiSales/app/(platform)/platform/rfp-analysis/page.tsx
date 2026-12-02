"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import { 
  FileText, Loader2, CheckCircle, X, Calendar, DollarSign, Target, Lock, FileUp,
  Shield, AlertTriangle, Building, Send, Bot, Package, Cpu, FileSearch, MessageSquare,
  Sparkles, Cloud, ChevronDown, ChevronRight, Menu, Search, Star, FolderOpen, Upload,
  Download, Settings, RefreshCw, ZoomIn, ZoomOut, Maximize2, ChevronLeft, ExternalLink,
  Clock, Check, Clipboard, Wrench, MoreVertical, Share2, File
} from "lucide-react";

interface UploadedFile {
  id: string;
  dbId?: number;
  file?: File;
  name: string;
  size: number;
  status: 'pending' | 'analyzing' | 'completed' | 'error';
  analysis?: RFPAnalysis;
  error?: string;
  pageCount?: number;
  starred?: boolean;
  proposalOutline?: string;
  chatMessages?: ChatMessage[];
  fileUrl?: string;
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


export default function RFPAnalysisPage() {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const uploadedFilesRef = useRef<UploadedFile[]>([]);
  uploadedFilesRef.current = uploadedFiles;
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['requirements']));
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [activePage, setActivePage] = useState<number>(1);
  const [highlightedText, setHighlightedText] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'analysis' | 'cloudtools' | 'chat' | 'readiness' | 'proposal'>('analysis');
  const [isGeneratingOutline, setIsGeneratingOutline] = useState(false);
  const [proposalOutline, setProposalOutline] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'fit-width' | 'fit-page' | 'actual-size' | number>('fit-width');
  const [viewerMode, setViewerMode] = useState<'original' | 'text'>('original');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [docxHtml, setDocxHtml] = useState<string>('');
  const [docPreviewError, setDocPreviewError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [analyzingProgress, setAnalyzingProgress] = useState(0);
  const [analyzingStep, setAnalyzingStep] = useState('');
  const [totalPages, setTotalPages] = useState(0);

  const selectedFile = uploadedFiles.find(f => f.id === selectedFileId);

  // Helper: persist updates to DB for a specific file
  const persistAnalysis = useCallback(async (dbId: number | undefined, updates: Record<string, any>) => {
    if (!dbId) return;
    try {
      await fetch('/api/rfp/analyses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: dbId, ...updates })
      });
    } catch (e) {
      console.warn('Failed to persist RFP analysis update:', e);
    }
  }, []);

  // Load saved analyses from DB on mount
  useEffect(() => {
    if (!user?.email) return;
    let cancelled = false;
    (async () => {
      try {
        const projectId = localStorage.getItem('selectedProjectId');
        const url = `/api/rfp/analyses?user_email=${encodeURIComponent(user.email)}${projectId ? `&project_id=${projectId}` : ''}`;
        const res = await fetch(url);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data.analyses?.length) return;
        const loaded: UploadedFile[] = data.analyses.map((a: any) => {
          // Don't leave previously-interrupted runs stuck on a spinner forever:
          // if the DB says 'analyzing' but no analysis was ever saved, treat as pending.
          const rawStatus = a.status || 'completed';
          const status = (rawStatus === 'analyzing' && !a.analysis) ? 'pending' : rawStatus;
          const pageCount = Array.isArray(a.analysis?.documentPages) && a.analysis.documentPages.length
            ? a.analysis.documentPages.length
            : undefined;
          return {
            id: `db-${a.id}`,
            dbId: a.id,
            name: a.file_name,
            size: a.file_size || 0,
            status,
            analysis: a.analysis || undefined,
            starred: a.starred || false,
            proposalOutline: a.proposal_outline || undefined,
            chatMessages: a.chat_messages || [],
            fileUrl: a.file_url || undefined,
            error: a.error_message || undefined,
            pageCount,
          } as UploadedFile;
        });
        setUploadedFiles(prev => {
          // Merge: keep any local files that aren't in DB, add DB files
          const localOnly = prev.filter(f => !f.dbId);
          return [...loaded, ...localOnly];
        });
        if (!selectedFileId && loaded.length > 0) {
          setSelectedFileId(loaded[0].id);
        }
      } catch (e) {
        console.warn('Failed to load saved RFP analyses:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.email]);

  const getFileKind = (file: UploadedFile | undefined): 'pdf' | 'docx' | 'unknown' => {
    if (!file) return 'unknown';
    const name = file.name.toLowerCase();
    if (name.endsWith('.pdf')) return 'pdf';
    if (name.endsWith('.docx') || name.endsWith('.doc')) return 'docx';
    return 'unknown';
  };

  useEffect(() => {
    if (!selectedFile) return;
    setViewerMode('original');
    setHighlightedText('');
    setActivePage(1);
    setTotalPages(0);
    setDocxHtml('');
    setDocPreviewError('');
    // Restore persisted proposal outline and chat messages for selected file
    setProposalOutline(selectedFile.proposalOutline || null);
    setChatMessages(selectedFile.chatMessages || []);
  }, [selectedFileId]);

  useEffect(() => {
    if (!selectedFile || !selectedFile.file) {
      setPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(selectedFile.file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  useEffect(() => {
    const kind = getFileKind(selectedFile);
    if (!selectedFile || !selectedFile.file || kind !== 'docx') return;
    if (viewerMode !== 'original') return;
    let cancelled = false;

    (async () => {
      try {
        setDocPreviewError('');
        const mod = await import('mammoth');
        const mammoth = (mod as unknown as { default: typeof import('mammoth') }).default;
        const arrayBuffer = await selectedFile.file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (!cancelled) {
          setDocxHtml(result.value || '');
        }
      } catch (e) {
        if (!cancelled) {
          setDocPreviewError('DOCX preview failed to load. You can still analyze this document.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedFile, viewerMode]);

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
    const projectIdStr = localStorage.getItem('selectedProjectId');
    const projectId = projectIdStr ? Number.parseInt(projectIdStr) : undefined;

    const newFiles: UploadedFile[] = files.map(file => ({
      id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      file,
      name: file.name,
      size: file.size,
      status: 'pending' as const,
      starred: false
    }));
    setUploadedFiles(prev => [...prev, ...newFiles]);
    if (newFiles.length > 0 && !selectedFileId && newFiles[0]) {
      setSelectedFileId(newFiles[0].id);
    }

    // Create DB records + upload to GCS in background
    (async () => {
      for (const nf of newFiles) {
        // 1. Create DB record
        try {
          const dbRes = await fetch('/api/rfp/analyses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_email: user?.email || '',
              project_id: projectId || null,
              file_name: nf.name,
              file_size: nf.size,
              status: 'pending'
            })
          });
          if (dbRes.ok) {
            const dbRecord = await dbRes.json();
            // Update local state with dbId
            setUploadedFiles(prev => prev.map(f => f.id === nf.id ? { ...f, dbId: dbRecord.id } : f));
          }
        } catch (e) {
          console.warn('Failed to create DB record:', e);
        }

        // 2. Upload to GCS
        try {
          if (!projectIdStr || !user?.email || !nf.file) continue;
          const projRes = await fetch(`/api/projects/${projectIdStr}?user_email=${encodeURIComponent(user.email)}`);
          if (!projRes.ok) continue;
          const projData = await projRes.json();
          if (!projData.organization_id) continue;
          const orgRes = await fetch(`/api/organizations/${projData.organization_id}?user_email=${encodeURIComponent(user.email)}`);
          if (!orgRes.ok) continue;
          const orgData = await orgRes.json();

          const formData = new FormData();
          formData.append('file', nf.file);
          formData.append('user_email', user.email);
          formData.append('org_name', orgData.name);
          formData.append('project_name', projData.name);
          formData.append('type', 'file');
          fetch('/api/storage/upload', { method: 'POST', body: formData })
            .then(async (uploadRes) => {
              if (uploadRes.ok) {
                const uploadData = await uploadRes.json();
                const fileUrl = uploadData.url || uploadData.file_url || uploadData.publicUrl;
                if (fileUrl) {
                  // Update local state with the file URL
                  setUploadedFiles(prev => prev.map(f => f.id === nf.id ? { ...f, fileUrl } : f));
                  // Persist file_url to DB
                  const latest = uploadedFilesRef.current.find(f => f.id === nf.id);
                  const dbIdToUpdate = latest?.dbId;
                  if (dbIdToUpdate) {
                    fetch('/api/rfp/analyses', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: dbIdToUpdate, file_url: fileUrl })
                    }).catch(() => {});
                  }
                }
              }
            })
            .catch(e => console.warn('GCS upload background error:', e));
        } catch (e) {
          console.warn('GCS upload skipped:', e);
        }
      }
    })();

    // Auto-analyze uploaded files
    setTimeout(() => {
      newFiles.forEach(f => analyzeFile(f.id));
    }, 300);
  };

  const removeFile = (id: string) => {
    const file = uploadedFiles.find(f => f.id === id);
    if (file?.dbId) {
      fetch(`/api/rfp/analyses?id=${file.dbId}`, { method: 'DELETE' }).catch(() => {});
    }
    const remaining = uploadedFiles.filter(f => f.id !== id);
    setUploadedFiles(remaining);
    if (selectedFileId === id) {
      setSelectedFileId(remaining[0]?.id ?? null);
    }
  };

  const toggleStar = (id: string) => {
    const file = uploadedFiles.find(f => f.id === id);
    const newStarred = !file?.starred;
    setUploadedFiles(prev => prev.map(f => 
      f.id === id ? { ...f, starred: newStarred } : f
    ));
    if (file?.dbId) persistAnalysis(file.dbId, { starred: newStarred });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const analyzeFile = async (fileId: string) => {
    // Read from the ref so we always get the latest file object (with its in-memory
    // File blob), even when called from a stale closure (e.g. the auto-analyze timeout).
    const file = uploadedFilesRef.current.find(f => f.id === fileId) || uploadedFiles.find(f => f.id === fileId);
    if (!file) return;

    setUploadedFiles(prev => prev.map(f => 
      f.id === fileId
        ? (() => {
            const { error, ...rest } = f;
            return { ...rest, status: 'analyzing' as const };
          })()
        : f
    ));

    setAnalyzingProgress(0);
    setAnalyzingStep('Extracting text from document...');

    const progressInterval = setInterval(() => {
      setAnalyzingProgress(prev => {
        if (prev >= 90) {
          clearInterval(progressInterval);
          return 90;
        }
        return prev + 10;
      });
      
      const steps = [
        'Extracting text from document...',
        'Identifying requirements...',
        'Analyzing compliance needs...',
        'Extracting security requirements...',
        'Mapping technology stack...',
        'Identifying timeline and milestones...'
      ];
      setAnalyzingStep(steps[Math.floor(Math.random() * steps.length)]);
    }, 1500);

    try {
      let fileBlob: File | Blob | null = file.file || null;
      
      // If no local file but we have a fileUrl, fetch the original
      if (!fileBlob && file.fileUrl) {
        try {
          const dlRes = await fetch(file.fileUrl);
          if (dlRes.ok) {
            fileBlob = await dlRes.blob();
          }
        } catch (e) {
          console.warn('Could not fetch file from URL:', e);
        }
      }
      
      if (!fileBlob) {
        throw new Error('File data not available. Please re-upload the document to retry analysis.');
      }
      const formData = new FormData();
      formData.append('file', fileBlob, file.name);
      formData.append('user_email', user?.email || '');

      // Update DB status to analyzing
      if (file.dbId) persistAnalysis(file.dbId, { status: 'analyzing' });

      const response = await fetch(`${API_BASE}/api/rfp/analyze`, {
        method: 'POST',
        body: formData
      });

      clearInterval(progressInterval);
      setAnalyzingProgress(100);
      setAnalyzingStep('Complete!');

      if (response.ok) {
        const result = await response.json();
        const pages = Array.isArray(result?.documentPages) && result.documentPages.length
          ? result.documentPages.length
          : undefined;
        setUploadedFiles(prev => prev.map(f => 
          f.id === fileId ? { ...f, status: 'completed', analysis: result, pageCount: pages ?? f.pageCount } : f
        ));
        // Persist analysis result to DB (use ref for latest state with dbId)
        const latestFile = uploadedFilesRef.current.find(f => f.id === fileId);
        const dbId = latestFile?.dbId || file.dbId;
        if (dbId) persistAnalysis(dbId, { status: 'completed', analysis: result });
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
      const latestF = uploadedFilesRef.current.find(f => f.id === fileId);
      const errDbId = latestF?.dbId || file.dbId;
      if (errDbId) persistAnalysis(errDbId, { status: 'error', error_message: message });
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
      setChatMessages(prev => {
        const updated = [...prev, assistantMessage];
        // Persist chat to DB and file object
        if (selectedFile) {
          setUploadedFiles(p => p.map(f => f.id === selectedFile.id ? { ...f, chatMessages: updated } : f));
          if (selectedFile.dbId) persistAnalysis(selectedFile.dbId, { chat_messages: updated });
        }
        return updated;
      });
    } catch (err) {
      const assistantMessage: ChatMessage = {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: err instanceof Error ? err.message : String(err),
        timestamp: new Date()
      };
      setChatMessages(prev => {
        const updated = [...prev, assistantMessage];
        if (selectedFile) {
          setUploadedFiles(p => p.map(f => f.id === selectedFile.id ? { ...f, chatMessages: updated } : f));
          if (selectedFile.dbId) persistAnalysis(selectedFile.dbId, { chat_messages: updated });
        }
        return updated;
      });
    } finally {
      setIsChatLoading(false);
    }
  };

  const openItemInDocument = (item: AnalysisItem) => {
    if (!item.pageRef || !selectedFile) return;
    const match = item.pageRef.match(/(\d+)/);
    if (!match) return;
    const pageNum = Number.parseInt(match[1], 10);
    if (!Number.isFinite(pageNum)) return;
    
    // Navigate to the page in the PDF viewer (keep original view)
    setActivePage(pageNum);
    
    // For PDF, we can use the page parameter in the URL
    if (getFileKind(selectedFile) === 'pdf' && selectedFile.file) {
      const url = URL.createObjectURL(selectedFile.file);
      setPreviewUrl(`${url}#page=${pageNum}`);
    }
    
    setTimeout(() => {
      if (documentRef.current) {
        documentRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const highlightTextInDocument = (text: string) => {
    if (!highlightedText) return text;
    
    try {
      const regex = new RegExp(`(${highlightedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      const parts = text.split(regex);
      
      return parts.map((part, i) => 
        regex.test(part) ? 
          <mark key={i} className="bg-amber-100 animate-pulse px-1">{part}</mark> : 
          <span key={i}>{part}</span>
      );
    } catch {
      return text;
    }
  };

  const hasPendingFiles = uploadedFiles.some(f => f.status === 'pending');
  const isAnalyzing = uploadedFiles.some(f => f.status === 'analyzing');

  // ====== SMART INTELLIGENCE LAYER ======

  // Compute Proposal Readiness Score from analysis data
  const computeReadinessScore = (analysis: RFPAnalysis | undefined) => {
    if (!analysis) return { score: 0, breakdown: [] as { label: string; score: number; max: number; color: string }[] };
    
    const breakdown: { label: string; score: number; max: number; color: string }[] = [];
    
    // Requirements coverage
    const allItems = analysis.sections.flatMap(s => s.items);
    const metItems = allItems.filter(i => i.status === 'met').length;
    const partialItems = allItems.filter(i => i.status === 'partial').length;
    const reqScore = allItems.length > 0 ? Math.round(((metItems + partialItems * 0.5) / allItems.length) * 30) : 0;
    breakdown.push({ label: 'Requirements Coverage', score: reqScore, max: 30, color: 'indigo' });
    
    // Project clarity (has title, client, deadline, budget)
    let clarityScore = 0;
    if (analysis.projectTitle && analysis.projectTitle !== 'Untitled Project') clarityScore += 5;
    if (analysis.clientName && analysis.clientName !== 'No client specified') clarityScore += 5;
    if (analysis.submissionDeadline && analysis.submissionDeadline !== 'Not specified') clarityScore += 5;
    if (analysis.budget && analysis.budget !== 'Not specified') clarityScore += 5;
    breakdown.push({ label: 'Project Clarity', score: clarityScore, max: 20, color: 'emerald' });
    
    // Technical depth (sections count & tool recommendations)
    const techScore = Math.min(20, analysis.sections.length * 3 + (analysis.toolRecommendations?.length || 0) * 2);
    breakdown.push({ label: 'Technical Depth', score: techScore, max: 20, color: 'purple' });
    
    // Risk awareness (critical/high priority items identified)
    const criticalItems = allItems.filter(i => i.priority === 'critical' || i.priority === 'high').length;
    const riskScore = Math.min(15, criticalItems * 3);
    breakdown.push({ label: 'Risk Identification', score: riskScore, max: 15, color: 'rose' });
    
    // Completeness (has summary, multiple sections)
    let completenessScore = 0;
    if (analysis.summary && analysis.summary.length > 50) completenessScore += 5;
    if (analysis.sections.length >= 3) completenessScore += 5;
    if (analysis.toolRecommendations && analysis.toolRecommendations.length > 0) completenessScore += 5;
    breakdown.push({ label: 'Analysis Completeness', score: completenessScore, max: 15, color: 'amber' });
    
    const total = breakdown.reduce((sum, b) => sum + b.score, 0);
    return { score: total, breakdown };
  };

  // Extract Key Action Items from analysis
  const extractActionItems = (analysis: RFPAnalysis | undefined) => {
    if (!analysis) return [];
    
    const actions: { id: string; text: string; priority: 'critical' | 'high' | 'medium' | 'low'; category: string; done: boolean }[] = [];
    
    // From unmet/partial requirements
    analysis.sections.forEach(section => {
      section.items
        .filter(item => item.status === 'unmet' || item.status === 'partial' || item.status === 'review')
        .forEach(item => {
          actions.push({
            id: item.id,
            text: `Address: ${item.title}`,
            priority: item.priority || 'medium',
            category: section.title,
            done: false
          });
        });
    });
    
    // Sort by priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    actions.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
    
    return actions.slice(0, 15);
  };

  // Generate Risk Matrix from analysis
  const generateRiskMatrix = (analysis: RFPAnalysis | undefined) => {
    if (!analysis) return [];
    
    const risks: { id: string; risk: string; likelihood: 'High' | 'Medium' | 'Low'; impact: 'High' | 'Medium' | 'Low'; mitigation: string; color: string }[] = [];
    
    const allItems = analysis.sections.flatMap(s => s.items);
    const unmetCritical = allItems.filter(i => i.status === 'unmet' && (i.priority === 'critical' || i.priority === 'high'));
    
    unmetCritical.forEach(item => {
      risks.push({
        id: item.id,
        risk: item.title,
        likelihood: item.priority === 'critical' ? 'High' : 'Medium',
        impact: 'High',
        mitigation: item.description || 'Needs assessment',
        color: item.priority === 'critical' ? 'bg-red-50 border-red-200' : 'bg-orange-50 border-orange-200'
      });
    });
    
    // Add deadline risk if specified
    if (analysis.submissionDeadline && analysis.submissionDeadline !== 'Not specified') {
      risks.push({
        id: 'deadline-risk',
        risk: `Submission deadline: ${analysis.submissionDeadline}`,
        likelihood: 'Medium',
        impact: 'High',
        mitigation: 'Create detailed project timeline with milestones and buffer',
        color: 'bg-amber-50 border-amber-200'
      });
    }
    
    // Add budget risk if specified
    if (analysis.budget && analysis.budget !== 'Not specified') {
      risks.push({
        id: 'budget-risk',
        risk: `Budget constraint: ${analysis.budget}`,
        likelihood: 'Medium',
        impact: 'Medium',
        mitigation: 'Prepare detailed cost breakdown with contingency',
        color: 'bg-yellow-50 border-yellow-200'
      });
    }
    
    return risks.slice(0, 10);
  };

  // Generate Proposal Outline using AI
  const generateProposalOutline = async () => {
    if (!selectedFile?.analysis) return;
    
    setIsGeneratingOutline(true);
    setProposalOutline(null);
    
    try {
      const analysis = selectedFile.analysis;
      const sectionsStr = analysis.sections.map(s => 
        `${s.title}: ${s.items.map(i => i.title).join(', ')}`
      ).join('\n');
      
      const toolsStr = (analysis.toolRecommendations || [])
        .map(t => `${t.title} (${t.provider})`)
        .join(', ');

      const res = await fetch(`/api/rfp/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Based on this RFP analysis, generate a detailed PROPOSAL OUTLINE that a team can use to write a winning proposal.

RFP: "${analysis.projectTitle}" for ${analysis.clientName}
Deadline: ${analysis.submissionDeadline}
Budget: ${analysis.budget}
Summary: ${analysis.summary}

KEY SECTIONS IDENTIFIED:
${sectionsStr}

RECOMMENDED TOOLS: ${toolsStr || 'None specified'}

Generate a structured proposal outline in markdown with:
1. Cover Page details
2. Executive Summary outline
3. Company Qualifications section
4. Technical Approach (reference the tools and technologies)
5. Project Methodology & Timeline
6. Team Structure & Key Personnel
7. Pricing Strategy framework
8. Risk Management Plan
9. Compliance Matrix
10. References & Case Studies
11. Appendices

For each section, provide 3-5 bullet points of what to include. Be specific to this RFP.
Start DIRECTLY with "# Proposal Outline" - no greetings or preamble.`,
          analysis: analysis,
          fileName: selectedFile.name,
          user_email: user?.email || ''
        })
      });

      if (res.ok) {
        const data = await res.json();
        const outline = data?.response || data?.message || 'Failed to generate outline';
        setProposalOutline(outline);
        // Persist outline to file object and DB
        if (selectedFile) {
          setUploadedFiles(prev => prev.map(f => f.id === selectedFile.id ? { ...f, proposalOutline: outline } : f));
          if (selectedFile.dbId) persistAnalysis(selectedFile.dbId, { proposal_outline: outline });
        }
      } else {
        throw new Error('Failed to generate proposal outline');
      }
    } catch (err) {
      console.error('Proposal outline generation error:', err);
      setProposalOutline(`# Proposal Outline - ${selectedFile.analysis.projectTitle}

## 1. Cover Page
- Project title and RFP reference number
- Client: ${selectedFile.analysis.clientName}
- Submission date: ${selectedFile.analysis.submissionDeadline}
- Your company name and contact information

## 2. Executive Summary
- Brief overview of your understanding of the project
- Key value proposition and differentiators
- Summary of proposed approach and timeline

## 3. Technical Approach
- Solution architecture overview
- Technology stack and tools
- Integration approach

## 4. Project Timeline
- Phase breakdown with milestones
- Key deliverables per phase
- Resource allocation

## 5. Team & Qualifications
- Key personnel and roles
- Relevant experience and certifications
- Past project references

## 6. Pricing
- Cost breakdown by phase/component
- Payment schedule
- Optional items

## 7. Risk Management
- Identified risks and mitigation strategies
- Contingency plans

## 8. Compliance
- Requirements compliance matrix
- Certifications and standards

---
*Generated from RFP analysis on ${new Date().toLocaleDateString()}*`);
    } finally {
      setIsGeneratingOutline(false);
    }
  };

  // Export functions
  const exportAsJSON = () => {
    if (!selectedFile?.analysis) return;
    const data = {
      fileName: selectedFile.name,
      analysis: selectedFile.analysis,
      readinessScore: computeReadinessScore(selectedFile.analysis),
      actionItems: extractActionItems(selectedFile.analysis),
      risks: generateRiskMatrix(selectedFile.analysis),
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedFile.name.replace(/\.[^/.]+$/, '')}_analysis.json`;
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const exportAsMarkdown = () => {
    if (!selectedFile?.analysis) return;
    const a = selectedFile.analysis;
    const readiness = computeReadinessScore(a);
    let md = `# RFP Analysis Report: ${a.projectTitle}\n\n`;
    md += `**Client:** ${a.clientName}\n`;
    md += `**Deadline:** ${a.submissionDeadline}\n`;
    md += `**Budget:** ${a.budget}\n`;
    md += `**Readiness Score:** ${readiness.score}/100\n\n`;
    md += `## Summary\n${a.summary}\n\n`;
    a.sections.forEach(s => {
      md += `## ${s.title}\n`;
      s.items.forEach(item => {
        md += `- **${item.title}** [${item.priority || '-'}] (${item.status || '-'}): ${item.description}\n`;
      });
      md += '\n';
    });
    if (a.toolRecommendations?.length) {
      md += `## Recommended Cloud Tools\n`;
      a.toolRecommendations.forEach(t => {
        md += `- **${t.title}** (${t.provider}): ${t.description}\n`;
      });
    }
    md += `\n---\n*Exported on ${new Date().toLocaleDateString()}*\n`;
    
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${selectedFile.name.replace(/\.[^/.]+$/, '')}_analysis.md`;
    anchor.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const copyToClipboard = () => {
    if (!selectedFile?.analysis) return;
    const a = selectedFile.analysis;
    const text = `RFP Analysis: ${a.projectTitle}\nClient: ${a.clientName}\nDeadline: ${a.submissionDeadline}\nBudget: ${a.budget}\n\nSummary: ${a.summary}\n\nSections:\n${a.sections.map(s => `${s.title}:\n${s.items.map(i => `  - ${i.title} [${i.priority}/${i.status}]`).join('\n')}`).join('\n\n')}`;
    navigator.clipboard.writeText(text).then(() => {
      setShowExportMenu(false);
    });
  };

  // ====== END INTELLIGENCE LAYER ======

  const sectionIcons: Record<string, React.ReactNode> = {
    'requirements': <Clipboard className="w-4 h-4 text-indigo-600" />,
    'compliance': <Check className="w-4 h-4 text-green-600" />,
    'technologies': <Wrench className="w-4 h-4 text-purple-600" />,
    'timeline': <Calendar className="w-4 h-4 text-orange-600" />,
    'security': <Lock className="w-4 h-4 text-red-600" />,
    'scope': <Package className="w-4 h-4 text-blue-600" />,
  };

  const filteredFiles = uploadedFiles.filter(f => 
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderOriginalPreview = () => {
    const kind = getFileKind(selectedFile);
    if (!selectedFile) return null;

    // DB-loaded files don't have the File object for preview
    if (!selectedFile.file) {
      return (
        <div className="h-full flex items-center justify-center p-8">
          <div className="text-center max-w-md">
            <FileText className="w-12 h-12 text-indigo-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-700 mb-2">{selectedFile.name}</h3>
            <p className="text-sm text-gray-500 mb-4">
              Document preview is not available for previously saved analyses.
              {selectedFile.status === 'completed' ? ' Your analysis, proposal, and chat history are fully preserved.' : ''}
            </p>
            <p className="text-xs text-gray-400">
              To view the original document, re-upload it or use the Analysis tab to see all extracted data.
            </p>
          </div>
        </div>
      );
    }

    if (kind === 'pdf') {
      return (
        <iframe
          src={previewUrl}
          title={selectedFile.name}
          className="w-full h-full min-h-[70vh] bg-white border-0"
        />
      );
    }

    if (kind === 'docx') {
      if (docPreviewError) {
        return (
          <div className="h-full flex items-center justify-center p-8">
            <div className="text-center max-w-md">
              <AlertTriangle className="w-10 h-10 text-orange-500 mx-auto mb-3" />
              <p className="text-sm text-gray-700">{docPreviewError}</p>
            </div>
          </div>
        );
      }

      return (
        <div className="h-full overflow-auto bg-white">
          <div className="max-w-4xl mx-auto px-12 py-14">
            <div
              className="text-gray-900 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: docxHtml || '' }}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-gray-500">
          <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Preview not supported for this file type.</p>
        </div>
      </div>
    );
  };

  const renderTextView = () => {
    if (!selectedFile?.analysis?.documentPages || selectedFile.analysis.documentPages.length === 0) {
      return (
        <div className="text-center text-gray-500 py-12">
          <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p>Document text not available</p>
        </div>
      );
    }

    const current =
      selectedFile.analysis.documentPages.find(p => p.page === activePage) ||
      selectedFile.analysis.documentPages[0];

    return (
      <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-800">
        {highlightTextInDocument(current?.text || '')}
      </div>
    );
  };

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col bg-[#F9FAFB] p-6">
      {/* Floating Action Toolbar - matches presales-cycle design */}
      <div className="sticky top-4 z-40 bg-white/90 backdrop-blur-xl rounded-2xl shadow-lg border border-slate-200/50 px-6 py-3 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center">
              <FileSearch className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900">RFP Analysis</h1>
              <p className="text-xs text-slate-500">AI-powered document analysis</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {selectedFile?.status === 'completed' && (
              <button
                onClick={() => selectedFile && analyzeFile(selectedFile.id)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Re-analyze
              </button>
            )}
            
            {hasPendingFiles && (
              <button
                onClick={analyzeAllFiles}
                disabled={isAnalyzing}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white rounded-xl hover:from-indigo-600 hover:to-indigo-700 transition-all shadow-sm hover:shadow-md font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4" />
                Analyze All
              </button>
            )}

            <div className="relative">
              <button
                onClick={() => setShowExportMenu(!showExportMenu)}
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Export
                <ChevronDown className="w-4 h-4" />
              </button>
              
              {showExportMenu && (
                <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-lg z-10 py-1 overflow-hidden">
                  <button onClick={exportAsMarkdown} className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                    <File className="w-4 h-4 text-slate-500" />
                    Markdown Report
                  </button>
                  <button onClick={exportAsJSON} className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-500" />
                    JSON Data
                  </button>
                  <button onClick={copyToClipboard} className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                    <Clipboard className="w-4 h-4 text-slate-500" />
                    Copy to Clipboard
                  </button>
                </div>
              )}
            </div>

            <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
              <Settings className="w-5 h-5 text-slate-600" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden bg-white rounded-2xl border border-slate-200 shadow-sm">
        {/* Collapsible Sidebar */}
        <motion.div
          initial={false}
          animate={{ width: sidebarCollapsed ? 64 : 280 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="bg-gradient-to-b from-slate-50 to-white border-r border-slate-200 flex flex-col relative overflow-hidden"
        >
          {/* Sidebar Header */}
          <div className="h-14 border-b border-slate-200 flex items-center px-3 bg-white/80 backdrop-blur-sm">
            <AnimatePresence mode="wait">
              {!sidebarCollapsed && (
                <motion.h3 
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  className="font-semibold text-slate-800 text-sm flex-1"
                >
                  RFP Documents
                </motion.h3>
              )}
            </AnimatePresence>
            <motion.button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              whileHover={{ scale: 1.05, backgroundColor: 'rgba(99, 102, 241, 0.1)' }}
              whileTap={{ scale: 0.95 }}
              className="p-2 rounded-lg transition-colors ml-auto"
            >
              <motion.div
                animate={{ rotate: sidebarCollapsed ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              >
                <ChevronLeft className="w-4 h-4 text-slate-600" />
              </motion.div>
            </motion.button>
          </div>

          <AnimatePresence mode="wait">
            {!sidebarCollapsed ? (
              <motion.div
                key="expanded"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col flex-1 overflow-hidden"
              >
                {/* Search */}
                <div className="p-3 border-b border-slate-100">
                  <motion.div 
                    className="relative"
                    whileFocus={{ scale: 1.02 }}
                  >
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search files..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-slate-100/80 border-0 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:bg-white transition-all placeholder:text-slate-400"
                    />
                  </motion.div>
                </div>

                {/* File List */}
                <div className="flex-1 overflow-auto px-2 py-3">
                  {/* Documents Header */}
                  <div className="flex items-center justify-between px-2 py-1.5 mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Your Documents</span>
                    <motion.span 
                      key={filteredFiles.length}
                      initial={{ scale: 1.2 }}
                      animate={{ scale: 1 }}
                      className="text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-full"
                    >
                      {filteredFiles.length}
                    </motion.span>
                  </div>
                  
                  <div className="space-y-1">
                    {filteredFiles.map((file, index) => (
                      <motion.div
                        key={file.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.05 }}
                        onClick={() => setSelectedFileId(file.id)}
                        whileHover={{ x: 4, backgroundColor: selectedFileId === file.id ? undefined : 'rgba(241, 245, 249, 1)' }}
                        className={`group relative p-2.5 rounded-xl cursor-pointer transition-all duration-200 ${
                          selectedFileId === file.id 
                            ? 'bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 shadow-sm' 
                            : 'hover:shadow-sm'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <motion.div 
                            className="relative"
                            whileHover={{ scale: 1.1 }}
                          >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              selectedFileId === file.id ? 'bg-indigo-100' : 'bg-slate-100'
                            }`}>
                              <FileText className={`w-4 h-4 ${selectedFileId === file.id ? 'text-indigo-600' : 'text-slate-500'}`} />
                            </div>
                            {file.status === 'completed' && (
                              <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                className="absolute -top-1 -right-1"
                              >
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-500 bg-white rounded-full shadow-sm" />
                              </motion.div>
                            )}
                            {file.status === 'pending' && (
                              <div className="absolute -top-1 -right-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400 bg-white rounded-full" />
                              </div>
                            )}
                            {file.status === 'analyzing' && (
                              <motion.div
                                animate={{ rotate: 360 }}
                                transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                                className="absolute -top-1 -right-1"
                              >
                                <Loader2 className="w-3.5 h-3.5 text-indigo-600 bg-white rounded-full" />
                              </motion.div>
                            )}
                          </motion.div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-xs font-medium truncate ${selectedFileId === file.id ? 'text-indigo-900' : 'text-slate-700'}`} title={file.name}>
                              {file.name}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">{file.pageCount ? `${file.pageCount} page${file.pageCount === 1 ? '' : 's'} • ` : ''}{formatFileSize(file.size)}</p>
                          </div>
                          {file.starred && (
                            <motion.div whileHover={{ scale: 1.2, rotate: 15 }}>
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                            </motion.div>
                          )}
                        </div>
                        
                        {/* Progressive Disclosure - Analysis Progress for selected file */}
                        {selectedFileId === file.id && file.status === 'completed' && file.analysis && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="mt-2 pt-2 border-t border-indigo-100"
                          >
                            {/* Analysis Progress Timeline */}
                            <div className="space-y-1.5">
                              {file.analysis.sections.slice(0, 4).map((section) => {
                                const completedItems = section.items.filter(i => i.status === 'met').length;
                                const progress = section.items.length > 0 ? Math.round((completedItems / section.items.length) * 100) : 0;
                                const statusColor = progress === 100 ? 'bg-emerald-500' : progress > 0 ? 'bg-blue-500' : 'bg-slate-300';
                                
                                return (
                                  <div key={section.id} className="flex items-center gap-2">
                                    <div className={`w-1.5 h-1.5 rounded-full ${statusColor}`} />
                                    <span className="text-[10px] text-slate-600 flex-1 truncate">{section.title}</span>
                                    <span className="text-[9px] text-slate-400">{section.items.length}</span>
                                  </div>
                                );
                              })}
                              {file.analysis.sections.length > 4 && (
                                <div className="text-[9px] text-slate-400 pl-3.5">
                                  +{file.analysis.sections.length - 4} more sections
                                </div>
                              )}
                            </div>
                            
                            {/* Quick Stats */}
                            <div className="mt-2 flex items-center gap-2 text-[9px]">
                              <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded">
                                {file.analysis.sections.reduce((sum, s) => sum + s.items.length, 0)} items
                              </span>
                              {file.analysis.toolRecommendations && (
                                <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded">
                                  {file.analysis.toolRecommendations.length} tools
                                </span>
                              )}
                            </div>
                          </motion.div>
                        )}
                        
                        {/* Context Menu */}
                        <motion.div
                          initial={{ opacity: 0, scale: 0.8 }}
                          whileHover={{ opacity: 1, scale: 1 }}
                          className="absolute top-1.5 right-1.5 flex gap-0.5"
                        >
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleStar(file.id); }}
                            className="p-1 opacity-0 group-hover:opacity-100 hover:bg-white/80 rounded-md transition-all"
                          >
                            <Star className={`w-3 h-3 ${file.starred ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); removeFile(file.id); }}
                            className="p-1 opacity-0 group-hover:opacity-100 hover:bg-red-50 rounded-md transition-all"
                          >
                            <X className="w-3 h-3 text-slate-400 hover:text-red-500" />
                          </button>
                        </motion.div>
                      </motion.div>
                    ))}
                    
                    {filteredFiles.length === 0 && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="text-center py-8 text-slate-400"
                      >
                        <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p className="text-xs">No documents yet</p>
                      </motion.div>
                    )}
                  </div>
                </div>

                {/* Footer Buttons */}
                <div className="p-3 border-t border-slate-100 bg-white/50 space-y-2">
                  <motion.button
                    onClick={() => fileInputRef.current?.click()}
                    whileHover={{ scale: 1.02, y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-xl text-sm font-medium shadow-sm shadow-indigo-200 hover:shadow-md hover:shadow-indigo-200 transition-shadow"
                  >
                    <Upload className="w-4 h-4" />
                    Upload
                  </motion.button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="collapsed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col flex-1"
              >
                {/* Collapsed File Icons */}
                <div className="flex-1 flex flex-col items-center py-3 gap-1 overflow-auto">
                  {uploadedFiles.slice(0, 10).map((file, index) => (
                    <motion.div
                      key={file.id}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: index * 0.03 }}
                      onClick={() => { setSelectedFileId(file.id); setSidebarCollapsed(false); }}
                      whileHover={{ scale: 1.15, x: 3 }}
                      whileTap={{ scale: 0.95 }}
                      className={`relative p-2 rounded-xl cursor-pointer transition-colors ${
                        selectedFileId === file.id ? 'bg-indigo-100' : 'hover:bg-slate-100'
                      }`}
                      title={file.name}
                    >
                      <FileText className={`w-5 h-5 ${selectedFileId === file.id ? 'text-indigo-600' : 'text-slate-500'}`} />
                      {file.status === 'completed' && (
                        <CheckCircle className="w-2.5 h-2.5 text-emerald-500 absolute -top-0.5 -right-0.5 bg-white rounded-full" />
                      )}
                      {file.status === 'pending' && (
                        <Clock className="w-2.5 h-2.5 text-slate-400 absolute -top-0.5 -right-0.5 bg-white rounded-full" />
                      )}
                      {file.status === 'analyzing' && (
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                          className="absolute -top-0.5 -right-0.5"
                        >
                          <Loader2 className="w-2.5 h-2.5 text-indigo-600 bg-white rounded-full" />
                        </motion.div>
                      )}
                    </motion.div>
                  ))}
                </div>
                
                {/* Collapsed Footer */}
                <div className="border-t border-slate-100 p-2">
                  <motion.button
                    onClick={() => fileInputRef.current?.click()}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    className="w-full p-2.5 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white rounded-xl shadow-sm"
                    title="Upload"
                  >
                    <Upload className="w-4 h-4 mx-auto" />
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col">
          {/* Content States */}
        {!selectedFile ? (
          /* State A: No File Selected */
          <div className="flex-1 flex items-center justify-center p-8">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInputRef.current?.click(); } }}
              className={`max-w-2xl w-full border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-all duration-300 ${
                isDragging ? 'border-indigo-500 bg-indigo-50 scale-[1.02] shadow-lg' : 'border-gray-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/50'
              }`}
            >
              <div className="relative mb-6">
                <div className="w-20 h-20 mx-auto bg-indigo-100 rounded-full flex items-center justify-center">
                  <Upload className="w-10 h-10 text-indigo-600" />
                </div>
                {isDragging && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="absolute -top-2 -right-2 bg-green-500 text-white rounded-full w-8 h-8 flex items-center justify-center shadow-md"
                  >
                    <CheckCircle className="w-5 h-5" />
                  </motion.div>
                )}
              </div>
              
              <h2 className="text-xl font-semibold text-gray-900 mb-3">
                {isDragging ? 'Release to upload your files' : 'Drop RFP documents here'}
              </h2>
              <p className="text-base text-gray-600 mb-2">or select files from your computer</p>
              <p className="text-sm text-gray-500 mb-8">PDF, DOC, DOCX up to 50MB</p>
              
              <div className="flex flex-wrap items-center justify-center gap-4">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="px-5 py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors shadow-sm flex items-center gap-2"
                >
                  <FileUp className="w-4 h-4" />
                  Browse Files
                </button>
                <button className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors flex items-center gap-2">
                  <FolderOpen className="w-4 h-4" />
                  From Storage
                </button>
              </div>
              
              <div className="mt-8 flex items-center justify-center">
                <div className="max-w-sm text-xs text-gray-500 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                  <span>All uploads are encrypted and processed securely with AI</span>
                </div>
              </div>
            </div>
          </div>
        ) : selectedFile.status === 'analyzing' ? (
          /* State C: Analyzing */
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-md">
              <div className="relative mb-6">
                <Loader2 className="w-16 h-16 text-indigo-600 animate-spin mx-auto" />
                <Sparkles className="w-6 h-6 text-indigo-400 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">Analyzing with AI...</h3>
              <div className="w-full bg-gray-200 rounded-full h-2 mb-3">
                <div 
                  className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${analyzingProgress}%` }}
                ></div>
              </div>
              <p className="text-sm text-gray-600 mb-1">{analyzingProgress}%</p>
              <p className="text-sm text-gray-500">{analyzingStep}</p>
            </div>
          </div>
        ) : selectedFile.status === 'pending' || (selectedFile.status === 'completed' && selectedFile.analysis) ? (
          /* State B/D: Preview or Analysis */
          <div className="flex-1 flex overflow-hidden">
            {/* Document Viewer (60%) */}
            <div className="flex-[0.6] flex flex-col border-r border-gray-200">
              {/* Document Toolbar */}
              <div className="h-12 bg-white border-b border-gray-200 flex items-center justify-between px-4">
                <div className="flex items-center gap-2">
                  {(getFileKind(selectedFile) === 'pdf' || (viewerMode === 'text' && selectedFile.analysis?.documentPages)) ? (
                    <>
                      <button
                        onClick={() => setActivePage(Math.max(1, activePage - 1))}
                        className="p-1 hover:bg-gray-100 rounded"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setActivePage(activePage + 1)}
                        className="p-1 hover:bg-gray-100 rounded"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <span className="text-sm text-gray-700 ml-2">
                        Page {activePage} of {totalPages || selectedFile.pageCount || selectedFile.analysis?.documentPages?.length || 1}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-gray-700">Preview</span>
                  )}
                </div>

                <div className="flex items-center gap-2">

                  {getFileKind(selectedFile) === 'pdf' && (
                    <select
                      value={viewMode}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'fit-width' || val === 'fit-page' || val === 'actual-size') {
                          setViewMode(val);
                        } else {
                          setViewMode(Number(val));
                        }
                      }}
                      className="text-sm border border-gray-300 rounded px-2 py-1"
                    >
                      <option value="fit-width">Fit Width</option>
                      <option value="fit-page">Fit Page</option>
                      <option value="actual-size">Actual Size</option>
                      <option value={50}>50%</option>
                      <option value={75}>75%</option>
                      <option value={100}>100%</option>
                      <option value={125}>125%</option>
                      <option value={150}>150%</option>
                      <option value={200}>200%</option>
                    </select>
                  )}
                  <button className="p-1 hover:bg-gray-100 rounded">
                    <Download className="w-4 h-4 text-gray-600" />
                  </button>
                  <button className="p-1 hover:bg-gray-100 rounded">
                    <Maximize2 className="w-4 h-4 text-gray-600" />
                  </button>
                </div>
              </div>

              {/* Document Content */}
              <div className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center p-6">
                <div
                  ref={documentRef}
                  className={`relative bg-white shadow-lg rounded-lg overflow-hidden ${
                    viewMode === 'fit-width' ? 'w-full max-w-4xl' :
                    viewMode === 'fit-page' ? 'max-h-full' :
                    ''
                  }`}
                  style={{
                    fontSize: viewerMode === 'text' && typeof viewMode === 'number' ? `${viewMode}%` : '100%'
                  }}
                >
                  <div className="h-full min-h-[70vh] bg-white">
                    {renderOriginalPreview()}
                  </div>

                  {selectedFile.status === 'pending' && (
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center">
                      <button
                        onClick={() => analyzeFile(selectedFile.id)}
                        className="flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 shadow-lg"
                      >
                        <Sparkles className="w-5 h-5" />
                        Analyze Document
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Analysis Panel (40%) */}
            <div className="flex-[0.4] flex flex-col bg-white">
              {/* Tabs */}
              <div className="h-12 border-b border-gray-200 flex items-center px-2 gap-0 overflow-x-auto">
                {[
                  { id: 'analysis' as const, label: 'Analysis' },
                  { id: 'readiness' as const, label: 'Readiness' },
                  { id: 'proposal' as const, label: 'Proposal' },
                  { id: 'cloudtools' as const, label: 'Cloud Tools' },
                  { id: 'chat' as const, label: 'Chat' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      activeTab === tab.id
                        ? 'text-indigo-600 border-b-2 border-indigo-600'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab Content */}
              <div className="flex-1 overflow-auto">
                {selectedFile.status === 'pending' ? (
                  <div className="p-6">
                    <h3 className="font-semibold text-gray-900 mb-2">Ready to analyze</h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Preview is shown on the left. Click <span className="font-medium">Analyze Document</span> to extract requirements, compliance, timeline, security and tool recommendations.
                    </p>
                    <button
                      onClick={() => analyzeFile(selectedFile.id)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded font-medium hover:bg-indigo-700"
                    >
                      <Sparkles className="w-4 h-4" />
                      Analyze Document
                    </button>
                  </div>
                ) : null}  
                {activeTab === 'analysis' && selectedFile?.status === 'completed' && selectedFile?.analysis && (
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-gray-900">Analysis Results</h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">Updated just now</span>
                        <button className="p-1 hover:bg-gray-100 rounded-md transition-colors">
                          <RefreshCw className="w-4 h-4 text-gray-500" />
                        </button>
                      </div>
                    </div>

                    {/* Overview Cards */}
                    <div className="grid grid-cols-2 gap-4 mb-6">
                      <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase mb-1">Project</p>
                            <h4 className="text-base font-semibold text-gray-900 mb-1">{selectedFile.analysis.projectTitle || 'Untitled Project'}</h4>
                            <p className="text-sm text-gray-600">{selectedFile.analysis.clientName || 'No client specified'}</p>
                          </div>
                          <div className="bg-indigo-100 p-2 rounded-lg">
                            <Building className="w-5 h-5 text-indigo-600" />
                          </div>
                        </div>
                      </div>

                      <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-xs font-medium text-gray-500 uppercase mb-1">Due Date</p>
                            <h4 className="text-base font-semibold text-gray-900 mb-1">{selectedFile.analysis.submissionDeadline || 'Not specified'}</h4>
                            <p className="text-sm text-gray-600">Budget: {selectedFile.analysis.budget || 'Not specified'}</p>
                          </div>
                          <div className="bg-orange-100 p-2 rounded-lg">
                            <Calendar className="w-5 h-5 text-orange-600" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Project Summary */}
                    <div className="bg-gradient-to-r from-indigo-50 to-blue-50 p-4 rounded-lg mb-6">
                      <h4 className="font-medium text-gray-900 mb-2 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        Summary
                      </h4>
                      <p className="text-sm text-gray-700 leading-relaxed">
                        {selectedFile.analysis.summary}
                      </p>
                    </div>

                    {/* Smart Content Extraction Cards */}
                    <div className="space-y-3">
                      {selectedFile.analysis.sections.map(section => {
                        const sectionColors: Record<string, { border: string; bg: string; icon: string; progress: string }> = {
                          'requirements': { border: 'border-l-indigo-500', bg: 'bg-indigo-50', icon: 'text-indigo-600', progress: 'bg-indigo-500' },
                          'compliance': { border: 'border-l-emerald-500', bg: 'bg-emerald-50', icon: 'text-emerald-600', progress: 'bg-emerald-500' },
                          'technologies': { border: 'border-l-purple-500', bg: 'bg-purple-50', icon: 'text-purple-600', progress: 'bg-purple-500' },
                          'timeline': { border: 'border-l-amber-500', bg: 'bg-amber-50', icon: 'text-amber-600', progress: 'bg-amber-500' },
                          'security': { border: 'border-l-rose-500', bg: 'bg-rose-50', icon: 'text-rose-600', progress: 'bg-rose-500' },
                          'scope': { border: 'border-l-sky-500', bg: 'bg-sky-50', icon: 'text-sky-600', progress: 'bg-sky-500' },
                        };
                        const defaultColors = { border: 'border-l-indigo-500', bg: 'bg-indigo-50', icon: 'text-indigo-600', progress: 'bg-indigo-500' };
                        const colors = sectionColors[section.id] ?? defaultColors;
                        const completedItems = section.items.filter(i => i.status === 'met').length;
                        const progress = section.items.length > 0 ? Math.round((completedItems / section.items.length) * 100) : 0;

                        return (
                          <motion.div 
                            key={section.id} 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`bg-white rounded-lg border-l-4 ${colors.border} shadow-[0_1px_3px_rgba(0,0,0,0.1)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.1)] transition-all duration-200`}
                          >
                            <button
                              onClick={() => toggleSection(section.id)}
                              className="w-full flex items-center justify-between p-4 hover:bg-gray-50/50 transition-colors rounded-tr-lg"
                            >
                              <div className="flex items-center gap-3">
                                <div className={`${colors.bg} p-2.5 rounded-xl`}>
                                  {sectionIcons[section.id]}
                                </div>
                                <div className="text-left">
                                  <h4 className="text-sm font-semibold text-gray-900">{section.title}</h4>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className="text-xs text-gray-500">{section.items.length} items</span>
                                    {progress > 0 && (
                                      <>
                                        <span className="text-gray-300">•</span>
                                        <div className="flex items-center gap-1.5">
                                          <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                            <div className={`h-full ${colors.progress} rounded-full transition-all`} style={{ width: `${progress}%` }} />
                                          </div>
                                          <span className="text-xs text-gray-500">{progress}%</span>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <ChevronDown 
                                className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${expandedSections.has(section.id) ? 'rotate-180' : ''}`} 
                              />
                            </button>

                            <AnimatePresence>
                              {expandedSections.has(section.id) && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.2 }}
                                  className="overflow-hidden"
                                >
                                  <div className="border-t border-gray-100 p-3 space-y-2.5 bg-gradient-to-b from-gray-50/50 to-white">
                                    {section.items.map((item, idx) => (
                                      <motion.div
                                        key={item.id}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: idx * 0.05 }}
                                        onClick={() => openItemInDocument(item)}
                                        className="group p-4 bg-white border border-gray-200 rounded-xl hover:border-indigo-300 hover:shadow-md cursor-pointer transition-all duration-200"
                                      >
                                        {/* Card Header */}
                                        <div className="flex items-start justify-between gap-3 mb-3">
                                          <div className="flex-1">
                                            <p className="text-sm font-semibold text-gray-900 group-hover:text-indigo-700 transition-colors">
                                              {item.title}
                                            </p>
                                          </div>
                                          <div className="flex items-center gap-1.5 flex-shrink-0">
                                            {item.priority && (
                                              <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                                                item.priority === 'critical' ? 'bg-red-100 text-red-700 ring-1 ring-red-200' : 
                                                item.priority === 'high' ? 'bg-orange-100 text-orange-700 ring-1 ring-orange-200' : 
                                                item.priority === 'medium' ? 'bg-amber-100 text-amber-700 ring-1 ring-amber-200' : 
                                                'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200'
                                              }`}>
                                                {item.priority === 'critical' ? '🔴' : item.priority === 'high' ? '🟠' : item.priority === 'medium' ? '🟡' : '🟢'} {item.priority.toUpperCase()}
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        {/* Extracted Quote/Description */}
                                        <div className="mb-3 p-3 bg-gray-50 rounded-lg border-l-2 border-gray-300">
                                          <p className="text-xs text-gray-600 leading-relaxed italic">
                                            "{item.description}"
                                          </p>
                                        </div>

                                        {/* Card Footer */}
                                        <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                                          <div className="flex items-center gap-2">
                                            {item.pageRef && (
                                              <button 
                                                onClick={(e) => { e.stopPropagation(); openItemInDocument(item); }}
                                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-lg hover:bg-indigo-100 transition-colors"
                                              >
                                                <FileText className="w-3.5 h-3.5" />
                                                {item.pageRef}
                                              </button>
                                            )}
                                            {item.status && (
                                              <span className={`px-2 py-1 text-xs font-medium rounded-lg ${
                                                item.status === 'met' ? 'bg-emerald-50 text-emerald-700' : 
                                                item.status === 'partial' ? 'bg-amber-50 text-amber-700' : 
                                                item.status === 'unmet' ? 'bg-red-50 text-red-700' : 
                                                'bg-blue-50 text-blue-700'
                                              }`}>
                                                {item.status === 'met' ? '✓ Met' : item.status === 'partial' ? '◐ Partial' : item.status === 'unmet' ? '✗ Unmet' : '⟳ Review'}
                                              </span>
                                            )}
                                          </div>
                                          <button 
                                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all opacity-0 group-hover:opacity-100" 
                                            onClick={(e) => { e.stopPropagation(); openItemInDocument(item); }}
                                          >
                                            <ExternalLink className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </motion.div>
                                    ))}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeTab === 'cloudtools' && (
                  <div className="p-4">
                    <h3 className="font-semibold text-gray-900 mb-4">Recommended Cloud Services</h3>
                    
                    {selectedFile.analysis.toolRecommendations && selectedFile.analysis.toolRecommendations.length > 0 ? (
                      <div className="space-y-3">
                        {['GCP', 'AWS', 'Azure', 'Databricks'].map(provider => {
                          const providerRecs = selectedFile.analysis!.toolRecommendations!.filter(r => r.provider === provider);
                          if (providerRecs.length === 0) return null;

                          return (
                            <div key={provider} className="border border-gray-200 rounded">
                              <div className={`p-3 border-b border-gray-200 flex items-center justify-between ${
                                provider === 'GCP' ? 'bg-blue-50' :
                                provider === 'AWS' ? 'bg-orange-50' :
                                provider === 'Azure' ? 'bg-sky-50' :
                                'bg-red-50'
                              }`}>
                                <div className="flex items-center gap-2">
                                  <Cloud className={`w-4 h-4 ${
                                    provider === 'GCP' ? 'text-blue-600' :
                                    provider === 'AWS' ? 'text-orange-600' :
                                    provider === 'Azure' ? 'text-sky-600' :
                                    'text-red-600'
                                  }`} />
                                  <span className="font-semibold text-sm text-gray-900">{provider}</span>
                                  <span className="px-2 py-0.5 bg-white text-gray-600 text-xs rounded-full">
                                    {providerRecs.length}
                                  </span>
                                </div>
                              </div>
                              <div className="p-2 space-y-2">
                                {providerRecs.map(rec => (
                                  <div
                                    key={rec.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => openItemInDocument({ ...rec, id: rec.id, title: rec.title, description: rec.description })}
                                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openItemInDocument({ ...rec, id: rec.id, title: rec.title, description: rec.description }); } }}
                                    className="p-3 border border-gray-200 rounded hover:border-indigo-300 hover:bg-indigo-50 cursor-pointer"
                                  >
                                    <div className="flex items-start justify-between mb-1">
                                      <p className="text-sm font-medium text-gray-900">{rec.title}</p>
                                      <ExternalLink className="w-3 h-3 text-gray-400" />
                                    </div>
                                    <p className="text-xs text-gray-600 mb-2">{rec.description}</p>
                                    {rec.pageRef && (
                                      <div className="flex items-center gap-1 text-xs text-gray-500">
                                        <span>Based on:</span>
                                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded">
                                          {rec.pageRef}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}

                        <div className="flex gap-2 pt-2">
                          <button className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded text-sm font-medium hover:bg-gray-50">
                            Compare All
                          </button>
                          <button className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded text-sm font-medium hover:bg-indigo-700">
                            Export to Proposal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <Cloud className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                        <p className="text-sm">No cloud tool recommendations available</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'chat' && (
                  <div className="flex flex-col h-full">
                    <div className="flex-1 overflow-auto p-4">
                      {chatMessages.length === 0 ? (
                        <div>
                          <div className="text-center py-8 text-gray-400">
                            <Bot className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                            <p className="text-sm">Ask anything about this document</p>
                          </div>
                          
                          <div className="flex flex-wrap gap-2 mt-4">
                            {[
                              'What are the critical deadlines and milestones?',
                              'Summarize the budget requirements and constraints',
                              'What technology stack is required or recommended?',
                              'List all compliance and certification requirements',
                              'What are the biggest risks in this RFP?',
                              'Generate a win strategy for this proposal',
                              'What differentiators should we highlight?',
                              'Suggest pricing approach based on scope'
                            ].map(q => (
                              <button
                                key={q}
                                onClick={() => {
                                  setChatInput(q);
                                  setTimeout(() => sendChatMessage(), 100);
                                }}
                                className="px-3 py-1.5 bg-gray-100 text-gray-700 text-sm rounded hover:bg-gray-200"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {chatMessages.map(message => (
                            <div
                              key={message.id}
                              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                              {message.role === 'assistant' && (
                                <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center mr-2 flex-shrink-0">
                                  <Sparkles className="w-3 h-3 text-indigo-600" />
                                </div>
                              )}
                              <div className={`max-w-[80%] px-3 py-2 rounded-lg text-sm ${
                                message.role === 'user'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-gray-100 text-gray-900'
                              }`}>
                                {message.content}
                              </div>
                            </div>
                          ))}
                          {isChatLoading && (
                            <div className="flex justify-start">
                              <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center mr-2">
                                <Sparkles className="w-3 h-3 text-indigo-600" />
                              </div>
                              <div className="bg-gray-100 rounded-lg px-3 py-2">
                                <Loader2 className="w-4 h-4 animate-spin text-gray-500" />
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-4 border-t border-gray-200">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && sendChatMessage()}
                          placeholder="Ask anything..."
                          className="flex-1 px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          onClick={sendChatMessage}
                          disabled={!chatInput.trim() || isChatLoading}
                          className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ====== READINESS TAB ====== */}
                {activeTab === 'readiness' && selectedFile?.status === 'completed' && selectedFile?.analysis && (() => {
                  const readiness = computeReadinessScore(selectedFile.analysis);
                  const actionItems = extractActionItems(selectedFile.analysis);
                  const risks = generateRiskMatrix(selectedFile.analysis);
                  const scoreColor = readiness.score >= 70 ? 'text-emerald-600' : readiness.score >= 40 ? 'text-amber-600' : 'text-red-600';
                  const scoreRingColor = readiness.score >= 70 ? 'stroke-emerald-500' : readiness.score >= 40 ? 'stroke-amber-500' : 'stroke-red-500';
                  const scoreBg = readiness.score >= 70 ? 'from-emerald-50 to-green-50' : readiness.score >= 40 ? 'from-amber-50 to-yellow-50' : 'from-red-50 to-rose-50';
                  
                  return (
                    <div className="p-4 space-y-5">
                      {/* Readiness Score Gauge */}
                      <div className={`bg-gradient-to-br ${scoreBg} rounded-xl p-5 border border-gray-100`}>
                        <div className="flex items-center gap-5">
                          <div className="relative w-24 h-24 flex-shrink-0">
                            <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                              <circle cx="50" cy="50" r="42" fill="none" stroke="#e5e7eb" strokeWidth="8" />
                              <circle cx="50" cy="50" r="42" fill="none" className={scoreRingColor} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${readiness.score * 2.64} 264`} />
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center">
                              <span className={`text-2xl font-bold ${scoreColor}`}>{readiness.score}</span>
                              <span className="text-[9px] text-gray-500 -mt-0.5">/100</span>
                            </div>
                          </div>
                          <div className="flex-1">
                            <h3 className="text-sm font-bold text-gray-900 mb-1">Proposal Readiness</h3>
                            <p className="text-xs text-gray-600 leading-relaxed">
                              {readiness.score >= 70 ? 'Strong position. Most requirements are addressed.' :
                               readiness.score >= 40 ? 'Moderate readiness. Several gaps need attention.' :
                               'Low readiness. Significant preparation needed.'}
                            </p>
                          </div>
                        </div>
                        
                        {/* Score Breakdown */}
                        <div className="mt-4 space-y-2.5">
                          {readiness.breakdown.map(item => (
                            <div key={item.label}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] font-medium text-gray-700">{item.label}</span>
                                <span className="text-[10px] text-gray-500">{item.score}/{item.max}</span>
                              </div>
                              <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all bg-${item.color}-500`}
                                  style={{ width: `${(item.score / item.max) * 100}%`, backgroundColor: item.color === 'indigo' ? '#6366f1' : item.color === 'emerald' ? '#10b981' : item.color === 'purple' ? '#a855f7' : item.color === 'rose' ? '#f43f5e' : '#f59e0b' }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Key Action Items */}
                      {actionItems.length > 0 && (
                        <div>
                          <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                            <Target className="w-4 h-4 text-indigo-600" />
                            Key Action Items ({actionItems.length})
                          </h4>
                          <div className="space-y-2">
                            {actionItems.map((item, idx) => (
                              <div key={item.id} className="flex items-start gap-2.5 p-2.5 bg-white border border-gray-200 rounded-lg hover:border-indigo-200 transition-colors">
                                <span className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                                  item.priority === 'critical' ? 'bg-red-100 text-red-700' :
                                  item.priority === 'high' ? 'bg-orange-100 text-orange-700' :
                                  item.priority === 'medium' ? 'bg-amber-100 text-amber-700' :
                                  'bg-green-100 text-green-700'
                                }`}>
                                  {idx + 1}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium text-gray-800 leading-relaxed">{item.text}</p>
                                  <div className="flex items-center gap-2 mt-1">
                                    <span className={`px-1.5 py-0.5 text-[9px] font-semibold rounded ${
                                      item.priority === 'critical' ? 'bg-red-50 text-red-600' :
                                      item.priority === 'high' ? 'bg-orange-50 text-orange-600' :
                                      'bg-gray-50 text-gray-500'
                                    }`}>{item.priority.toUpperCase()}</span>
                                    <span className="text-[9px] text-gray-400">{item.category}</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Risk Matrix */}
                      {risks.length > 0 && (
                        <div>
                          <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            Risk Assessment ({risks.length})
                          </h4>
                          <div className="space-y-2">
                            {risks.map(risk => (
                              <div key={risk.id} className={`p-3 rounded-lg border ${risk.color}`}>
                                <div className="flex items-start justify-between gap-2 mb-1.5">
                                  <p className="text-xs font-semibold text-gray-900">{risk.risk}</p>
                                  <div className="flex gap-1 flex-shrink-0">
                                    <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                                      risk.likelihood === 'High' ? 'bg-red-100 text-red-700' : risk.likelihood === 'Medium' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
                                    }`}>L:{risk.likelihood}</span>
                                    <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                                      risk.impact === 'High' ? 'bg-red-100 text-red-700' : risk.impact === 'Medium' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
                                    }`}>I:{risk.impact}</span>
                                  </div>
                                </div>
                                <p className="text-[10px] text-gray-600 leading-relaxed">
                                  <span className="font-semibold">Mitigation:</span> {risk.mitigation}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {activeTab === 'readiness' && selectedFile?.status !== 'completed' && (
                  <div className="p-8 text-center text-gray-500">
                    <Shield className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                    <p className="text-sm">Analyze the document first to see readiness score</p>
                  </div>
                )}

                {/* ====== PROPOSAL TAB ====== */}
                {activeTab === 'proposal' && selectedFile?.status === 'completed' && selectedFile?.analysis && (
                  <div className="p-4 space-y-4">
                    <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl p-4 border border-indigo-100">
                      <h3 className="text-sm font-bold text-gray-900 mb-1 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        AI Proposal Outline Generator
                      </h3>
                      <p className="text-xs text-gray-600 mb-3">
                        Generate a structured proposal outline based on the RFP analysis. Use it as a starting point for your team.
                      </p>
                      <button
                        onClick={generateProposalOutline}
                        disabled={isGeneratingOutline}
                        className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl text-sm font-medium hover:from-indigo-700 hover:to-purple-700 transition-all shadow-sm disabled:opacity-50"
                      >
                        {isGeneratingOutline ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Generating Outline...
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            {proposalOutline ? 'Regenerate Outline' : 'Generate Proposal Outline'}
                          </>
                        )}
                      </button>
                    </div>

                    {proposalOutline && (
                      <div className="bg-white border border-gray-200 rounded-xl p-6 prose prose-sm max-w-none">
                        <div className="text-sm text-gray-800 leading-relaxed" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
                          {proposalOutline.split('\n').map((line, i) => {
                            // Inline markdown processor
                            const renderInline = (text: string) => {
                              const parts: React.ReactNode[] = [];
                              let remaining = text;
                              let key = 0;
                              while (remaining.length > 0) {
                                // Bold-italic ***text***
                                const bim = remaining.match(/\*\*\*(.*?)\*\*\*/);
                                // Bold **text**
                                const bm = remaining.match(/\*\*(.*?)\*\*/);
                                // Italic *text*
                                const im = remaining.match(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/);

                                let firstMatch: RegExpMatchArray | null = null;
                                let matchType = '';
                                [{ m: bim, t: 'bi' }, { m: bm, t: 'b' }, { m: im, t: 'i' }].forEach(({ m, t }) => {
                                  if (m && m.index !== undefined && (!firstMatch || m.index < (firstMatch.index ?? Infinity))) {
                                    firstMatch = m;
                                    matchType = t;
                                  }
                                });

                                if (!firstMatch || firstMatch.index === undefined) {
                                  parts.push(remaining);
                                  break;
                                }

                                if (firstMatch.index > 0) {
                                  parts.push(remaining.slice(0, firstMatch.index));
                                }

                                if (matchType === 'bi') {
                                  parts.push(<strong key={key++} className="font-bold italic text-indigo-800">{firstMatch[1]}</strong>);
                                } else if (matchType === 'b') {
                                  parts.push(<strong key={key++} className="font-semibold text-gray-900">{firstMatch[1]}</strong>);
                                } else {
                                  parts.push(<em key={key++} className="italic text-gray-600">{firstMatch[1]}</em>);
                                }

                                remaining = remaining.slice(firstMatch.index + firstMatch[0].length);
                              }
                              return parts;
                            };

                            if (line.startsWith('# ')) return <h2 key={i} className="text-xl font-bold text-indigo-900 mt-6 mb-3 pb-2 border-b border-indigo-100">{renderInline(line.slice(2))}</h2>;
                            if (line.startsWith('## ')) return <h3 key={i} className="text-base font-bold text-gray-900 mt-5 mb-2 flex items-center gap-2"><ChevronRight className="w-4 h-4 text-indigo-500" />{renderInline(line.slice(3))}</h3>;
                            if (line.startsWith('### ')) return <h4 key={i} className="text-sm font-semibold text-gray-700 mt-3 mb-1.5">{renderInline(line.slice(4))}</h4>;
                            if (line.match(/^\d+\.\s/)) return <div key={i} className="flex items-start gap-2.5 ml-1 mb-1.5"><span className="text-xs font-bold text-indigo-600 mt-0.5 min-w-[18px]">{line.match(/^(\d+)\./)?.[1]}.</span><span className="text-xs text-gray-700 leading-relaxed">{renderInline(line.replace(/^\d+\.\s*/, ''))}</span></div>;
                            if (line.startsWith('- ')) return <div key={i} className="flex items-start gap-2.5 ml-3 mb-1.5"><span className="w-1.5 h-1.5 bg-indigo-400 rounded-full mt-1.5 flex-shrink-0" /><span className="text-xs text-gray-700 leading-relaxed">{renderInline(line.slice(2))}</span></div>;
                            if (line.trim() === '') return <div key={i} className="h-2" />;
                            if (line.startsWith('---')) return <hr key={i} className="my-4 border-gray-200" />;
                            return <p key={i} className="text-xs text-gray-700 mb-1.5 leading-relaxed">{renderInline(line)}</p>;
                          })}
                        </div>
                        <div className="flex gap-2 mt-4 pt-3 border-t border-gray-100">
                          <button
                            onClick={() => {
                              if (!proposalOutline) return;
                              navigator.clipboard.writeText(proposalOutline);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                          >
                            <Clipboard className="w-3.5 h-3.5" />
                            Copy
                          </button>
                          <button
                            onClick={() => {
                              if (!proposalOutline) return;
                              const blob = new Blob([proposalOutline], { type: 'text/markdown' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `proposal_outline_${selectedFile.name.replace(/\.[^/.]+$/, '')}.md`;
                              a.click();
                              URL.revokeObjectURL(url);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'proposal' && selectedFile?.status !== 'completed' && (
                  <div className="p-8 text-center text-gray-500">
                    <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                    <p className="text-sm">Analyze the document first to generate proposal outline</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-md">
              <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-red-500" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Analysis Failed</h3>
              <p className="text-sm text-gray-600 mb-6">{selectedFile.error || 'An error occurred during analysis. Please try again.'}</p>
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={() => analyzeFile(selectedFile.id)}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry Analysis
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
                >
                  <Upload className="w-4 h-4" />
                  Re-upload Document
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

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
