'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { usePathname } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  CloudUpload,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useDesignerArchitectures, type DesignerArchitecture } from '@/hooks/useDesignerArchitectures';

type Step = 'template' | 'style' | 'content' | 'preview';

type ProposalTemplate = {
  id: number;
  tenant_id: string;
  name: string;
  description: string | null;
  file_url: string;
  file_path: string;
  mime_type: string | null;
  file_size: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type ProposalRun = {
  id: number;
  created_at: string;
};

type GeneratedProposal = {
  title?: string;
  summary?: string;
  section_replacements?: Array<{ heading: string; content: string }>;
  markdown?: string;
};

function formatMoneyUSD(value: number | null | undefined): string {
  const v = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(v);
}

function getPlatformFromPathname(pathname: string | null): 'custom_platform' | 'enterprise_platform' {
  if (!pathname) return 'custom_platform';
  return pathname.startsWith('/enterprise-platform') ? 'enterprise_platform' : 'custom_platform';
}

export default function ProposalPreparationPage() {
  const { user, currentTenantId } = useAuth();
  const pathname = usePathname();
  const platform = useMemo(() => getPlatformFromPathname(pathname), [pathname]);

  const projectId = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem('selectedProjectId');
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  }, []);

  const userEmail = user?.email || null;

  const {
    architectures,
    loading: architecturesLoading,
    fetchArchitectures,
  } = useDesignerArchitectures(userEmail, projectId, platform);

  const [step, setStep] = useState<Step>('template');

  // Templates
  const [templates, setTemplates] = useState<ProposalTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [templateUploadName, setTemplateUploadName] = useState('');
  const [templateUploadDescription, setTemplateUploadDescription] = useState('');
  const [templateUploadFile, setTemplateUploadFile] = useState<File | null>(null);
  const [templateUploadBusy, setTemplateUploadBusy] = useState(false);

  // Style reference docs (exactly 2)
  const [reference1, setReference1] = useState<File | null>(null);
  const [reference2, setReference2] = useState<File | null>(null);

  // Content
  const [selectedArchitectureId, setSelectedArchitectureId] = useState<number | null>(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingMonthlyCost, setPricingMonthlyCost] = useState<number>(0);
  const [pricingLastSynced, setPricingLastSynced] = useState<string | null>(null);
  const [pricingNeedsSync, setPricingNeedsSync] = useState(false);
  
  // Structured proposal inputs
  const [clientName, setClientName] = useState('');
  const [projectObjective, setProjectObjective] = useState('');
  const [proposalDate, setProposalDate] = useState(new Date().toISOString().split('T')[0]);
  const [clientLogo, setClientLogo] = useState<File | null>(null);
  const [clientAddress, setClientAddress] = useState('');
  const [additionalConsiderations, setAdditionalConsiderations] = useState('');

  // Optional context sources (Knowledge Bank / project Q&A / RFP analysis / created docs)
  const [kbSearch, setKbSearch] = useState('');
  const [kbResults, setKbResults] = useState<Array<{ id: number; question: string; answer?: string; short_answer?: string; category?: string }>>([]);
  const [kbLoading, setKbLoading] = useState(false);
  const [selectedKbIds, setSelectedKbIds] = useState<number[]>([]);
  const [qaPairs, setQaPairs] = useState<Array<{ id: string; section: string; question: string; answer: string }>>([]);
  const [selectedQaIds, setSelectedQaIds] = useState<string[]>([]);
  const [rfpAnalyses, setRfpAnalyses] = useState<Array<{ id: number; file_name: string }>>([]);
  const [selectedRfpId, setSelectedRfpId] = useState<number | null>(null);
  const [createdDocs, setCreatedDocs] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [ctxLoading, setCtxLoading] = useState(false);

  // Generation
  const [generateBusy, setGenerateBusy] = useState(false);
  const [, setGenerated] = useState<GeneratedProposal | null>(null);
  const [generatedMarkdown, setGeneratedMarkdown] = useState<string>('');
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [run, setRun] = useState<ProposalRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  // PDF
  const [pdfBusy, setPdfBusy] = useState(false);

  // Document Editor Commands
  const canProceedTemplate = Boolean(currentTenantId) && Boolean(selectedTemplateId);
  const canProceedStyle = Boolean(reference1) && Boolean(reference2);

  const selectedArch = useMemo(() => {
    return architectures.find(a => a.id === selectedArchitectureId) || null;
  }, [architectures, selectedArchitectureId]);

  const loadTemplates = useCallback(async () => {
    if (!userEmail) return;
    if (!currentTenantId) return;

    setTemplatesLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposal/templates?platform=${platform}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to load templates');
      }
      const data = await res.json();
      const list = (data?.templates || []) as ProposalTemplate[];
      setTemplates(list);
      if (!selectedTemplateId) {
        const first = list.at(0);
        if (first) setSelectedTemplateId(first.id);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load templates');
    } finally {
      setTemplatesLoading(false);
    }
  }, [currentTenantId, platform, selectedTemplateId, userEmail]);

  useEffect(() => {
    if (!userEmail) return;
    loadTemplates();
  }, [userEmail, loadTemplates]);

  useEffect(() => {
    if (!userEmail || !projectId) return;
    fetchArchitectures();
  }, [userEmail, projectId, fetchArchitectures]);

  const loadPricing = useCallback(async (forceSync: boolean) => {
    if (!projectId) return;
    setPricingLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/projects/${projectId}/cloud-services?platform=${platform}${forceSync ? '&sync=true' : ''}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Don't show service account errors - just use 0 cost
        console.warn('Pricing API error:', data?.error);
      }

      setPricingMonthlyCost(Number(data?.totalMonthlyCost || 0));
      setPricingLastSynced(data?.lastSynced ? String(data.lastSynced) : null);
      setPricingNeedsSync(Boolean(data?.needsSync));
    } catch (e: any) {
      // Silently fail - pricing is optional
      console.warn('Failed to load pricing:', e.message);
    } finally {
      setPricingLoading(false);
    }
  }, [platform, projectId]);

  useEffect(() => {
    if (!projectId) return;
    // load cached pricing
    loadPricing(false);
  }, [projectId, loadPricing]);

  // Load the optional context source catalogs when the content step opens
  const loadContextSources = useCallback(async () => {
    if (!userEmail) return;
    setCtxLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (projectId) {
        tasks.push((async () => {
          try {
            const res = await fetch(`/api/projects/${projectId}/qa?platform=${platform}`);
            if (!res.ok) return;
            const data = await res.json();
            const pairs: Array<{ id: string; section: string; question: string; answer: string }> = [];
            for (const s of data?.qa_sections || []) {
              for (const q of s?.questions || []) {
                if ((q?.answer || '').trim()) {
                  pairs.push({ id: String(q.id), section: String(s.name || ''), question: String(q.question || ''), answer: String(q.answer) });
                }
              }
            }
            setQaPairs(pairs);
          } catch { /* optional source */ }
        })());
        tasks.push((async () => {
          try {
            const res = await fetch(`/api/rfp/analyses?user_email=${encodeURIComponent(userEmail)}&project_id=${projectId}`);
            if (!res.ok) return;
            const data = await res.json();
            setRfpAnalyses(((data?.analyses || []) as any[]).filter(a => a.analysis).map(a => ({ id: a.id, file_name: a.file_name })));
          } catch { /* optional source */ }
        })());
      }
      tasks.push((async () => {
        try {
          const res = await fetch(`/api/documents?user_email=${encodeURIComponent(userEmail)}${projectId ? `&project_id=${projectId}` : ''}`);
          if (!res.ok) return;
          const data = await res.json();
          setCreatedDocs(((data?.documents || []) as any[]).map(d => ({ id: d.id, name: d.name })));
        } catch { /* optional source */ }
      })());
      await Promise.all(tasks);
    } finally {
      setCtxLoading(false);
    }
  }, [userEmail, projectId, platform]);

  useEffect(() => {
    if (step === 'content') loadContextSources();
  }, [step, loadContextSources]);

  const searchKnowledgeBank = useCallback(async () => {
    if (!userEmail) return;
    setKbLoading(true);
    try {
      const res = await fetch(`/api/knowledge-bank?user_email=${encodeURIComponent(userEmail)}&search=${encodeURIComponent(kbSearch)}&limit=10`);
      if (res.ok) {
        const data = await res.json();
        setKbResults(data?.entries || []);
      }
    } catch { /* optional source */ } finally {
      setKbLoading(false);
    }
  }, [userEmail, kbSearch]);

  const onUploadTemplate = useCallback(async () => {
    if (!templateUploadFile) return;
    if (!templateUploadName.trim()) {
      setError('Template name is required');
      return;
    }

    setTemplateUploadBusy(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.set('file', templateUploadFile);
      fd.set('name', templateUploadName.trim());
      if (templateUploadDescription.trim()) fd.set('description', templateUploadDescription.trim());

      const res = await fetch(`/api/proposal/templates?platform=${platform}`, {
        method: 'POST',
        body: fd,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to upload template');
      }

      const tpl = data?.template as ProposalTemplate;
      setTemplates(prev => [tpl, ...prev]);
      setSelectedTemplateId(tpl.id);
      setTemplateUploadName('');
      setTemplateUploadDescription('');
      setTemplateUploadFile(null);
    } catch (e: any) {
      setError(e.message || 'Failed to upload template');
    } finally {
      setTemplateUploadBusy(false);
    }
  }, [platform, templateUploadDescription, templateUploadFile, templateUploadName]);

  const onDeleteTemplate = useCallback(async (id: number) => {
    if (!confirm('Delete this template?')) return;

    setError(null);
    try {
      const res = await fetch(`/api/proposal/templates/${id}?platform=${platform}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to delete template');
      }

      setTemplates(prev => prev.filter(t => t.id !== id));
      setSelectedTemplateId(prev => {
        if (prev === id) {
          const next = templates.find(t => t.id !== id);
          return next ? next.id : null;
        }
        return prev;
      });
    } catch (e: any) {
      setError(e.message || 'Failed to delete template');
    }
  }, [platform, templates]);

  const onGenerate = useCallback(async () => {
    if (!selectedTemplateId) {
      setError('Select a template');
      return;
    }
    if (!reference1 || !reference2) {
      setError('Upload exactly 2 reference PDFs');
      return;
    }

    setGenerateBusy(true);
    setError(null);

    try {
      const fd = new FormData();
      fd.set('template_id', String(selectedTemplateId));
      if (selectedArchitectureId) fd.set('architecture_id', String(selectedArchitectureId));
      if (projectId) fd.set('project_id', String(projectId));
      
      // Structured proposal fields
      fd.set('client_name', clientName || '');
      fd.set('project_objective', projectObjective || '');
      fd.set('proposal_date', proposalDate || '');
      fd.set('client_address', clientAddress || '');
      fd.set('additional_considerations', additionalConsiderations || '');
      if (clientLogo) fd.set('client_logo', clientLogo);
      
      fd.set('reference_1', reference1);
      fd.set('reference_2', reference2);

      // Optional context sources — resolved server-side into AI context
      if (selectedKbIds.length || selectedQaIds.length || selectedRfpId || selectedDocIds.length) {
        fd.set('context_sources', JSON.stringify({
          kb_ids: selectedKbIds,
          qa_question_ids: selectedQaIds,
          rfp_analysis_id: selectedRfpId,
          document_ids: selectedDocIds,
        }));
      }

      const res = await fetch(`/api/proposal/generate?platform=${platform}`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to generate proposal');
      }

      const generatedJson = data?.generated as GeneratedProposal;
      const markdown = String(data?.markdown || generatedJson?.markdown || '').trim();
      const runData = data?.run || null;
      setRun(runData);
      setGenerated(generatedJson);
      setGeneratedMarkdown(markdown);
      setPreviewHtml('');
      
      // Fetch the PDF preview (preserves ALL formatting: colors, logos, backgrounds, tables)
      if (runData?.id) {
        try {
          const previewRes = await fetch(`/api/proposal/preview?platform=${platform}&run_id=${runData.id}`);
          if (previewRes.ok) {
            const pdfBlob = await previewRes.blob();
            const pdfUrl = URL.createObjectURL(pdfBlob);
            setPreviewHtml(pdfUrl); // Reuse state to store PDF URL
          }
        } catch (previewErr) {
          console.warn('Failed to load PDF preview, falling back to markdown');
        }
      }
      
      setStep('preview');
    } catch (e: any) {
      setError(e.message || 'Failed to generate proposal');
    } finally {
      setGenerateBusy(false);
    }
  }, [clientName, projectObjective, proposalDate, clientAddress, clientLogo, additionalConsiderations, platform, projectId, reference1, reference2, selectedArchitectureId, selectedTemplateId, selectedKbIds, selectedQaIds, selectedRfpId, selectedDocIds]);

  const onDownloadPdf = useCallback(async () => {
    if (!run?.id) {
      setError('No proposal run found. Please generate a proposal first.');
      return;
    }

    setPdfBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/proposal/export?platform=${platform}&run_id=${run.id}&format=pdf`);

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.fallback === 'docx') {
          // Fall back to DOCX if PDF conversion fails
          const docxRes = await fetch(`/api/proposal/export?platform=${platform}&run_id=${run.id}&format=docx`);
          if (docxRes.ok) {
            const blob = await docxRes.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `proposal_${run.id}.docx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setError('PDF conversion not available. Downloaded as DOCX instead.');
            return;
          }
        }
        throw new Error(data.error || 'Failed to export PDF');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proposal_${run.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || 'Failed to export PDF');
    } finally {
      setPdfBusy(false);
    }
  }, [platform, run?.id]);

  const goNext = useCallback(async () => {
    if (step === 'template') {
      setStep('style');
      return;
    }
    if (step === 'style') {
      setStep('content');
      return;
    }
    if (step === 'content') {
      await onGenerate();
      return;
    }
  }, [onGenerate, step]);

  const goBack = useCallback(() => {
    if (step === 'preview') setStep('content');
    else if (step === 'content') setStep('style');
    else if (step === 'style') setStep('template');
  }, [step]);

  const nextDisabled =
    (step === 'template' && !canProceedTemplate) ||
    (step === 'style' && !canProceedStyle) ||
    (step === 'content' && (generateBusy || !canProceedTemplate || !canProceedStyle));

  return (
    <div className="min-h-screen bg-slate-100/60">
      <div className="px-8 py-6">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/20">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Proposal Preparation</h1>
              <p className="text-sm text-slate-500">
                Create professional proposals with AI-powered generation
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setError(null);
              setGenerated(null);
              setGeneratedMarkdown('');
              setRun(null);
              setClientName('');
              setProjectObjective('');
              setProposalDate(new Date().toISOString().split('T')[0]);
              setClientAddress('');
              setClientLogo(null);
              setAdditionalConsiderations('');
              setReference1(null);
              setReference2(null);
              setSelectedArchitectureId(null);
              setSelectedKbIds([]);
              setSelectedQaIds([]);
              setSelectedRfpId(null);
              setSelectedDocIds([]);
              setKbSearch('');
              setKbResults([]);
              setStep('template');
            }}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            Reset
          </button>
        </div>

        {/* Alerts */}
        {(!currentTenantId || !projectId) && (
          <div className="mb-5 flex flex-wrap gap-3">
            {!currentTenantId && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Select a tenant to use Proposal Preparation
              </div>
            )}
            {!projectId && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Select a project to enable pricing + saved architectures (optional)
              </div>
            )}
          </div>
        )}

        {/* Step Tabs */}
        <div className="mb-6 flex items-center gap-1 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200/80">
          {[
            { k: 'template', t: 'Templates', num: 1 },
            { k: 'style', t: 'Style Learning', num: 2 },
            { k: 'content', t: 'Architecture & Guidance', num: 3 },
            { k: 'preview', t: 'Preview & Export', num: 4 },
          ].map(item => {
            const active = step === item.k;
            const disabled =
              (item.k === 'style' && !canProceedTemplate) ||
              (item.k === 'content' && (!canProceedTemplate || !canProceedStyle)) ||
              (item.k === 'preview' && !generatedMarkdown);
            return (
              <button
                key={item.k}
                onClick={() => setStep(item.k as Step)}
                disabled={disabled}
                className={`flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                  active
                    ? 'bg-orange-500 text-white shadow-md'
                    : disabled
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {item.num}
                </span>
                {item.t}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {step === 'template' && (
          <div className="grid gap-6 xl:grid-cols-3">
            {/* Template Library - takes 2 columns */}
            <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Template Library</h2>
                  <p className="text-sm text-slate-500">Select a template to use as the base for your proposal</p>
                </div>
                <button
                  onClick={loadTemplates}
                  disabled={templatesLoading}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  {templatesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Refresh
                </button>
              </div>

              <div className="p-6">
                {templatesLoading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                  </div>
                ) : templates.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                      <FileText className="h-8 w-8 text-slate-400" />
                    </div>
                    <h3 className="text-base font-semibold text-slate-700 mb-1">No templates yet</h3>
                    <p className="text-sm text-slate-500 max-w-sm">
                      Upload your first proposal template using the form on the right to get started.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {templates.map(t => {
                      const selected = selectedTemplateId === t.id;
                      return (
                        <div
                          key={t.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedTemplateId(t.id)}
                          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedTemplateId(t.id); } }}
                          className={`group relative cursor-pointer rounded-xl border-2 p-4 transition-all ${
                            selected
                              ? 'border-orange-500 bg-orange-50 shadow-md shadow-orange-500/10'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                              selected ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500'
                            }`}>
                              <FileText className="h-5 w-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-semibold text-slate-900 truncate">{t.name}</div>
                                {selected && (
                                  <CheckCircle className="h-5 w-5 flex-shrink-0 text-orange-500" />
                                )}
                              </div>
                              <div className="mt-0.5 text-sm text-slate-500 line-clamp-1">
                                {t.description || 'No description'}
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                                  t.mime_type?.includes('pdf')
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-blue-50 text-blue-700'
                                }`}>
                                  {t.mime_type?.includes('pdf') ? 'PDF' : 'DOCX'}
                                </span>
                                <span className="text-xs text-slate-400">
                                  {t.file_size ? `${Math.round(t.file_size / 1024)} KB` : '—'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={(e) => { e.stopPropagation(); onDeleteTemplate(t.id); }}
                            className="absolute top-3 right-3 rounded-lg p-1.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 transition-all"
                            title="Delete template"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Upload New Template - takes 1 column */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Upload New Template</h2>
                <p className="text-sm text-slate-500">Add a new template to your library</p>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Template name *</label>
                  <input
                    value={templateUploadName}
                    onChange={e => setTemplateUploadName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                    placeholder="e.g. Standard Cloud Migration Proposal"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
                  <input
                    value={templateUploadDescription}
                    onChange={e => setTemplateUploadDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                    placeholder="Industry / tone / preferred sections"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Template file *</label>
                  <label className="group cursor-pointer block">
                    <div className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                      templateUploadFile
                        ? 'border-orange-300 bg-orange-50'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
                    }`}>
                      <input
                        type="file"
                        accept="application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        onChange={e => setTemplateUploadFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      {templateUploadFile ? (
                        <div>
                          <div className="h-12 w-12 mx-auto rounded-xl bg-orange-500 flex items-center justify-center mb-3">
                            <FileText className="h-6 w-6 text-white" />
                          </div>
                          <div className="font-medium text-slate-900 truncate">{templateUploadFile.name}</div>
                          <div className="text-sm text-slate-500 mt-1">Click to change file</div>
                        </div>
                      ) : (
                        <div>
                          <div className="h-12 w-12 mx-auto rounded-xl bg-slate-200 flex items-center justify-center mb-3 group-hover:bg-slate-300 transition-colors">
                            <CloudUpload className="h-6 w-6 text-slate-500" />
                          </div>
                          <div className="font-medium text-slate-700">Click to upload</div>
                          <div className="text-sm text-slate-500 mt-1">PDF or DOCX (max 10MB)</div>
                        </div>
                      )}
                    </div>
                  </label>
                </div>

                <button
                  onClick={onUploadTemplate}
                  disabled={templateUploadBusy || !templateUploadFile || !templateUploadName.trim()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
                >
                  {templateUploadBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
                  Save Template
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 'style' && (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Style Learning</h2>
              <p className="text-sm text-slate-500">
                Upload <span className="font-semibold text-orange-600">two reference PDFs</span> that represent the style, tone, and structure you want
              </p>
            </div>

            <div className="p-6">
              <div className="grid gap-6 md:grid-cols-2">
                {/* Reference 1 */}
                <label className="group cursor-pointer block">
                  <div className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
                    reference1
                      ? 'border-emerald-300 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50 hover:border-orange-300 hover:bg-orange-50/30'
                  }`}>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={e => setReference1(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    {reference1 ? (
                      <div>
                        <div className="h-14 w-14 mx-auto rounded-2xl bg-emerald-500 flex items-center justify-center mb-4">
                          <CheckCircle className="h-7 w-7 text-white" />
                        </div>
                        <div className="text-sm font-semibold text-slate-900">Reference #1</div>
                        <div className="mt-1 text-sm text-emerald-700 font-medium truncate max-w-[200px] mx-auto">{reference1.name}</div>
                        <div className="mt-3 text-xs text-slate-500">Click to change</div>
                      </div>
                    ) : (
                      <div>
                        <div className="h-14 w-14 mx-auto rounded-2xl bg-slate-200 flex items-center justify-center mb-4 group-hover:bg-orange-200 transition-colors">
                          <FileText className="h-7 w-7 text-slate-500 group-hover:text-orange-600" />
                        </div>
                        <div className="text-sm font-semibold text-slate-700">Reference PDF #1</div>
                        <div className="mt-1 text-sm text-slate-500">Click to upload</div>
                      </div>
                    )}
                  </div>
                </label>

                {/* Reference 2 */}
                <label className="group cursor-pointer block">
                  <div className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
                    reference2
                      ? 'border-emerald-300 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50 hover:border-orange-300 hover:bg-orange-50/30'
                  }`}>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={e => setReference2(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    {reference2 ? (
                      <div>
                        <div className="h-14 w-14 mx-auto rounded-2xl bg-emerald-500 flex items-center justify-center mb-4">
                          <CheckCircle className="h-7 w-7 text-white" />
                        </div>
                        <div className="text-sm font-semibold text-slate-900">Reference #2</div>
                        <div className="mt-1 text-sm text-emerald-700 font-medium truncate max-w-[200px] mx-auto">{reference2.name}</div>
                        <div className="mt-3 text-xs text-slate-500">Click to change</div>
                      </div>
                    ) : (
                      <div>
                        <div className="h-14 w-14 mx-auto rounded-2xl bg-slate-200 flex items-center justify-center mb-4 group-hover:bg-orange-200 transition-colors">
                          <FileText className="h-7 w-7 text-slate-500 group-hover:text-orange-600" />
                        </div>
                        <div className="text-sm font-semibold text-slate-700">Reference PDF #2</div>
                        <div className="mt-1 text-sm text-slate-500">Click to upload</div>
                      </div>
                    )}
                  </div>
                </label>
              </div>

              <div className="mt-6 flex items-start gap-3 rounded-xl bg-blue-50 border border-blue-100 px-4 py-3">
                <div className="h-8 w-8 rounded-lg bg-blue-500 flex items-center justify-center flex-shrink-0">
                  <FileText className="h-4 w-4 text-white" />
                </div>
                <div>
                  <div className="text-sm font-medium text-blue-900">Pro tip</div>
                  <div className="text-sm text-blue-700">
                    Pick two proposals with the tone, formatting, and structure you want. For example: enterprise-style, technical deep-dive, or executive summary format.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 'content' && (
          <div className="grid gap-6 xl:grid-cols-5">
            {/* Architecture Selection - 3 columns */}
            <div className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Select Architecture</h2>
                  <p className="text-sm text-slate-500">Choose the architecture design to include in your proposal</p>
                </div>
                <button
                  onClick={fetchArchitectures}
                  disabled={architecturesLoading}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  {architecturesLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Refresh
                </button>
              </div>

              <div className="p-6">
                {architecturesLoading ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
                  </div>
                ) : architectures.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                      <FileText className="h-8 w-8 text-slate-400" />
                    </div>
                    <h3 className="text-base font-semibold text-slate-700 mb-1">No architectures found</h3>
                    <p className="text-sm text-slate-500 max-w-sm">
                      Save an architecture in Design Architecture (optional), then come back here.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {architectures.map((a: DesignerArchitecture) => {
                      const selected = selectedArchitectureId === a.id;
                      return (
                        <button
                          key={a.id}
                          onClick={() => setSelectedArchitectureId(a.id)}
                          className={`group text-left rounded-xl border-2 p-4 transition-all ${
                            selected
                              ? 'border-orange-500 bg-orange-50 shadow-md shadow-orange-500/10'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                              selected ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500'
                            }`}>
                              <FileText className="h-5 w-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-semibold text-slate-900">{a.name}</div>
                                {selected && <CheckCircle className="h-5 w-5 flex-shrink-0 text-orange-500" />}
                              </div>
                              <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                                <span>{Array.isArray(a.shapes) ? a.shapes.length : 0} nodes</span>
                                <span>·</span>
                                <span>{Array.isArray(a.connections) ? a.connections.length : 0} connections</span>
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Pricing & Guidance - 2 columns */}
            <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Pricing & Guidance</h2>
                <p className="text-sm text-slate-500">Review costs and add context for AI</p>
              </div>

              <div className="p-6 space-y-5">
                {/* Pricing Card */}
                <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-medium text-slate-300">Monthly Cloud Cost</div>
                    <button
                      onClick={() => loadPricing(true)}
                      disabled={pricingLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
                    >
                      {pricingLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                      Sync
                    </button>
                  </div>
                  <div className="text-3xl font-bold">{formatMoneyUSD(pricingMonthlyCost)}</div>
                  <div className="mt-2 text-xs text-slate-400">
                    {pricingLastSynced ? `Last synced: ${new Date(pricingLastSynced).toLocaleString()}` : 'Not synced yet'}
                    {pricingNeedsSync && <span className="ml-2 text-amber-400">· Sync recommended</span>}
                  </div>
                </div>

                {/* Selected Architecture Summary */}
                {selectedArch && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                      <CheckCircle className="h-4 w-4" />
                      Selected: {selectedArch.name}
                    </div>
                  </div>
                )}

                {/* Client Information Form */}
                <div className="space-y-4">
                  <h3 className="text-base font-semibold text-slate-900">Client & Proposal Information</h3>
                  
                  {/* Client Name */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Client Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={clientName}
                      onChange={e => setClientName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                      placeholder="e.g., ELM Corporation"
                      required
                    />
                  </div>

                  {/* Project Objective */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Project Objective <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={projectObjective}
                      onChange={e => setProjectObjective(e.target.value)}
                      className="w-full h-20 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors resize-none"
                      placeholder="e.g., Migrate SAP workloads to Google Cloud Platform"
                      required
                    />
                  </div>

                  {/* Date & Client Address Row */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Proposal Date
                      </label>
                      <input
                        type="date"
                        value={proposalDate}
                        onChange={e => setProposalDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1.5">
                        Client Address
                      </label>
                      <input
                        type="text"
                        value={clientAddress}
                        onChange={e => setClientAddress(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors"
                        placeholder="AI will search if empty"
                      />
                    </div>
                  </div>

                  {/* Client Logo Upload */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Client Logo (Optional)
                    </label>
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={e => setClientLogo(e.target.files?.[0] || null)}
                        className="hidden"
                        id="client-logo-upload"
                      />
                      <label
                        htmlFor="client-logo-upload"
                        className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600 hover:border-orange-500 hover:bg-orange-50 hover:text-orange-600 cursor-pointer transition-colors"
                      >
                        <CloudUpload className="h-4 w-4" />
                        {clientLogo ? clientLogo.name : 'Upload client logo'}
                      </label>
                    </div>
                  </div>

                  {/* Additional Considerations */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">
                      Additional Considerations for AI
                    </label>
                    <textarea
                      value={additionalConsiderations}
                      onChange={e => setAdditionalConsiderations(e.target.value)}
                      className="w-full h-24 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors resize-none"
                      placeholder="Tone preferences, constraints, assumptions, special requirements... (Optional)"
                    />
                  </div>
                </div>

                {/* Generate Button */}
                <button
                  onClick={onGenerate}
                  disabled={generateBusy || !canProceedTemplate || !canProceedStyle}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 hover:from-orange-600 hover:to-orange-700 disabled:cursor-not-allowed disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all"
                >
                  {generateBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating with Gemini...
                    </>
                  ) : (
                    <>
                      Generate Proposal
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Context Sources (optional) - full width */}
            <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Context Sources <span className="text-sm font-normal text-slate-400">(optional)</span></h2>
                  <p className="text-sm text-slate-500">
                    Hand-pick company and project knowledge for the AI to use while writing the proposal
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {(selectedKbIds.length + selectedQaIds.length + selectedDocIds.length + (selectedRfpId ? 1 : 0)) > 0 && (
                    <span className="inline-flex items-center rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                      {selectedKbIds.length + selectedQaIds.length + selectedDocIds.length + (selectedRfpId ? 1 : 0)} selected
                    </span>
                  )}
                  <button
                    onClick={loadContextSources}
                    disabled={ctxLoading}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    {ctxLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    Refresh
                  </button>
                </div>
              </div>

              <div className="p-6 grid gap-6 lg:grid-cols-2">
                {/* Knowledge Bank */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Knowledge Bank</h3>
                  <div className="flex gap-2 mb-3">
                    <input
                      value={kbSearch}
                      onChange={e => setKbSearch(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') searchKnowledgeBank(); }}
                      placeholder="Search curated Q&A knowledge..."
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                    <button
                      onClick={searchKnowledgeBank}
                      disabled={kbLoading}
                      className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50 transition-colors"
                    >
                      {kbLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Search'}
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {kbResults.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">Search to find entries, then tick the ones to include.</p>
                    ) : kbResults.map(kb => (
                      <label key={kb.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                          checked={selectedKbIds.includes(kb.id)}
                          onChange={e => setSelectedKbIds(prev => e.target.checked ? [...prev, kb.id] : prev.filter(i => i !== kb.id))}
                        />
                        <span className="text-sm min-w-0">
                          <span className="font-medium text-slate-800 line-clamp-1">{kb.question}</span>
                          <span className="text-xs text-slate-500 line-clamp-2">{kb.short_answer || kb.answer}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Project Q&A */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Project Q&A <span className="text-xs font-normal text-slate-400">({qaPairs.length} answered)</span></h3>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {qaPairs.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">No answered questions for this project yet. Fill them in the Q&A tab.</p>
                    ) : qaPairs.map(qa => (
                      <label key={qa.id} className="flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                          checked={selectedQaIds.includes(qa.id)}
                          onChange={e => setSelectedQaIds(prev => e.target.checked ? [...prev, qa.id] : prev.filter(i => i !== qa.id))}
                        />
                        <span className="text-sm min-w-0">
                          <span className="font-medium text-slate-800 line-clamp-1">[{qa.section}] {qa.question}</span>
                          <span className="text-xs text-slate-500 line-clamp-2">{qa.answer}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* RFP Analysis */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">RFP Analysis</h3>
                  {rfpAnalyses.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">No analyzed RFPs for this project. Analyze one in RFP Analysis first.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {rfpAnalyses.map(rfp => (
                        <label key={rfp.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                          <input
                            type="radio"
                            name="ctx-rfp"
                            className="h-4 w-4 border-slate-300 text-orange-500 focus:ring-orange-500"
                            checked={selectedRfpId === rfp.id}
                            onChange={() => setSelectedRfpId(rfp.id)}
                          />
                          <span className="text-sm font-medium text-slate-800 truncate">{rfp.file_name}</span>
                        </label>
                      ))}
                      {selectedRfpId && (
                        <button onClick={() => setSelectedRfpId(null)} className="text-xs text-slate-400 hover:text-slate-600 underline px-2">
                          Clear selection
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Document Creator docs */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Created Documents</h3>
                  {createdDocs.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">No documents yet. Create one in Document Creator first.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {createdDocs.map(doc => (
                        <label key={doc.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 cursor-pointer">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                            checked={selectedDocIds.includes(doc.id)}
                            onChange={e => setSelectedDocIds(prev => e.target.checked ? [...prev, doc.id] : prev.filter(i => i !== doc.id))}
                          />
                          <span className="text-sm font-medium text-slate-800 truncate">{doc.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="grid gap-6 xl:grid-cols-4">
            {/* Document Editor - 3 columns */}
            <div className="xl:col-span-3 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
              {/* Top Bar */}
              <div className="border-b border-slate-200 bg-white px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setStep('content')}
                    className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-slate-600" />
                  </button>
                  <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
                    <FileText className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Proposal Document</h2>
                    <p className="text-xs text-slate-500">
                      {run ? `Run #${run.id} · ${new Date(run.created_at).toLocaleString()}` : 'Edit your proposal'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={onDownloadPdf}
                  disabled={pdfBusy || !run?.id}
                  className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
                >
                  {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Download PDF
                </button>
              </div>

              {/* PDF Preview Area */}
              <div className="flex-1 overflow-auto bg-slate-100" style={{ maxHeight: '70vh' }}>
                {previewHtml ? (
                  <iframe
                    src={previewHtml}
                    className="w-full h-full border-0"
                    style={{ minHeight: '70vh' }}
                    title="Proposal Preview"
                  />
                ) : generatedMarkdown ? (
                  <div className="max-w-4xl mx-auto bg-white border border-orange-200 rounded-lg p-16 my-8">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{generatedMarkdown}</ReactMarkdown>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center h-full">
                    <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
                      <FileText className="h-8 w-8 text-slate-400" />
                    </div>
                    <h3 className="text-base font-semibold text-slate-700 mb-1">No proposal generated yet</h3>
                    <p className="text-sm text-slate-500">Go back and generate a proposal first.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar - 1 column */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 bg-slate-50/50 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Summary</h2>
                <p className="text-sm text-slate-500">Proposal details</p>
              </div>

              <div className="p-5 space-y-4">
                {/* Checklist */}
                <div className="space-y-2">
                  <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3">
                    <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                    <span className="text-sm font-medium text-emerald-800">Template selected</span>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3">
                    <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                    <span className="text-sm font-medium text-emerald-800">2 reference PDFs</span>
                  </div>
                  {selectedArch ? (
                    <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3">
                      <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                      <span className="text-sm font-medium text-emerald-800">Architecture selected</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                      <span className="text-sm font-medium text-slate-600">Architecture (optional)</span>
                    </div>
                  )}
                </div>

                {/* Pricing */}
                <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white">
                  <div className="text-xs font-medium text-slate-400">Monthly Cost</div>
                  <div className="mt-1 text-2xl font-bold">{formatMoneyUSD(pricingMonthlyCost)}</div>
                </div>

                {/* Actions */}
                <div className="pt-2 space-y-2">
                  <button
                    onClick={() => setStep('content')}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Adjust & Regenerate
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <div className="mt-6 flex items-center justify-between rounded-2xl bg-white border border-slate-200 shadow-sm px-6 py-4">
          <button
            onClick={goBack}
            disabled={step === 'template'}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <div className="flex items-center gap-2 text-sm text-slate-500">
            Step {step === 'template' ? 1 : step === 'style' ? 2 : step === 'content' ? 3 : 4} of 4
          </div>

          <button
            onClick={goNext}
            disabled={step === 'preview' || nextDisabled}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 transition-colors"
          >
            {step === 'content' ? (
              generateBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  Generate
                  <ArrowRight className="h-4 w-4" />
                </>
              )
            ) : (
              <>
                Next
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
