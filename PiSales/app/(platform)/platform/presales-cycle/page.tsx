"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from "@/app/context/AuthContext";
import {
  ClipboardList, FileText, Send, RefreshCw, CheckCircle, Plus, ChevronRight,
  Calendar, DollarSign, ArrowRight, Edit, Trash2, Eye, MessageSquare, Download, Bot,
  History, X, Upload, Sparkles, Loader2, TrendingUp, TrendingDown, Filter, Search,
  BarChart3, Clock, Target, Handshake, Check, AlertCircle, User, LayoutGrid, List,
  Trophy, BookOpen, Library
} from 'lucide-react';
import dynamic from 'next/dynamic';

const PresalesOutcomes = dynamic(() => import('@/components/Presales/PresalesOutcomes'), { ssr: false });
const PresalesReferences = dynamic(() => import('@/components/Presales/PresalesReferences'), { ssr: false });
const PresalesAnalytics = dynamic(() => import('@/components/Presales/PresalesAnalytics'), { ssr: false });

const API_BASE_URL = '';

const CYCLE_STAGES = [
  { 
    id: 'sales', 
    name: 'Sales', 
    icon: Handshake, 
    color: '#1e293b',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
    lightBg: 'rgba(30, 41, 59, 0.05)',
    avgDays: 5
  },
  { 
    id: 'requirements', 
    name: 'Requirement Gathering', 
    icon: ClipboardList, 
    color: '#334155',
    gradient: 'linear-gradient(135deg, #334155 0%, #1e293b 100%)',
    lightBg: 'rgba(51, 65, 85, 0.05)',
    avgDays: 7
  },
  { 
    id: 'proposal', 
    name: 'Preparing Proposal', 
    icon: FileText, 
    color: '#475569',
    gradient: 'linear-gradient(135deg, #475569 0%, #334155 100%)',
    lightBg: 'rgba(71, 85, 105, 0.05)',
    avgDays: 10
  },
  { 
    id: 'submission', 
    name: 'Submission', 
    icon: Send, 
    color: '#f97316',
    gradient: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
    lightBg: 'rgba(249, 115, 22, 0.05)',
    avgDays: 3
  },
  { 
    id: 'update', 
    name: 'Updated Proposal', 
    icon: RefreshCw, 
    color: '#64748b',
    gradient: 'linear-gradient(135deg, #64748b 0%, #475569 100%)',
    lightBg: 'rgba(100, 116, 139, 0.05)',
    avgDays: 5
  },
  { 
    id: 'renewal', 
    name: 'Renewal', 
    icon: CheckCircle, 
    color: '#10b981',
    gradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    lightBg: 'rgba(16, 185, 129, 0.05)',
    avgDays: 2
  },
];

const CSS_VARS = {
  '--space-xs': '4px',
  '--space-sm': '8px',
  '--space-md': '16px',
  '--space-lg': '24px',
  '--space-xl': '32px',
  '--radius-sm': '4px',
  '--radius-md': '8px',
  '--radius-lg': '12px',
  '--radius-xl': '16px',
  '--shadow-sm': '0 1px 2px rgba(0,0,0,0.05)',
  '--shadow-md': '0 2px 8px rgba(0,0,0,0.1)',
  '--shadow-lg': '0 8px 24px rgba(0,0,0,0.15)',
  '--transition-fast': 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
  '--transition-normal': 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
} as React.CSSProperties;

interface Document {
  id: string;
  name: string;
  type: string;
  status: string;
  url?: string;
  createdAt: string;
  analysis?: string;
  analyzing?: boolean;
}

interface Deal {
  id: string;
  clientName: string;
  projectName: string;
  value: number;
  stage: string;
  dueDate: string;
  assignee: string;
  priority: 'high' | 'medium' | 'low';
  daysInStage?: number | undefined;
  totalCycleDays?: number | undefined;
  createdAt?: string | undefined;
  documents?: Document[] | undefined;
  activities?: any[] | undefined;
}

interface FilterState {
  search: string;
  clients: string[];
  assignees: string[];
  dateRange: { start: string; end: string } | null;
  valueRange: { min: number; max: number } | null;
  priorities: string[];
}

const ProgressRing = ({ progress, color, size = 40 }: { progress: number; color: string; size?: number }) => {
  const strokeWidth = 3;
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (progress / 100) * circumference;
  
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#e5e7eb"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
    </svg>
  );
};

