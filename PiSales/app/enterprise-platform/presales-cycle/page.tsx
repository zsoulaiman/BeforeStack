"use client";

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from "@/app/context/AuthContext";
import {
  Users, ClipboardList, FileText, Send, RefreshCw, CheckCircle, Plus, ChevronRight,
  Calendar, DollarSign, ArrowRight, Edit, Trash2, Eye, MessageSquare, Download, Bot,
  History, X, Upload, Sparkles, Loader2
} from 'lucide-react';

const API_BASE_URL = '';

const CYCLE_STAGES = [
  { id: 'sales', name: 'Sales', icon: Users, color: 'bg-slate-900', lightColor: 'bg-slate-50', textColor: 'text-slate-700' },
  { id: 'requirements', name: 'Requirement Gathering', icon: ClipboardList, color: 'bg-slate-800', lightColor: 'bg-slate-50', textColor: 'text-slate-700' },
  { id: 'proposal', name: 'Preparing Proposal', icon: FileText, color: 'bg-slate-700', lightColor: 'bg-slate-50', textColor: 'text-slate-700' },
  { id: 'submission', name: 'Submission', icon: Send, color: 'bg-slate-600', lightColor: 'bg-slate-50', textColor: 'text-slate-700' },
  { id: 'update', name: 'Updated Proposal', icon: RefreshCw, color: 'bg-slate-500', lightColor: 'bg-slate-50', textColor: 'text-slate-600' },
  { id: 'renewal', name: 'Renewal', icon: CheckCircle, color: 'bg-slate-400', lightColor: 'bg-slate-50', textColor: 'text-slate-600' },
];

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
  daysInStage?: number;
  documents?: Document[];
  activities?: any[];
}