const TrendIndicator = ({ value, isPositive }: { value: number; isPositive: boolean }) => (
  <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${isPositive ? 'text-emerald-600' : 'text-red-500'}`}>
    {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
    {Math.abs(value)}%
  </span>
);

const MetricCard = ({ 
  label, 
  value, 
  trend, 
  icon: Icon, 
  color,
  onClick 
}: { 
  label: string; 
  value: string; 
  trend?: { value: number; isPositive: boolean };
  icon: React.ElementType;
  color: string;
  onClick?: () => void;
}) => (
  <motion.div 
    whileHover={{ scale: 1.02, y: -2 }}
    onClick={onClick}
    className={`bg-white rounded-xl p-4 border border-slate-200 shadow-sm cursor-pointer transition-shadow hover:shadow-md`}
    style={{ borderLeft: `4px solid ${color}` }}
  >
    <div className="flex items-start justify-between">
      <div>
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
        {trend && <TrendIndicator value={trend.value} isPositive={trend.isPositive} />}
      </div>
      <div className="p-2 rounded-lg" style={{ backgroundColor: `${color}15` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
    </div>
  </motion.div>
);

const ClientAvatar = ({ name, size = 32 }: { name: string; size?: number }) => {
  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  const colors = ['#2563eb', '#7c3aed', '#dc2626', '#ea580c', '#16a34a', '#0891b2'];
  const colorIndex = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % colors.length;
  
  return (
    <div 
      className="rounded-full flex items-center justify-center text-white font-medium flex-shrink-0"
      style={{ width: size, height: size, backgroundColor: colors[colorIndex], fontSize: size * 0.4 }}
    >
      {initials}
    </div>
  );
};

export default function PresalesCyclePage() {
  const { user, currentTenantId } = useAuth();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [mainTab, setMainTab] = useState<'pipeline' | 'outcomes' | 'references' | 'analytics'>('pipeline');
  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [showNewDealModal, setShowNewDealModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'documents' | 'activity'>('details');
  const [, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  
  const [showFilterSidebar, setShowFilterSidebar] = useState(false);
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    clients: [],
    assignees: [],
    dateRange: null,
    valueRange: null,
    priorities: [],
  });
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [draggingDeal, setDraggingDeal] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [showAnalysisModal, setShowAnalysisModal] = useState<Document | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [commentText, setCommentText] = useState('');
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [architects, setArchitects] = useState<{email: string; name: string}[]>([]);
  const [dealActivities, setDealActivities] = useState<any[]>([]);
  
  const [newDealForm, setNewDealForm] = useState({ name: '', client_name: '', value: '', due_date: '', stage: 'sales', description: '' });

  useEffect(() => {
    const projectIdStr = localStorage.getItem('selectedProjectId');
    if (projectIdStr) setProjectId(Number.parseInt(projectIdStr, 10));
  }, []);

  useEffect(() => {
    if (projectId && user?.email) {
      fetchProjectInfo();
      fetchDeals();
    }
  }, [projectId, user?.email]);

  // Auto-open deal if navigating from an alert
  useEffect(() => {
    const openDealId = localStorage.getItem('openDealId');
    if (openDealId && deals.length > 0) {
      const dealToOpen = deals.find(d => d.id === openDealId);
      if (dealToOpen) {
        handleSelectDeal(dealToOpen);
        setActiveTab('activity'); // Open activity tab where mentions are shown
      }
      localStorage.removeItem('openDealId');
    }
  }, [deals]);

  const fetchProjectInfo = async () => {
    if (!projectId || !user?.email) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setProjectInfo(data);
        setNewDealForm(prev => ({...prev, client_name: data.client_name}));
      }
    } catch (err) { console.error('Failed to fetch project info:', err); }
  };

  const fetchDeals = async () => {
    if (!projectId || !user?.email) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        const transformedDeals = data.map((deal: any) => {
          const createdAt = deal.created_at ? new Date(deal.created_at) : new Date();
          const daysInStage = Math.floor((new Date().getTime() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
          const dueDate = deal.due_date || new Date(createdAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
          return {
            id: deal.id.toString(),
            clientName: deal.client_name || projectInfo?.client_name || 'Client',
            projectName: deal.name,
            value: deal.value,
            stage: deal.stage.toLowerCase(),
            dueDate,
            assignee: deal.assigned_to || user?.name || 'Unassigned',
            priority: deal.priority ? deal.priority.toLowerCase() : 'medium',
            daysInStage,
            documents: [],
            activities: [],
          };
        });
        setDeals(transformedDeals);
      }
    } catch (err) { console.error('Failed to fetch deals:', err); }
    finally { setLoading(false); }
  };

  const handleCreateDeal = async () => {
    console.log('handleCreateDeal called', { projectId, userEmail: user?.email, newDealForm });
    
    if (!newDealForm.name || !newDealForm.value) {
      alert('Please fill in Deal Name and Deal Value');
      return;
    }
    
    if (!projectId) {
      alert('No project selected. Please select a project first.');
      return;
    }
    
    if (!user?.email) {
      alert('User not authenticated. Please log in again.');
      return;
    }
    
    try {
      const params = new URLSearchParams({
        project_id: projectId.toString(), 
        user_email: user.email, 
        name: newDealForm.name,
        client_name: newDealForm.client_name || projectInfo?.client_name || 'Client', 
        value: newDealForm.value, 
        stage: newDealForm.stage, 
        description: newDealForm.description || ''
      });
      if (newDealForm.due_date) params.append('due_date', newDealForm.due_date);
      
      console.log('Creating deal with params:', params.toString());
      const res = await fetch(`${API_BASE_URL}/api/presales/deals?${params.toString()}`, { method: 'POST' });
      
      if (res.ok) {
        const newDeal = await res.json();
        console.log('Deal created successfully:', newDeal);
        // Log activity for deal creation
        await logActivity('deal_created', `Created new deal: ${newDealForm.name}`, 'deal', newDeal.id?.toString(), newDealForm.name);
        await fetchDeals();
        setShowNewDealModal(false);
        setNewDealForm({ name: '', client_name: projectInfo?.client_name || '', value: '', due_date: '', stage: 'sales', description: '' });
      } else {
        const errorText = await res.text();
        console.error('Failed to create deal:', res.status, errorText);
        alert(`Failed to create deal: ${errorText || res.statusText}`);
      }
    } catch (err) { 
      console.error('Failed to create deal:', err); 
      alert('Failed to create deal. Please try again.');
    }
  };

  const analyzeDocument = async (doc: Document): Promise<string> => {
    // Use Diana AI to analyze the document
    try {
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Analyze this document named "${doc.name}" (type: ${doc.type}). The document URL is: ${doc.url}

Please provide a comprehensive analysis including:
1. **Document Summary**: What is this document about?
2. **Key Points**: Main topics and important information found
3. **Technical Details**: Any technical specifications, requirements, or architecture details
4. **Budget/Timeline**: Any financial or timeline information mentioned
5. **Recommendations**: Suggestions for next steps or areas needing clarification

Format your response in markdown.`,
          user_email: user?.email || 'anonymous',
          conversation_id: `doc-analysis-${doc.id}`,
        })
      });

      if (response.ok) {
        const data = await response.json();
        return data.response || `**Document Analysis: ${doc.name}**\n\nAnalysis completed. Please review the document for detailed information.`;
      }
    } catch (error) {
      console.error('Diana analysis error:', error);
    }
    
    // Fallback analysis if API fails
    return `**Document Analysis: ${doc.name}**\n\n**Summary:** Document uploaded successfully.\n\n**Type:** ${doc.type.toUpperCase()}\n\n**Status:** Ready for review\n\n**Note:** For detailed AI analysis, please use "Generate with Diana" to create a comprehensive report.`;
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedDeal || !user?.email || !projectInfo) return;
    
    setUploadingDoc(true);
    try {
      // Get organization info for the project
      const orgRes = await fetch(`${API_BASE_URL}/api/organizations/${projectInfo.organization_id}?user_email=${encodeURIComponent(user.email)}`);
      if (!orgRes.ok) throw new Error('Failed to get organization info');
      const orgData = await orgRes.json();

      // Upload to GCS project files folder
      const formData = new FormData();
      formData.append('file', file);
      formData.append('user_email', user.email);
      formData.append('org_name', orgData.name);
      formData.append('project_name', projectInfo.name);
      formData.append('type', file.type.startsWith('image/') ? 'image' : 'file');
      
      const res = await fetch(`${API_BASE_URL}/api/storage/upload`, { method: 'POST', body: formData });
      
      if (res.ok) {
        const data = await res.json();
        const newDoc: Document = {
          id: Date.now().toString(),
          name: file.name,
          type: file.name.split('.').pop() || 'file',
          status: 'analyzing',
          url: data.url,
          createdAt: new Date().toISOString(),
          analyzing: true,
        };
        
        const updatedDeal = { ...selectedDeal, documents: [...(selectedDeal.documents || []), newDoc] };
        setSelectedDeal(updatedDeal);
        
        // Run Diana analysis
        const analysis = await analyzeDocument(newDoc);
        newDoc.analysis = analysis;
        newDoc.analyzing = false;
        newDoc.status = 'analyzed';
        
        // Save document to database for persistence
        await fetch(`${API_BASE_URL}/api/presales/deals/documents?deal_id=${selectedDeal.id}&user_email=${encodeURIComponent(user.email)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            type: file.name.split('.').pop() || 'file',
            url: data.url,
            analysis: analysis
          })
        });
        
        // Log activity for document upload
        await logActivity('document_uploaded', `Uploaded document: ${file.name}`, 'document', newDoc.id, file.name);
        
        setSelectedDeal({ ...updatedDeal, documents: updatedDeal.documents?.map(d => d.id === newDoc.id ? newDoc : d) });
      }
    } catch (err) { console.error('Failed to upload document:', err); }
    finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!selectedDeal || !user?.email) return;
    
    // Delete from database
    await fetch(`${API_BASE_URL}/api/presales/deals/documents?document_id=${docId}&user_email=${encodeURIComponent(user.email)}`, {
      method: 'DELETE'
    });
    
    setSelectedDeal({ ...selectedDeal, documents: selectedDeal.documents?.filter(d => d.id !== docId) });
  };

  const loadDealDocuments = async (dealId: string): Promise<Document[]> => {
    if (!user?.email) return [];
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals/documents?deal_id=${dealId}&user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const docs = await res.json();
        return docs.map((doc: any) => ({
          id: doc.id.toString(),
          name: doc.name,
          type: doc.type,
          status: doc.status,
          url: doc.url,
          analysis: doc.analysis,
          createdAt: doc.created_at,
          analyzing: false
        }));
      }
    } catch (err) {
      console.error('Failed to load deal documents:', err);
    }
    return [];
  };

  const handleSelectDeal = async (deal: Deal) => {
    // Load documents from database when deal is selected
    const documents = await loadDealDocuments(deal.id);
    setSelectedDeal({ ...deal, documents });
    
    // Load activities for this deal
    loadDealActivities(deal.id);
    
    // Load architects for @mention
    loadArchitects();
  };

  const handleDeleteDeal = async () => {
    if (!selectedDeal || !user?.email) return;
    
    if (!confirm(`Are you sure you want to delete "${selectedDeal.projectName}"? This action cannot be undone.`)) {
      return;
    }
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals/${selectedDeal.id}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'DELETE'
      });
      
      if (res.ok) {
        await logActivity('deal_deleted', `Deleted deal: ${selectedDeal.projectName}`, 'deal', selectedDeal.id, selectedDeal.projectName);
        setSelectedDeal(null);
        await fetchDeals();
      } else {
        const errorText = await res.text();
        alert(`Failed to delete deal: ${errorText || res.statusText}`);
      }
    } catch (err) {
      console.error('Failed to delete deal:', err);
      alert('Failed to delete deal. Please try again.');
    }
  };

  const handleEditDeal = () => {
    if (!selectedDeal) return;
    // Pre-fill the new deal form with selected deal data for editing
    setNewDealForm({
      name: selectedDeal.projectName,
      client_name: selectedDeal.clientName,
      value: selectedDeal.value.toString(),
      due_date: selectedDeal.dueDate,
      stage: selectedDeal.stage,
      description: ''
    });
    setSelectedDeal(null);
    setShowNewDealModal(true);
  };

  const handleExportData = () => {
    const csvData = deals.map(deal => ({
      'Deal Name': deal.projectName,
      'Client': deal.clientName,
      'Value': deal.value,
      'Stage': CYCLE_STAGES.find(s => s.id === deal.stage)?.name || deal.stage,
      'Priority': deal.priority,
      'Due Date': deal.dueDate,
      'Assignee': deal.assignee,
      'Days in Stage': deal.daysInStage || 0
    }));
    
    const headers = Object.keys(csvData[0] || {});
    const csv = [
      headers.join(','),
      ...csvData.map(row => headers.map(h => `"${row[h as keyof typeof row] || ''}"`).join(','))
    ].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `presales-pipeline-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitDeal = async () => {
    if (!selectedDeal || !user?.email) return;
    
    const currentStageIndex = CYCLE_STAGES.findIndex(s => s.id === selectedDeal.stage);
    if (currentStageIndex >= CYCLE_STAGES.length - 1) return;
    
    const nextStage = CYCLE_STAGES[currentStageIndex + 1];
    if (!nextStage) return;
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals/${selectedDeal.id}?user_email=${encodeURIComponent(user.email)}&stage=${nextStage.id.toUpperCase()}`, {
        method: 'PUT'
      });
      
      if (res.ok) {
        await logActivity('stage_changed', `Moved deal to ${nextStage.name}`, 'deal', selectedDeal.id, selectedDeal.projectName);
        setSelectedDeal({ ...selectedDeal, stage: nextStage.id });
        await fetchDeals();
      } else {
        alert('Failed to update deal stage');
      }
    } catch (err) {
      console.error('Failed to update deal:', err);
      alert('Failed to update deal. Please try again.');
    }
  };

  const loadDealActivities = async (dealId: string) => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/activities?deal_id=${dealId}`);
      if (res.ok) {
        const activities = await res.json();
        setDealActivities(activities);
      }
    } catch (err) {
      console.error('Failed to load activities:', err);
    }
  };

  const loadArchitects = async () => {
    if (!projectInfo?.architects) return;
    try {
      // Parse architects from project info
      let archList: {email: string; name: string}[] = [];
      if (typeof projectInfo.architects === 'string') {
        try {
          archList = JSON.parse(projectInfo.architects);
        } catch {
          // Fallback for comma-separated format
          archList = projectInfo.architects.split(',').map((email: string) => ({ email: email.trim(), name: '' }));
        }
      }
      setArchitects(archList);
    } catch (err) {
      console.error('Failed to parse architects:', err);
    }
  };

  const handlePostComment = async () => {
    if (!commentText.trim() || !selectedDeal || !user?.email) return;
    
    try {
      // Check for @mentions
      const mentionRegex = /@(\S+)/g;
      const mentions = commentText.match(mentionRegex);
      
      // Log the activity
      await fetch(`${API_BASE_URL}/api/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          deal_id: selectedDeal.id,
          user_email: user.email,
          user_name: user.name || user.email,
          action_type: 'comment',
          action_description: commentText,
          entity_type: 'deal',
          entity_id: selectedDeal.id,
          entity_name: selectedDeal.projectName
        })
      });

      // Send alerts for mentions
      if (mentions) {
        for (const mention of mentions) {
          const mentionedName = mention.substring(1); // Remove @
          const mentionedArch = architects.find(a => 
            a.name === mentionedName || a.email === mentionedName || a.email.split('@')[0] === mentionedName
          );
          
          if (mentionedArch && mentionedArch.email !== user.email) {
            await fetch(`/api/alerts`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                user_email: mentionedArch.email,
                from_user_email: user.email,
                from_user_name: user.name || user.email,
                project_id: projectId,
                deal_id: selectedDeal.id,
                alert_type: 'mention',
                title: `${user.name || user.email} mentioned you`,
                message: commentText,
                entity_type: 'deal',
                entity_id: selectedDeal.id
              })
            });
          }
        }
      }

      // Refresh activities and clear input
      await loadDealActivities(selectedDeal.id);
      setCommentText('');
      setShowMentionDropdown(false);
    } catch (err) {
      console.error('Failed to post comment:', err);
    }
  };

  const logActivity = async (actionType: string, description: string, entityType?: string, entityId?: string, entityName?: string) => {
    if (!user?.email) return;
    try {
      // Log to system activities (with tenant_id)
      await fetch(`${API_BASE_URL}/api/activities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          deal_id: selectedDeal?.id,
          user_email: user.email,
          user_name: user.name || user.email,
          action_type: actionType,
          action_description: description,
          entity_type: entityType,
          entity_id: entityId,
          entity_name: entityName,
          tenant_id: currentTenantId,
        })
      });
      // Also log to presales_activities for team dashboard tracking
      if (currentTenantId) {
        const activityTypeMap: Record<string, string> = {
          deal_created: 'proposal_writing',
          stage_changed: 'client_meeting',
          document_uploaded: 'documentation',
          deal_deleted: 'other',
        };
        await fetch('/api/presales-activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenant_id: currentTenantId,
            project_id: projectId,
            deal_id: selectedDeal?.id || entityId,
            user_email: user.email,
            user_name: user.name || user.email,
            activity_type: activityTypeMap[actionType] || 'other',
            title: description,
            description: entityName ? `${entityType}: ${entityName}` : undefined,
            hours_spent: 0,
            status: 'completed',
          })
        }).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to log activity:', err);
    }
  };

  const handleGenerateReport = async () => {
    if (!selectedDeal?.documents?.length) {
      alert('Please upload documents first');
      return;
    }
    
    setGeneratingReport(true);
    try {
      // Build document list for Diana to analyze
      const documentList = selectedDeal.documents.map(doc => 
        `- ${doc.name} (${doc.type}): ${doc.url}`
      ).join('\n');

      // Call Diana AI to generate comprehensive analysis
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `You are Diana, an AI assistant specialized in presales document analysis. 

Please analyze the following ${selectedDeal.documents.length} document(s) for the deal "${selectedDeal.projectName}" with client "${selectedDeal.clientName}":

${documentList}

Previous individual analyses:
${selectedDeal.documents.map(doc => `
### ${doc.name}
${doc.analysis || 'No analysis available'}
`).join('\n')}

Please provide a comprehensive consolidated report including:

1. **EXECUTIVE SUMMARY**: A brief overview of all documents and their purpose
2. **KEY FINDINGS**: Main insights from across all documents
3. **TECHNICAL REQUIREMENTS**: Any technical specifications, infrastructure needs, or architecture requirements
4. **BUDGET & TIMELINE**: Financial information and project timelines mentioned
5. **RISKS & CONCERNS**: Potential issues or areas needing clarification
6. **RECOMMENDATIONS**: Actionable next steps for the presales team
7. **QUESTIONS FOR CLIENT**: Important questions to ask the client

Format the response in a professional report style with clear sections.`,
          user_email: user?.email || 'anonymous',
          conversation_id: `deal-report-${selectedDeal.id}-${Date.now()}`,
        })
      });

      let aiAnalysis = '';
      if (response.ok) {
        const data = await response.json();
        aiAnalysis = data.response || '';
      }

      // Generate PDF-like HTML content
      const reportHTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Diana Analysis Report - ${selectedDeal.projectName}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 40px; color: #333; }
    .header { background: linear-gradient(135deg, #6A5ACD, #5a4abd); color: white; padding: 30px; border-radius: 10px; margin-bottom: 30px; }
    .header h1 { margin: 0 0 10px 0; font-size: 28px; }
    .header p { margin: 5px 0; opacity: 0.9; }
    .section { margin-bottom: 25px; }
    .section h2 { color: #6A5ACD; border-bottom: 2px solid #6A5ACD; padding-bottom: 10px; }
    .document-card { background: #f8f9fa; border-left: 4px solid #6A5ACD; padding: 15px; margin: 10px 0; border-radius: 0 8px 8px 0; }
    .document-card h3 { margin: 0 0 10px 0; color: #333; }
    .meta { color: #666; font-size: 12px; }
    .analysis { white-space: pre-wrap; line-height: 1.6; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd; color: #666; font-size: 12px; text-align: center; }
    @media print { body { padding: 20px; } .header { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>🤖 Diana Analysis Report</h1>
    <p><strong>Deal:</strong> ${selectedDeal.projectName}</p>
    <p><strong>Client:</strong> ${selectedDeal.clientName}</p>
    <p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>
    <p><strong>Documents Analyzed:</strong> ${selectedDeal.documents.length}</p>
  </div>

  <div class="section">
    <h2>📄 Documents Included</h2>
    ${selectedDeal.documents.map(doc => `
    <div class="document-card">
      <h3>${doc.name}</h3>
      <p class="meta">Type: ${doc.type.toUpperCase()} | Uploaded: ${new Date(doc.createdAt || '').toLocaleDateString()}</p>
    </div>
    `).join('')}
  </div>

  <div class="section">
    <h2>🔍 Consolidated Analysis</h2>
    <div class="analysis">${aiAnalysis || 'Analysis in progress...'}</div>
  </div>

  <div class="section">
    <h2>📋 Individual Document Analyses</h2>
    ${selectedDeal.documents.map(doc => `
    <div class="document-card">
      <h3>${doc.name}</h3>
      <div class="analysis">${doc.analysis || 'No analysis available'}</div>
    </div>
    `).join('')}
  </div>

  <div class="footer">
    <p>Generated by Diana AI - Cloud Solutions Platform</p>
    <p>This report is for internal use only. Please verify all information before sharing with clients.</p>
  </div>
</body>
</html>`;

      // Create and download as HTML (can be printed to PDF)
      const blob = new Blob([reportHTML], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Diana_Report_${selectedDeal.projectName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.html`;
      a.click();
      URL.revokeObjectURL(url);
      
      alert('Report generated! Open the HTML file in your browser and use Print > Save as PDF to create a PDF version.');
    } catch (err) { console.error('Failed to generate report:', err); }
    finally { setGeneratingReport(false); }
  };

  const getDealsForStage = (stageId: string) => deals.filter(d => d.stage === stageId);
  
  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);
  };
  
  const formatCurrencyFull = (value: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);
  
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-700';
      case 'medium': return 'bg-amber-100 text-amber-700';
      default: return 'bg-green-100 text-green-700';
    }
  };
  
  const getPriorityBorderColor = (priority: string, daysInStage?: number) => {
    if (daysInStage && daysInStage > 14) return '#ef4444';
    if (daysInStage && daysInStage > 7) return '#f59e0b';
    switch (priority) {
      case 'high': return '#ef4444';
      case 'medium': return '#f59e0b';
      default: return '#10b981';
    }
  };
  
  const getAgingColor = (daysInStage?: number) => {
    if (!daysInStage) return '#10b981';
    if (daysInStage > 14) return '#ef4444';
    if (daysInStage > 7) return '#f59e0b';
    return '#10b981';
  };
  
  const totalPipelineValue = deals.reduce((sum, d) => sum + d.value, 0);
  const avgDealSize = deals.length > 0 ? totalPipelineValue / deals.length : 0;
  const avgDaysInStage = deals.length > 0 
    ? Math.round(deals.reduce((sum, d) => sum + (d.daysInStage || 0), 0) / deals.length) 
    : 0;
  const winRate = deals.length > 0 
    ? Math.round((deals.filter(d => d.stage === 'renewal').length / deals.length) * 100) 
    : 0;
  
  const getStageCompletionPercent = (stageId: string) => {
    const stageDeals = getDealsForStage(stageId);
    if (stageDeals.length === 0) return 0;
    const stage = CYCLE_STAGES.find(s => s.id === stageId);
    const avgDays = stage?.avgDays || 5;
    const completed = stageDeals.filter(d => (d.daysInStage || 0) <= avgDays).length;
    return Math.round((completed / stageDeals.length) * 100);
  };

  const handleMoveToNextStage = async () => {
    if (!selectedDeal || !user?.email) return;
    
    const currentIndex = CYCLE_STAGES.findIndex(s => s.id === selectedDeal.stage);
    if (currentIndex >= CYCLE_STAGES.length - 1) {
      alert('Deal is already at the final stage');
      return;
    }
    
    const nextStage = CYCLE_STAGES[currentIndex + 1]?.id;
    if (!nextStage) return;
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals/${selectedDeal.id}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage })
      });
      
      if (res.ok) {
        // Update local state
        setDeals(deals.map(d => d.id === selectedDeal.id ? { ...d, stage: nextStage } : d));
        setSelectedDeal({ ...selectedDeal, stage: nextStage });
      }
    } catch (err) {
      console.error('Failed to move deal:', err);
    }
  };

  const handleDragStart = (e: React.DragEvent, deal: Deal) => {
    e.dataTransfer.setData('dealId', deal.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, targetStageId: string) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData('dealId');
    const deal = deals.find(d => d.id === dealId);
    
    if (!deal || deal.stage === targetStageId || !user?.email) return;
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/presales/deals/${dealId}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: targetStageId.toUpperCase() })
      });
      
      if (res.ok) {
        setDeals(deals.map(d => d.id === dealId ? { ...d, stage: targetStageId } : d));
      }
    } catch (err) {
      console.error('Failed to move deal:', err);
    }
  };

  // Transform deals for PresalesOutcomes - fetch full deal data including outcome fields
  const [fullDeals, setFullDeals] = useState<any[]>([]);
  useEffect(() => {
    if (mainTab === 'outcomes' && projectId && user?.email) {
      fetch(`${API_BASE_URL}/api/presales/deals?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}`)
        .then(res => res.ok ? res.json() : [])
        .then(data => setFullDeals(data))
        .catch(() => setFullDeals([]));
    }
  }, [mainTab, projectId, user?.email]);

  const MAIN_TABS = [
    { id: 'pipeline' as const, label: 'Pipeline', icon: LayoutGrid, desc: 'Deal tracking & stages' },
    { id: 'outcomes' as const, label: 'Outcomes', icon: Trophy, desc: 'Structured presales records' },
    { id: 'references' as const, label: 'Reference Library', icon: BookOpen, desc: 'Reusable proposal templates' },
    { id: 'analytics' as const, label: 'Win/Loss Analytics', icon: BarChart3, desc: 'Intelligence dashboard' },
  ];

  return (
    <div className="space-y-6" style={CSS_VARS}>
      {/* Main Tab Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-1.5">
        <div className="flex items-center gap-1">
          {MAIN_TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setMainTab(tab.id)}
              className={`flex items-center gap-2.5 px-5 py-3 rounded-xl text-sm font-medium transition-all flex-1 justify-center ${
                mainTab === tab.id
                  ? 'bg-gradient-to-r from-slate-800 to-slate-900 text-white shadow-md'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pipeline Tab */}
      {mainTab === 'pipeline' && (<>
      {/* Floating Action Toolbar */}
      <div className="sticky top-4 z-40 bg-white/90 backdrop-blur-xl rounded-2xl shadow-lg border border-slate-200/50 px-6 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowFilterSidebar(!showFilterSidebar)}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Filter className="w-4 h-4" />
              Filters
              {(filters.clients.length > 0 || filters.priorities.length > 0) && (
                <span className="w-5 h-5 bg-blue-500 text-white text-xs rounded-full flex items-center justify-center">
                  {filters.clients.length + filters.priorities.length}
                </span>
              )}
            </button>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search deals... (Ctrl+F)"
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="pl-9 pr-4 py-2 w-64 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex bg-slate-100 rounded-xl p-1">
              <button 
                onClick={() => setViewMode('pipeline')} 
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${viewMode === 'pipeline' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
              >
                <LayoutGrid className="w-4 h-4" />Pipeline
              </button>
              <button 
                onClick={() => setViewMode('list')} 
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${viewMode === 'list' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}
              >
                <List className="w-4 h-4" />List
              </button>
            </div>
            <button 
              onClick={handleExportData}
              className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
              title="Export Data"
            >
              <Download className="w-5 h-5" />
            </button>
            <button 
              onClick={() => setShowNewDealModal(true)} 
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all shadow-sm hover:shadow-md font-medium"
            >
              <Plus className="w-4 h-4" />New Deal
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Metrics */}
      <div className="bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-slate-200 p-6 mb-6">
        {/* 4-Metric Grid */}
        <div className="grid grid-cols-4 gap-4">
          <MetricCard 
            label="Total Pipeline" 
            value={formatCurrency(totalPipelineValue)} 
            trend={{ value: 12, isPositive: true }}
            icon={DollarSign}
            color="#1e293b"
          />
          <MetricCard 
            label="Average Deal Size" 
            value={formatCurrency(avgDealSize)} 
            trend={{ value: 5, isPositive: true }}
            icon={Target}
            color="#334155"
          />
          <MetricCard 
            label="Win Rate" 
            value={`${winRate}%`} 
            trend={{ value: 3, isPositive: winRate > 0 }}
            icon={BarChart3}
            color="#10b981"
          />
          <MetricCard 
            label="Avg. Days in Stage" 
            value={`${avgDaysInStage} days`} 
            trend={{ value: 2, isPositive: false }}
            icon={Clock}
            color="#f97316"
          />
        </div>
      </div>

      {/* Pipeline View */}
      {viewMode === 'pipeline' && (
        <div className="grid grid-cols-6 gap-4">
          {CYCLE_STAGES.map((stage, index) => {
            const stageDeals = getDealsForStage(stage.id);
            const stageValue = stageDeals.reduce((sum, d) => sum + d.value, 0);
            const completionPercent = getStageCompletionPercent(stage.id);
            
            return (
              <div key={stage.id} className="relative">
                <motion.div 
                  className={`rounded-xl border overflow-hidden transition-all duration-300 ${
                    dragOverStage === stage.id 
                      ? 'border-blue-400 shadow-lg scale-[1.02]' 
                      : 'border-slate-200/80 shadow-sm'
                  }`}
                  onDragOver={(e) => {
                    handleDragOver(e);
                    setDragOverStage(stage.id);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={(e) => {
                    handleDrop(e, stage.id);
                    setDragOverStage(null);
                  }}
                  style={{ 
                    background: dragOverStage === stage.id 
                      ? '#eff6ff' 
                      : '#ffffff'
                  }}
                >
                  {/* Enhanced Stage Header */}
                  <div 
                    className="px-4 py-3 relative overflow-hidden"
                    style={{ background: stage.gradient }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <stage.icon className="w-4 h-4 text-white" />
                        <span className="text-sm font-semibold text-white">{stage.name}</span>
                      </div>
                      <div className="relative">
                        <ProgressRing progress={completionPercent} color="rgba(255,255,255,0.9)" size={32} />
                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white">
                          {completionPercent}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-xs text-white/80">{stageDeals.length} deals</span>
                      <span className="text-xs text-white/80">{formatCurrency(stageValue)}</span>
                    </div>
                    <div className="text-[10px] text-white/60 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />Avg: {stage.avgDays} days
                    </div>
                  </div>
                  
                  {/* Drop Zone Indicator */}
                  {dragOverStage === stage.id && (
                    <div className="absolute inset-0 border-2 border-dashed border-blue-400 rounded-xl pointer-events-none z-10 flex items-center justify-center">
                      <div className="bg-blue-500 text-white px-3 py-1 rounded-full text-xs font-medium shadow-lg">
                        Drop here
                      </div>
                    </div>
                  )}
                  
                  {/* Deal Cards */}
                  <div 
                    className="p-3 space-y-3 min-h-[200px] max-h-[400px] overflow-y-auto"
                    style={{ backgroundColor: '#fafafa' }}
                  >
                    <AnimatePresence>
                      {stageDeals.map(deal => {
                        const borderColor = getPriorityBorderColor(deal.priority, deal.daysInStage);
                        const agingColor = getAgingColor(deal.daysInStage);
                        const totalCycle = deal.totalCycleDays || 30;
                        const progressPercent = Math.min(100, ((deal.daysInStage || 0) / totalCycle) * 100);
                        
                        return (
                          <motion.div 
                            key={deal.id} 
                            layout 
                            initial={{ opacity: 0, y: 10 }} 
                            animate={{ opacity: 1, y: 0 }} 
                            exit={{ opacity: 0, scale: 0.9 }}
                            whileHover={{ scale: 1.02, y: -2 }}
                            draggable
                            onDragStart={(e) => {
                              handleDragStart(e as unknown as React.DragEvent, deal);
                              setDraggingDeal(deal.id);
                            }}
                            onDragEnd={() => setDraggingDeal(null)}
                            onClick={() => handleSelectDeal(deal)} 
                            className={`rounded-xl p-3 cursor-grab transition-all duration-200 border ${
                              draggingDeal === deal.id ? 'opacity-50 scale-95' : 'opacity-100'
                            }`}
                            style={{ 
                              borderLeft: `4px solid ${borderColor}`,
                              background: 'linear-gradient(145deg, #ffffff 0%, #f8f9fa 100%)',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
                            }}
                          >
                            {/* Deal Header with Avatar */}
                            <div className="flex items-start gap-2 mb-2">
                              <ClientAvatar name={deal.clientName} size={28} />
                              <div className="flex-1 min-w-0">
                                <h4 className="font-semibold text-slate-900 text-sm truncate leading-tight">{deal.projectName}</h4>
                                <p className="text-xs text-slate-500 truncate">{deal.clientName}</p>
                              </div>
                            </div>
                            
                            {/* Value */}
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-lg font-bold" style={{ color: '#1e293b' }}>
                                {formatCurrency(deal.value)}
                              </span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${getPriorityColor(deal.priority)}`}>
                                {deal.priority}
                              </span>
                            </div>
                            
                            {/* Progress Bar */}
                            <div className="mb-2">
                              <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                                <span>{deal.daysInStage || 0} days in stage</span>
                                <span style={{ color: agingColor }}>
                                  {(deal.daysInStage || 0) > 14 ? 'Overdue' : (deal.daysInStage || 0) > 7 ? 'Due soon' : 'On track'}
                                </span>
                              </div>
                              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <motion.div 
                                  className="h-full rounded-full"
                                  style={{ backgroundColor: agingColor }}
                                  initial={{ width: 0 }}
                                  animate={{ width: `${progressPercent}%` }}
                                  transition={{ duration: 0.5 }}
                                />
                              </div>
                            </div>
                            
                            {/* Footer */}
                            <div className="flex items-center justify-between text-xs text-slate-400">
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {new Date(deal.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                              </span>
                              <span className="flex items-center gap-1">
                                <User className="w-3 h-3" />
                                {deal.assignee?.split(' ')[0] || 'Unassigned'}
                              </span>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                    
                    {/* Add Deal Button */}
                    <motion.button 
                      whileHover={{ scale: 1.02 }}
                      onClick={() => setShowNewDealModal(true)} 
                      className="w-full py-3 border-2 border-dashed border-slate-300 rounded-xl text-slate-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50/50 transition-all flex items-center justify-center gap-1 text-sm font-medium"
                    >
                      <Plus className="w-4 h-4" />Add Deal
                    </motion.button>
                  </div>
                </motion.div>
                
                {/* Flow Arrow */}
                {index < CYCLE_STAGES.length - 1 && (
                  <div className="hidden xl:flex absolute right-0 top-1/2 transform translate-x-1/2 -translate-y-1/2 z-10">
                    <div className="w-8 h-8 rounded-full bg-white shadow-md flex items-center justify-center border border-slate-200">
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Project</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Client</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Stage</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Value</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Due Date</th>
                <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Priority</th>
              </tr>
            </thead>
            <tbody>
              {deals.map(deal => {
                const stage = CYCLE_STAGES.find(s => s.id === deal.stage);
                return (
                  <tr key={deal.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => handleSelectDeal(deal)}>
                    <td className="px-4 py-3"><p className="font-medium text-slate-900">{deal.projectName}</p></td>
                    <td className="px-4 py-3"><p className="text-slate-600">{deal.clientName}</p></td>
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: stage?.lightBg, color: stage?.color }}>{stage && <stage.icon className="w-3 h-3" />}{stage?.name}</span></td>
                    <td className="px-4 py-3"><p className="font-semibold text-slate-900">{formatCurrency(deal.value)}</p></td>
                    <td className="px-4 py-3"><p className="text-slate-600">{new Date(deal.dueDate).toLocaleDateString()}</p></td>
                    <td className="px-4 py-3"><span className={`px-2 py-1 rounded text-xs font-medium ${getPriorityColor(deal.priority)}`}>{deal.priority}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      </>)}

      {/* Outcomes Tab */}
      {mainTab === 'outcomes' && projectId && user?.email && (
        <PresalesOutcomes
          userEmail={user.email}
          projectId={projectId}
          deals={fullDeals.map((d: any) => ({
            id: d.id?.toString(),
            name: d.name,
            client_name: d.client_name || '',
            value: Number.parseFloat(d.value) || 0,
            stage: d.stage,
            outcome: d.outcome || undefined,
            industry: d.industry || undefined,
            customer_size: d.customer_size || undefined,
            cloud_services: d.cloud_services || undefined,
            estimated_monthly_cost: d.estimated_monthly_cost ? Number.parseFloat(d.estimated_monthly_cost) : 0,
            lessons_learned: d.lessons_learned || undefined,
            technical_requirements: d.technical_requirements || undefined,
            business_problem: d.business_problem || undefined,
            risks_constraints: d.risks_constraints || undefined,
            proposed_architecture: d.proposed_architecture || undefined,
            competitors: d.competitors || undefined,
            win_reasons: d.win_reasons || undefined,
            loss_reasons: d.loss_reasons || undefined,
            tags: d.tags || undefined,
            closed_at: d.closed_at || undefined,
            created_at: d.created_at || undefined,
          }))}
          onRefresh={() => {
            fetchDeals();
            // Re-fetch full deals for outcomes tab
            if (user?.email) {
              fetch(`${API_BASE_URL}/api/presales/deals?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}`)
                .then(res => res.ok ? res.json() : [])
                .then(data => setFullDeals(data))
                .catch(() => {});
            }
          }}
        />
      )}

      {/* References Tab */}
      {mainTab === 'references' && projectId && user?.email && (
        <PresalesReferences userEmail={user.email} projectId={projectId} />
      )}

      {/* Analytics Tab */}
      {mainTab === 'analytics' && projectId && user?.email && (
        <PresalesAnalytics userEmail={user.email} projectId={projectId} />
      )}

      {/* Deal Detail Modal - Slide-in from right */}
      <AnimatePresence>
        {selectedDeal && (
          <motion.div 
            className="fixed inset-0 z-50 flex justify-end" 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
          >
            {/* Backdrop */}
            <motion.div 
              className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
              onClick={() => setSelectedDeal(null)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            
            {/* Modal Panel */}
            <motion.div 
              className="relative bg-white shadow-2xl w-[560px] h-full flex flex-col"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
            >
              {/* Header with Status Dot */}
              <div className="px-6 py-5 border-b border-slate-200 bg-white">
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div 
                      className="w-3 h-3 rounded-full mt-1.5 flex-shrink-0"
                      style={{ backgroundColor: CYCLE_STAGES.find(s => s.id === selectedDeal.stage)?.color }}
                    />
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">{selectedDeal.projectName}</h2>
                      <p className="text-sm text-slate-500">{selectedDeal.clientName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={handleEditDeal} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors" title="Edit Deal"><Edit className="w-4 h-4" /></button>
                    <button onClick={handleDeleteDeal} className="p-2 hover:bg-red-50 rounded-lg text-slate-500 hover:text-red-500 transition-colors" title="Delete Deal"><Trash2 className="w-4 h-4" /></button>
                    <button onClick={() => setSelectedDeal(null)} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 transition-colors" title="Close"><X className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>

              {/* Sidebar Tabs */}
              <div className="flex flex-1 overflow-hidden">
                <div className="w-14 bg-slate-50 border-r border-slate-200 py-4 flex flex-col gap-1">
                  {[
                    { id: 'details', icon: Eye, label: 'Details' },
                    { id: 'documents', icon: FileText, label: 'Docs' },
                    { id: 'activity', icon: MessageSquare, label: 'Activity' }
                  ].map(tab => (
                    <button 
                      key={tab.id} 
                      onClick={() => setActiveTab(tab.id as typeof activeTab)} 
                      className={`flex flex-col items-center justify-center py-3 mx-2 rounded-lg text-[10px] font-medium transition-all ${
                        activeTab === tab.id 
                          ? 'bg-white shadow-sm text-blue-600 border border-slate-200' 
                          : 'text-slate-500 hover:bg-white/50 hover:text-slate-700'
                      }`}
                      title={tab.label}
                    >
                      <tab.icon className="w-5 h-5 mb-1" />
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto p-6 bg-white">
                  {activeTab === 'details' && (
                    <div className="space-y-6">
                      {/* Stage Progress */}
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700 mb-3">Stage Progress</h3>
                        <div className="flex items-center gap-1">
                          {CYCLE_STAGES.map((stage, index) => {
                            const isActive = stage.id === selectedDeal.stage;
                            const isPast = CYCLE_STAGES.findIndex(s => s.id === selectedDeal.stage) > index;
                            return (
                              <React.Fragment key={stage.id}>
                                <motion.div 
                                  className="flex-1 h-2.5 rounded-full transition-colors"
                                  style={{ backgroundColor: isActive ? stage.color : isPast ? '#10b981' : '#e2e8f0' }}
                                  whileHover={{ scale: 1.1 }}
                                  title={stage.name}
                                />
                                {index < CYCLE_STAGES.length - 1 && <ChevronRight className="w-3 h-3 text-slate-300 flex-shrink-0" />}
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <p className="text-xs text-slate-500 mt-2">
                          Current: <span className="font-medium" style={{ color: CYCLE_STAGES.find(s => s.id === selectedDeal.stage)?.color }}>
                            {CYCLE_STAGES.find(s => s.id === selectedDeal.stage)?.name}
                          </span>
                        </p>
                      </div>
                      
                      {/* Key Metrics */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-4 bg-gradient-to-br from-blue-50 to-white rounded-xl border border-blue-100">
                          <p className="text-xs text-blue-600 font-medium mb-1">Deal Value</p>
                          <p className="text-2xl font-bold text-slate-900">{formatCurrencyFull(selectedDeal.value)}</p>
                        </div>
                        <div className="p-4 bg-gradient-to-br from-purple-50 to-white rounded-xl border border-purple-100">
                          <p className="text-xs text-purple-600 font-medium mb-1">Due Date</p>
                          <p className="text-xl font-bold text-slate-900">{new Date(selectedDeal.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                        </div>
                        <div className="p-4 bg-gradient-to-br from-emerald-50 to-white rounded-xl border border-emerald-100">
                          <p className="text-xs text-emerald-600 font-medium mb-1">Assignee</p>
                          <div className="flex items-center gap-2">
                            <ClientAvatar name={selectedDeal.assignee} size={24} />
                            <p className="text-base font-semibold text-slate-900">{selectedDeal.assignee}</p>
                          </div>
                        </div>
                        <div className="p-4 bg-gradient-to-br from-orange-50 to-white rounded-xl border border-orange-100">
                          <p className="text-xs text-orange-600 font-medium mb-1">Days in Stage</p>
                          <p className="text-xl font-bold text-slate-900">
                            {selectedDeal.daysInStage || 0} <span className="text-sm font-normal text-slate-500">days</span>
                          </p>
                        </div>
                      </div>
                      
                      {/* Priority Badge */}
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700 mb-2">Priority</h3>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${getPriorityColor(selectedDeal.priority)}`}>
                          <AlertCircle className="w-4 h-4" />
                          {selectedDeal.priority.charAt(0).toUpperCase() + selectedDeal.priority.slice(1)} Priority
                        </span>
                      </div>
                    </div>
                  )}

                {activeTab === 'documents' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-700">Documents</h3>
                      <div className="flex gap-2">
                        <button onClick={handleGenerateReport} disabled={generatingReport || !selectedDeal.documents?.length}
                          className="flex items-center gap-1 px-3 py-1.5 text-sm bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 disabled:opacity-50 disabled:cursor-not-allowed">
                          {generatingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
                          {generatingReport ? 'Generating...' : 'Generate with Diana'}
                        </button>
                        <label className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 cursor-pointer">
                          {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                          {uploadingDoc ? 'Uploading...' : 'Upload'}
                          <input ref={fileInputRef} type="file" className="hidden" onChange={handleDocumentUpload} disabled={uploadingDoc} />
                        </label>
                      </div>
                    </div>
                    {selectedDeal.documents && selectedDeal.documents.length > 0 ? (
                      <div className="space-y-2">
                        {selectedDeal.documents.map(doc => (
                          <div key={doc.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                            <div className="flex items-center gap-3">
                              <FileText className="w-5 h-5 text-slate-500" />
                              <div>
                                <p className="text-sm font-medium text-slate-900">{doc.name}</p>
                                <p className="text-xs text-slate-500">{doc.type} • {new Date(doc.createdAt).toLocaleDateString()}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              {doc.analyzing ? (
                                <span className="flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs">
                                  <Loader2 className="w-3 h-3 animate-spin" />Analyzing...
                                </span>
                              ) : doc.analysis ? (
                                <button onClick={() => setShowAnalysisModal(doc)} className="flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs hover:bg-purple-200">
                                  <Sparkles className="w-3 h-3" />View Analysis
                                </button>
                              ) : null}
                              <button className="p-1 hover:bg-slate-200 rounded"><Download className="w-4 h-4 text-slate-500" /></button>
                              <button onClick={() => handleDeleteDocument(doc.id)} className="p-1 hover:bg-red-100 rounded"><Trash2 className="w-4 h-4 text-red-500" /></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-slate-500"><FileText className="w-8 h-8 mx-auto mb-2 text-slate-300" /><p className="text-sm">No documents yet</p></div>
                    )}
                  </div>
                )}

                {activeTab === 'activity' && (
                  <div className="space-y-4">
                    <div className="relative">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 relative">
                          <input 
                            type="text" 
                            placeholder="Add a comment... Use @ to mention architects" 
                            value={commentText}
                            onChange={(e) => {
                              setCommentText(e.target.value);
                              if (e.target.value.includes('@') && !showMentionDropdown) {
                                setShowMentionDropdown(true);
                              }
                            }}
                            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50" 
                          />
                          {showMentionDropdown && architects.length > 0 && (
                            <div className="absolute top-full left-0 w-full bg-white border border-slate-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto z-20">
                              <p className="px-3 py-1 text-xs text-slate-500 border-b">Mention an architect</p>
                              {architects.map((arch, idx) => (
                                <button
                                  key={idx}
                                  onClick={() => {
                                    const atIndex = commentText.lastIndexOf('@');
                                    const newText = commentText.substring(0, atIndex) + `@${arch.name || arch.email} `;
                                    setCommentText(newText);
                                    setShowMentionDropdown(false);
                                  }}
                                  className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 flex items-center gap-2"
                                >
                                  <div className="w-6 h-6 rounded-full bg-[#6A5ACD] text-white flex items-center justify-center text-xs">
                                    {(arch.name || arch.email).charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className="font-medium text-slate-900">{arch.name || 'Unknown'}</p>
                                    <p className="text-xs text-slate-500">{arch.email}</p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button 
                          onClick={handlePostComment}
                          disabled={!commentText.trim()}
                          className="px-3 py-2 bg-[#6A5ACD] text-white rounded-lg hover:bg-[#5a4abd] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Send className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {dealActivities.length > 0 ? (
                      <div className="space-y-3 max-h-60 overflow-y-auto">
                        {dealActivities.map((activity, idx) => (
                          <div key={idx} className="flex gap-3 p-3 bg-slate-50 rounded-lg">
                            <div className="w-8 h-8 rounded-full bg-[#6A5ACD] text-white flex items-center justify-center text-xs flex-shrink-0">
                              {(activity.user_name || activity.user_email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-900 text-sm">{activity.user_name || activity.user_email}</span>
                                <span className="text-xs text-slate-400">{new Date(activity.created_at).toLocaleString()}</span>
                              </div>
                              <p className="text-sm text-slate-600 mt-1">{activity.action_description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-slate-500"><History className="w-8 h-8 mx-auto mb-2 text-slate-300" /><p className="text-sm">No activity yet</p></div>
                    )}
                  </div>
                )}
                </div>
              </div>

              {/* Submit Action */}
              <div className="px-6 py-4 border-t border-slate-200 bg-white">
                <button 
                  onClick={handleSubmitDeal}
                  disabled={CYCLE_STAGES.findIndex(s => s.id === selectedDeal.stage) >= CYCLE_STAGES.length - 1}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all font-medium shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  Submit
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Analysis Modal */}
      <AnimatePresence>
        {showAnalysisModal && (
          <motion.div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAnalysisModal(null)}>
            <motion.div className="bg-white rounded-2xl shadow-2xl w-[500px] max-h-[70vh] overflow-hidden" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onClick={e => e.stopPropagation()}>
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-purple-50">
                <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-600" /><h3 className="font-semibold text-slate-900">Diana Analysis</h3></div>
                <button onClick={() => setShowAnalysisModal(null)} className="p-1 hover:bg-purple-100 rounded"><X className="w-5 h-5 text-slate-500" /></button>
              </div>
              <div className="p-6 max-h-[50vh] overflow-y-auto bg-white">
                <p className="text-sm text-slate-600 mb-4">Analysis for: <span className="font-medium">{showAnalysisModal.name}</span></p>
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  {showAnalysisModal.analysis ? (
                    <div 
                      className="text-sm text-slate-700 leading-relaxed prose prose-sm prose-slate max-w-none"
                      dangerouslySetInnerHTML={{ 
                        __html: showAnalysisModal.analysis
                          .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>')
                          .replace(/\n/g, '<br/>')
                          .replace(/^- /gm, '• ')
                      }} 
                    />
                  ) : (
                    <p className="text-slate-500 italic">No analysis available yet. The document is being processed.</p>
                  )}
                </div>
              </div>
              <div className="px-6 py-4 border-t border-slate-200 flex justify-end"><button onClick={() => setShowAnalysisModal(null)} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">Close</button></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Deal Modal - Enhanced */}
      <AnimatePresence>
        {showNewDealModal && (
          <motion.div 
            className="fixed inset-0 z-50 flex items-center justify-center" 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
          >
            <motion.div 
              className="absolute inset-0 bg-black/40 backdrop-blur-[4px]"
              onClick={() => setShowNewDealModal(false)}
            />
            <motion.div 
              className="relative bg-white rounded-2xl shadow-2xl w-[520px] overflow-hidden"
              initial={{ scale: 0.9, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-200 bg-gradient-to-r from-slate-800 to-slate-700">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                      <Plus className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-white">Create New Deal</h2>
                      <p className="text-sm text-white/70">Add a new opportunity to your pipeline</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => setShowNewDealModal(false)}
                    className="p-2 hover:bg-white/10 rounded-lg text-white/80 hover:text-white transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              {/* Form */}
              <div className="p-6 space-y-5">
                {/* Deal Name - Floating label style */}
                <div className="relative">
                  <input 
                    type="text" 
                    id="dealName"
                    value={newDealForm.name} 
                    onChange={(e) => setNewDealForm({...newDealForm, name: e.target.value})} 
                    className="peer w-full h-12 px-4 pt-4 pb-1 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-900 placeholder-transparent"
                    placeholder="Deal Name"
                  />
                  <label 
                    htmlFor="dealName"
                    className="absolute left-4 top-1 text-[10px] font-medium text-slate-500 transition-all peer-placeholder-shown:top-3.5 peer-placeholder-shown:text-sm peer-focus:top-1 peer-focus:text-[10px] peer-focus:text-blue-600"
                  >
                    Deal Name *
                  </label>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  {/* Deal Value */}
                  <div className="relative">
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-medium">$</div>
                    <input 
                      type="number" 
                      id="dealValue"
                      value={newDealForm.value} 
                      onChange={(e) => setNewDealForm({...newDealForm, value: e.target.value})} 
                      className="w-full h-12 pl-8 pr-4 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-900"
                      placeholder="0"
                    />
                    <label className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-medium text-slate-500">
                      Deal Value *
                    </label>
                  </div>
                  
                  {/* Due Date */}
                  <div className="relative">
                    <input 
                      type="date" 
                      id="dueDate"
                      value={newDealForm.due_date} 
                      onChange={(e) => setNewDealForm({...newDealForm, due_date: e.target.value})} 
                      className="w-full h-12 px-4 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-900"
                    />
                    <label className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-medium text-slate-500">
                      Due Date
                    </label>
                  </div>
                </div>
                
                {/* Initial Stage - Custom select */}
                <div className="relative">
                  <select 
                    value={newDealForm.stage} 
                    onChange={(e) => setNewDealForm({...newDealForm, stage: e.target.value})} 
                    className="w-full h-12 px-4 border-2 border-slate-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-slate-900 appearance-none bg-white cursor-pointer"
                  >
                    {CYCLE_STAGES.map(stage => (
                      <option key={stage.id} value={stage.id}>{stage.name}</option>
                    ))}
                  </select>
                  <label className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-medium text-slate-500">
                    Initial Stage
                  </label>
                  <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 rotate-90 pointer-events-none" />
                </div>
                
                {/* Stage Preview */}
                <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl">
                  {(() => {
                    const selectedStage = CYCLE_STAGES.find(s => s.id === newDealForm.stage);
                    if (!selectedStage) return null;
                    return (
                      <>
                        <div 
                          className="w-8 h-8 rounded-lg flex items-center justify-center"
                          style={{ background: selectedStage.gradient }}
                        >
                          <selectedStage.icon className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-slate-900">{selectedStage.name}</p>
                          <p className="text-xs text-slate-500">Average time: {selectedStage.avgDays} days</p>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
              
              {/* Actions */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
                <button 
                  onClick={() => setShowNewDealModal(false)} 
                  className="px-5 py-2.5 text-slate-600 hover:bg-slate-200 rounded-xl transition-colors font-medium"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleCreateDeal} 
                  className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all font-medium shadow-sm hover:shadow-md flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Create Deal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