export default function PresalesCyclePage() {
  const { user } = useAuth();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [viewMode, setViewMode] = useState<'pipeline' | 'list'>('pipeline');
  const [selectedDeal, setSelectedDeal] = useState<Deal | null>(null);
  const [showNewDealModal, setShowNewDealModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'documents' | 'activity'>('details');
  const [loading, setLoading] = useState(true);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [showAnalysisModal, setShowAnalysisModal] = useState<Document | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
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

  const fetchProjectInfo = async () => {
    if (!projectId || !user?.email) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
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
      const res = await fetch(`${API_BASE_URL}/api/presales/deals?project_id=${projectId}&user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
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
            stage: deal.stage,
            dueDate,
            assignee: deal.assigned_to || user?.name || 'Unassigned',
            priority: deal.priority || 'medium',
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
    if (!projectId || !user?.email || !newDealForm.name || !newDealForm.value) {
      alert('Please fill in Deal Name and Deal Value');
      return;
    }
    try {
      const params = new URLSearchParams({
        project_id: projectId.toString(), user_email: user.email, name: newDealForm.name,
        client_name: newDealForm.client_name, value: newDealForm.value, stage: newDealForm.stage, description: newDealForm.description || ''
      });
      if (newDealForm.due_date) params.append('due_date', newDealForm.due_date);
      params.append('platform', 'enterprise_platform');
      const res = await fetch(`${API_BASE_URL}/api/presales/deals?${params.toString()}`, { method: 'POST' });
      if (res.ok) {
        await fetchDeals();
        setShowNewDealModal(false);
        setNewDealForm({ name: '', client_name: projectInfo?.client_name || '', value: '', due_date: '', stage: 'sales', description: '' });
      }
    } catch (err) { console.error('Failed to create deal:', err); }
  };

  const analyzeDocument = async (doc: Document): Promise<string> => {
    // Simulate Diana AI analysis
    await new Promise(resolve => setTimeout(resolve, 2000));
    const analyses = [
      `**Document Analysis: ${doc.name}**\n\n**Summary:** This document contains technical specifications and requirements.\n\n**Key Points:**\n- Infrastructure requirements identified\n- Security considerations noted\n- Estimated timeline: 3-6 months\n\n**Recommendations:**\n- Review section 3.2 for compliance requirements\n- Consider scalability options in section 4`,
      `**Document Analysis: ${doc.name}**\n\n**Summary:** Client proposal document with budget details.\n\n**Key Points:**\n- Budget range: $50K-$100K\n- Priority: High availability\n- Integration requirements with existing systems\n\n**Recommendations:**\n- Clarify SLA requirements\n- Request additional technical documentation`,
      `**Document Analysis: ${doc.name}**\n\n**Summary:** Technical architecture document.\n\n**Key Points:**\n- Cloud-native architecture proposed\n- Microservices approach\n- CI/CD pipeline requirements\n\n**Recommendations:**\n- Validate security requirements\n- Review disaster recovery plan`,
    ];
    const idx = Math.floor(Math.random() * analyses.length);
    const fallback = analyses[0] ?? '';
    return analyses[idx] ?? fallback;
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedDeal) return;
    
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE_URL}/api/upload/document?deal_id=${selectedDeal.id}`, { method: 'POST', body: formData });
      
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
        
        setSelectedDeal({ ...updatedDeal, documents: updatedDeal.documents?.map(d => d.id === newDoc.id ? newDoc : d) });
      }
    } catch (err) { console.error('Failed to upload document:', err); }
    finally {
      setUploadingDoc(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDocument = (docId: string) => {
    if (!selectedDeal) return;
    setSelectedDeal({ ...selectedDeal, documents: selectedDeal.documents?.filter(d => d.id !== docId) ?? [] });
  };

  const handleGenerateReport = async () => {
    if (!selectedDeal?.documents?.length) {
      alert('Please upload documents first');
      return;
    }
    
    setGeneratingReport(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Generate PDF report content
      const reportContent = `
DIANA ANALYSIS REPORT
=====================
Deal: ${selectedDeal.projectName}
Client: ${selectedDeal.clientName}
Generated: ${new Date().toLocaleString()}

EXECUTIVE SUMMARY
-----------------
This report consolidates the analysis of ${selectedDeal.documents.length} document(s) uploaded for this deal.

DOCUMENT ANALYSES
-----------------
${selectedDeal.documents.map(doc => `
${doc.name}
${'-'.repeat(doc.name.length)}
${doc.analysis || 'Analysis pending...'}
`).join('\n')}

RECOMMENDATIONS
---------------
1. Review all highlighted sections in the documents
2. Schedule follow-up meeting with client
3. Prepare technical response document

---
Generated by Diana AI
      `;
      
      // Create and download PDF (as text for now)
      const blob = new Blob([reportContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Diana_Report_${selectedDeal.projectName.replace(/\s+/g, '_')}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) { console.error('Failed to generate report:', err); }
    finally { setGeneratingReport(false); }
  };

  const getDealsForStage = (stageId: string) => deals.filter(d => d.stage === stageId);
  const formatCurrency = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-red-100 text-red-700';
      case 'medium': return 'bg-amber-100 text-amber-700';
      default: return 'bg-green-100 text-green-700';
    }
  };

  const totalPipelineValue = deals.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Presales Cycle</h1>
          <p className="text-slate-500">Track and manage your deals through the sales pipeline</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-100 rounded-lg p-1">
            <button onClick={() => setViewMode('pipeline')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'pipeline' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}>Pipeline</button>
            <button onClick={() => setViewMode('list')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'list' ? 'bg-white shadow text-slate-900' : 'text-slate-600'}`}>List</button>
          </div>
          <button onClick={() => setShowNewDealModal(true)} className="flex items-center gap-2 px-4 py-2 bg-[#6A5ACD] text-white rounded-lg hover:bg-[#5a4abd] transition-colors">
            <Plus className="w-4 h-4" />New Deal
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200"><p className="text-sm text-slate-500">Total Pipeline</p><p className="text-2xl font-bold text-slate-900">{formatCurrency(totalPipelineValue)}</p></div>
        <div className="bg-white rounded-xl p-4 border border-slate-200"><p className="text-sm text-slate-500">Active Deals</p><p className="text-2xl font-bold text-slate-900">{deals.length}</p></div>
        <div className="bg-white rounded-xl p-4 border border-slate-200"><p className="text-sm text-slate-500">In Proposal</p><p className="text-2xl font-bold text-slate-900">{deals.filter(d => d.stage === 'proposal').length}</p></div>
        <div className="bg-white rounded-xl p-4 border border-slate-200"><p className="text-sm text-slate-500">Submitted</p><p className="text-2xl font-bold text-slate-900">{deals.filter(d => d.stage === 'submission').length}</p></div>
      </div>

      {/* Pipeline View */}
      {viewMode === 'pipeline' && (
        <div className="grid grid-cols-6 gap-4">
          {CYCLE_STAGES.map((stage, index) => (
            <div key={stage.id} className="relative">
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className={`${stage.color} px-4 py-3`}>
                  <div className="flex items-center gap-2"><stage.icon className="w-4 h-4 text-white" /><span className="text-sm font-medium text-white">{stage.name}</span></div>
                  <p className="text-xs text-white/70 mt-1">{getDealsForStage(stage.id).length} deals</p>
                </div>
                <div className="p-3 space-y-2 min-h-[200px] max-h-[400px] overflow-y-auto">
                  <AnimatePresence>
                    {getDealsForStage(stage.id).map(deal => (
                      <motion.div key={deal.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }}
                        onClick={() => setSelectedDeal(deal)} className="bg-slate-50 rounded-lg p-3 cursor-pointer hover:bg-slate-100 transition-colors border border-slate-200">
                        <h4 className="font-medium text-slate-900 text-sm truncate">{deal.projectName}</h4>
                        <p className="text-xs text-slate-500 truncate">{deal.clientName}</p>
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-sm font-semibold text-slate-900">{formatCurrency(deal.value)}</span>
                          <span className="text-xs text-slate-400 flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(deal.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  <button onClick={() => setShowNewDealModal(true)} className="w-full py-2 border-2 border-dashed border-slate-300 rounded-lg text-slate-400 hover:border-slate-400 hover:text-slate-500 transition-colors flex items-center justify-center gap-1 text-sm">
                    <Plus className="w-4 h-4" />Add Deal
                  </button>
                </div>
              </div>
              {index < CYCLE_STAGES.length - 1 && <div className="hidden xl:flex absolute right-0 top-1/2 transform translate-x-1/2 -translate-y-1/2"><ArrowRight className="w-6 h-6 text-slate-300" /></div>}
            </div>
          ))}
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
                  <tr key={deal.id} className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer" onClick={() => setSelectedDeal(deal)}>
                    <td className="px-4 py-3"><p className="font-medium text-slate-900">{deal.projectName}</p></td>
                    <td className="px-4 py-3"><p className="text-slate-600">{deal.clientName}</p></td>
                    <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${stage?.lightColor} ${stage?.textColor}`}>{stage && <stage.icon className="w-3 h-3" />}{stage?.name}</span></td>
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

      {/* Deal Detail Modal */}
      <AnimatePresence>
        {selectedDeal && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedDeal(null)}>
            <motion.div className="bg-white rounded-2xl shadow-2xl w-[650px] max-h-[85vh] overflow-hidden" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onClick={e => e.stopPropagation()}>
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-[#6A5ACD] to-[#5a4abd]">
                <div className="flex items-center justify-between">
                  <div><h2 className="text-lg font-bold text-white">{selectedDeal.projectName}</h2><p className="text-sm text-white/80">{selectedDeal.clientName}</p></div>
                  <div className="flex items-center gap-2">
                    <button className="p-2 hover:bg-white/10 rounded-lg text-white"><Edit className="w-4 h-4" /></button>
                    <button className="p-2 hover:bg-white/10 rounded-lg text-white"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="border-b border-slate-200">
                <div className="flex px-6">
                  {[{ id: 'details', label: 'Details', icon: <Eye className="w-4 h-4" /> }, { id: 'documents', label: 'Documents', icon: <FileText className="w-4 h-4" /> }, { id: 'activity', label: 'Activity', icon: <MessageSquare className="w-4 h-4" /> }].map(tab => (
                    <button key={tab.id} onClick={() => setActiveTab(tab.id as typeof activeTab)} className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.id ? 'border-[#6A5ACD] text-[#6A5ACD]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                      {tab.icon}{tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Content */}
              <div className="p-6 max-h-[450px] overflow-y-auto">
                {activeTab === 'details' && (
                  <>
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold text-slate-700 mb-3">Stage Progress</h3>
                      <div className="flex items-center gap-1">
                        {CYCLE_STAGES.map((stage, index) => {
                          const isActive = stage.id === selectedDeal.stage;
                          const isPast = CYCLE_STAGES.findIndex(s => s.id === selectedDeal.stage) > index;
                          return (
                            <React.Fragment key={stage.id}>
                              <div className={`flex-1 h-2 rounded-full ${isActive ? stage.color : isPast ? 'bg-green-400' : 'bg-slate-200'}`} />
                              {index < CYCLE_STAGES.length - 1 && <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-slate-50 rounded-lg"><p className="text-xs text-slate-500">Deal Value</p><p className="text-xl font-bold text-slate-900">{formatCurrency(selectedDeal.value)}</p></div>
                      <div className="p-4 bg-slate-50 rounded-lg"><p className="text-xs text-slate-500">Due Date</p><p className="text-xl font-bold text-slate-900">{new Date(selectedDeal.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</p></div>
                      <div className="p-4 bg-slate-50 rounded-lg"><p className="text-xs text-slate-500">Assignee</p><p className="text-lg font-semibold text-slate-900">{selectedDeal.assignee}</p></div>
                      <div className="p-4 bg-slate-50 rounded-lg"><p className="text-xs text-slate-500">Days in Stage</p><p className="text-lg font-semibold text-slate-900">{selectedDeal.daysInStage || 0} days</p></div>
                    </div>
                  </>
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
                    <div className="flex items-center gap-2">
                      <input type="text" placeholder="Add a comment..." className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50" />
                      <button className="px-3 py-2 bg-[#6A5ACD] text-white rounded-lg hover:bg-[#5a4abd]"><Send className="w-4 h-4" /></button>
                    </div>
                    <div className="text-center py-8 text-slate-500"><History className="w-8 h-8 mx-auto mb-2 text-slate-300" /><p className="text-sm">No activity yet</p></div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="px-6 py-4 border-t border-slate-200 flex gap-3">
                <button className="flex-1 py-2 bg-[#6A5ACD] text-white rounded-lg hover:bg-[#5a4abd] transition-colors font-medium">Move to Next Stage</button>
                <button className="px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-2"><Bot className="w-4 h-4 text-slate-600" />Ask Diana</button>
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
              <div className="p-6 max-h-[50vh] overflow-y-auto">
                <p className="text-sm text-slate-600 mb-4">Analysis for: <span className="font-medium">{showAnalysisModal.name}</span></p>
                <div className="prose prose-sm prose-slate"><pre className="whitespace-pre-wrap text-sm text-slate-700 bg-slate-50 p-4 rounded-lg">{showAnalysisModal.analysis}</pre></div>
              </div>
              <div className="px-6 py-4 border-t border-slate-200 flex justify-end"><button onClick={() => setShowAnalysisModal(null)} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">Close</button></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Deal Modal */}
      <AnimatePresence>
        {showNewDealModal && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowNewDealModal(false)}>
            <motion.div className="bg-white rounded-2xl shadow-2xl w-[500px] overflow-hidden" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} onClick={e => e.stopPropagation()}>
              <div className="px-6 py-4 border-b border-slate-200"><h2 className="text-lg font-bold text-slate-900">Create New Deal</h2></div>
              <div className="p-6 space-y-4">
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Deal Name</label><input type="text" value={newDealForm.name} onChange={(e) => setNewDealForm({...newDealForm, name: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/50" placeholder="e.g., Cloud Migration Project" /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="block text-sm font-medium text-slate-700 mb-1">Deal Value</label><input type="number" value={newDealForm.value} onChange={(e) => setNewDealForm({...newDealForm, value: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/50" placeholder="$0" /></div>
                  <div><label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label><input type="date" value={newDealForm.due_date} onChange={(e) => setNewDealForm({...newDealForm, due_date: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/50" /></div>
                </div>
                <div><label className="block text-sm font-medium text-slate-700 mb-1">Initial Stage</label><select value={newDealForm.stage} onChange={(e) => setNewDealForm({...newDealForm, stage: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/50">{CYCLE_STAGES.map(stage => (<option key={stage.id} value={stage.id}>{stage.name}</option>))}</select></div>
              </div>
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
                <button onClick={() => setShowNewDealModal(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button onClick={handleCreateDeal} className="px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors">Create Deal</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
