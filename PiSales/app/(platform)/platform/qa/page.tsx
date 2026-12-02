"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  MessageSquare,
  Plus,
  Trash2,
  Check,
  X,
  Edit2,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  ArrowLeft,
  Save,
  Library,
  Sparkles,
  Loader2,
  Download,
  Upload,
  FileSpreadsheet
} from "lucide-react";
import Link from "next/link";
import LoadingSpinner from "@/components/Common/LoadingSpinner";

const API_BASE_URL = '';

type CloudProvider = 'gcp' | 'aws' | 'azure';

interface ProjectData {
  id: number;
  name: string;
  client_name: string;
  provider: CloudProvider;
  purpose?: string;
}

interface QAQuestion {
  id: string;
  question: string;
  answer: string;
  confirmed: boolean;
}

interface QASection {
  id: string;
  name: string;
  icon: string;
  questions: QAQuestion[];
}

// Q&A Templates based on project type and cloud provider
const getQATemplates = (purpose: string, provider: CloudProvider): QASection[] => {
  const isMigration = purpose?.toLowerCase().includes('migration');
  
  const baseNetworking: QAQuestion[] = [
    { id: 'net-1', question: 'What is the current network topology?', answer: '', confirmed: false },
    { id: 'net-2', question: 'Are there any VPN or Direct Connect requirements?', answer: '', confirmed: false },
    { id: 'net-3', question: 'What are the bandwidth requirements?', answer: '', confirmed: false },
    { id: 'net-4', question: 'Are there any specific firewall rules needed?', answer: '', confirmed: false },
    { id: 'net-5', question: 'What is the expected number of concurrent users?', answer: '', confirmed: false },
  ];
  
  const baseStorage: QAQuestion[] = [
    { id: 'stor-1', question: 'What is the total storage capacity required?', answer: '', confirmed: false },
    { id: 'stor-2', question: 'What type of storage is needed (block, object, file)?', answer: '', confirmed: false },
    { id: 'stor-3', question: 'What are the IOPS requirements?', answer: '', confirmed: false },
    { id: 'stor-4', question: 'Is data encryption at rest required?', answer: '', confirmed: false },
    { id: 'stor-5', question: 'What is the data retention policy?', answer: '', confirmed: false },
  ];
  
  const baseSecurity: QAQuestion[] = [
    { id: 'sec-1', question: 'What compliance requirements apply (GDPR, HIPAA, SOC2)?', answer: '', confirmed: false },
    { id: 'sec-2', question: 'What IAM policies are required?', answer: '', confirmed: false },
    { id: 'sec-3', question: 'Is multi-factor authentication required?', answer: '', confirmed: false },
    { id: 'sec-4', question: 'What are the data residency requirements?', answer: '', confirmed: false },
    { id: 'sec-5', question: 'Are there any specific encryption requirements?', answer: '', confirmed: false },
  ];
  
  const baseDataServices: QAQuestion[] = [
    { id: 'data-1', question: 'What databases are currently in use?', answer: '', confirmed: false },
    { id: 'data-2', question: 'What is the expected data volume?', answer: '', confirmed: false },
    { id: 'data-3', question: 'Are there any real-time analytics requirements?', answer: '', confirmed: false },
    { id: 'data-4', question: 'What backup and recovery RPO/RTO are required?', answer: '', confirmed: false },
    { id: 'data-5', question: 'Is data replication across regions needed?', answer: '', confirmed: false },
  ];
  
  const baseIngestion: QAQuestion[] = [
    { id: 'ing-1', question: 'What data sources need to be integrated?', answer: '', confirmed: false },
    { id: 'ing-2', question: 'What is the expected data ingestion rate?', answer: '', confirmed: false },
    { id: 'ing-3', question: 'Is real-time or batch processing required?', answer: '', confirmed: false },
    { id: 'ing-4', question: 'What data formats are being used?', answer: '', confirmed: false },
    { id: 'ing-5', question: 'Are there any data transformation requirements?', answer: '', confirmed: false },
  ];

  const baseCompute: QAQuestion[] = [
    { id: 'comp-1', question: 'What are the compute requirements (CPU, RAM)?', answer: '', confirmed: false },
    { id: 'comp-2', question: 'Is auto-scaling required?', answer: '', confirmed: false },
    { id: 'comp-3', question: 'What is the expected peak load?', answer: '', confirmed: false },
    { id: 'comp-4', question: 'Are there any GPU requirements?', answer: '', confirmed: false },
    { id: 'comp-5', question: 'What operating systems are needed?', answer: '', confirmed: false },
  ];
  
  // Add migration-specific questions
  if (isMigration) {
    baseNetworking.unshift(
      { id: 'mig-net-1', question: 'What is the current on-premise network configuration?', answer: '', confirmed: false },
      { id: 'mig-net-2', question: 'Will there be a hybrid connectivity period?', answer: '', confirmed: false }
    );
    baseStorage.unshift(
      { id: 'mig-stor-1', question: 'What is the current storage solution being migrated?', answer: '', confirmed: false },
      { id: 'mig-stor-2', question: 'What is the data migration strategy (lift-and-shift, re-platform)?', answer: '', confirmed: false }
    );
    baseDataServices.unshift(
      { id: 'mig-data-1', question: 'What is the database migration approach?', answer: '', confirmed: false },
      { id: 'mig-data-2', question: 'Is there a need for data transformation during migration?', answer: '', confirmed: false }
    );
  }
  
  // Add GCP-specific questions
  if (provider === 'gcp') {
    baseNetworking.push(
      { id: 'gcp-net-1', question: 'Will you use Shared VPC or standalone VPCs?', answer: '', confirmed: false },
      { id: 'gcp-net-2', question: 'Is Cloud Interconnect or Partner Interconnect needed?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'gcp-data-1', question: 'Will you use Cloud SQL, Cloud Spanner, or BigQuery?', answer: '', confirmed: false },
      { id: 'gcp-data-2', question: 'Is Dataflow or Dataproc needed for processing?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'gcp-comp-1', question: 'Will you use GKE or Compute Engine?', answer: '', confirmed: false },
      { id: 'gcp-comp-2', question: 'Is Cloud Run or Cloud Functions needed for serverless?', answer: '', confirmed: false }
    );
  }
  
  // Add AWS-specific questions
  if (provider === 'aws') {
    baseNetworking.push(
      { id: 'aws-net-1', question: 'Will you use AWS Transit Gateway?', answer: '', confirmed: false },
      { id: 'aws-net-2', question: 'Is AWS Direct Connect required?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'aws-data-1', question: 'Will you use RDS, Aurora, or DynamoDB?', answer: '', confirmed: false },
      { id: 'aws-data-2', question: 'Is Redshift or Athena needed for analytics?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'aws-comp-1', question: 'Will you use EKS or EC2?', answer: '', confirmed: false },
      { id: 'aws-comp-2', question: 'Is Lambda or Fargate needed for serverless?', answer: '', confirmed: false }
    );
  }
  
  // Add Azure-specific questions
  if (provider === 'azure') {
    baseNetworking.push(
      { id: 'azure-net-1', question: 'Will you use Azure Virtual WAN?', answer: '', confirmed: false },
      { id: 'azure-net-2', question: 'Is ExpressRoute required?', answer: '', confirmed: false }
    );
    baseDataServices.push(
      { id: 'azure-data-1', question: 'Will you use Azure SQL, Cosmos DB, or Synapse?', answer: '', confirmed: false },
      { id: 'azure-data-2', question: 'Is Azure Data Factory needed?', answer: '', confirmed: false }
    );
    baseCompute.push(
      { id: 'azure-comp-1', question: 'Will you use AKS or Virtual Machines?', answer: '', confirmed: false },
      { id: 'azure-comp-2', question: 'Is Azure Functions or Container Apps needed?', answer: '', confirmed: false }
    );
  }
  
  return [
    { id: 'networking', name: 'Networking', icon: '🌐', questions: baseNetworking },
    { id: 'storage', name: 'Storage', icon: '💾', questions: baseStorage },
    { id: 'security', name: 'Security', icon: '🔒', questions: baseSecurity },
    { id: 'data-services', name: 'Data Services', icon: '🗄️', questions: baseDataServices },
    { id: 'ingestion', name: 'Data Ingestion', icon: '📥', questions: baseIngestion },
    { id: 'compute', name: 'Compute', icon: '🖥️', questions: baseCompute },
  ];
};

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '🔴', color: 'bg-red-100 text-red-700' };
    case 'aws': return { name: 'AWS', icon: '🟠', color: 'bg-orange-100 text-orange-700' };
    case 'azure': return { name: 'Azure', icon: '🔵', color: 'bg-blue-100 text-blue-700' };
  }
};

export default function QAPage() {
  const router = useRouter();
  const { user, subscription } = useAuth();
  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);

  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) {
        setTenantSubscriptionTier(null);
        return;
      }
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');

  // No subscription redirect — all features accessible for all users

  const [project, setProject] = useState<ProjectData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  // Q&A State
  const [qaSections, setQASections] = useState<QASection[]>([]);
  const [expandedQASections, setExpandedQASections] = useState<Set<string>>(new Set(['networking']));
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [newQuestionText, setNewQuestionText] = useState('');
  const [addingToSection, setAddingToSection] = useState<string | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [showAddSection, setShowAddSection] = useState(false);
  const [kbSuggestions, setKbSuggestions] = useState<{id: number; question: string; answer: string; short_answer?: string}[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const kbDebounceRef = useRef<NodeJS.Timeout | null>(null);

  // Excel export / import
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // DB persistence (debounced auto-save). hydratedRef guards against saving
  // the initial template state before the saved answers have loaded.
  const saveDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const hydratedRef = useRef(false);
  // Mirror of qaSections for synchronous reads inside unload flush handlers.
  const qaSectionsRef = useRef<QASection[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Extract plain text from an ExcelJS cell value (string, number, richText, hyperlink).
  const cellToText = (val: any): string => {
    if (val === null || val === undefined) return '';
    if (typeof val === 'string' || typeof val === 'number') return String(val);
    if (typeof val === 'object') {
      if (Array.isArray(val.richText)) return val.richText.map((r: any) => r.text).join('');
      if (typeof val.text === 'string') return val.text;
      if (val.result !== undefined) return String(val.result);
    }
    return String(val);
  };

  const normalizeQuestion = (q: string) => q.replace(/\s+/g, ' ').trim().toLowerCase();

  const handleExportExcel = async () => {
    if (!project) return;
    setExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = 'PiSales';
      wb.created = new Date();
      const ws = wb.addWorksheet('Project Q&A', {
        views: [{ state: 'frozen', ySplit: 4 }],
      });

      ws.columns = [
        { width: 22 }, // Section
        { width: 55 }, // Question
        { width: 60 }, // Answer
        { width: 16 }, // Status
      ];

      const INDIGO = 'FF4F46E5';
      const INDIGO_DARK = 'FF3730A3';
      const GREEN_BG = 'FFD1FAE5';
      const GREEN_TX = 'FF047857';
      const AMBER_BG = 'FFFEF3C7';
      const AMBER_TX = 'FFB45309';
      const STRIPE = 'FFF1F5F9';
      const SECTION_BG = 'FFEEF2FF';

      // Title row
      ws.mergeCells('A1:D1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `Project Q&A  —  ${project.name}`;
      titleCell.font = { name: 'Calibri', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INDIGO } };
      ws.getRow(1).height = 34;

      // Subtitle row
      ws.mergeCells('A2:D2');
      const subCell = ws.getCell('A2');
      const providerName = getProviderInfo(project.provider)?.name || project.provider;
      subCell.value = `${project.client_name || ''}  •  ${providerName}  •  ${project.purpose || 'General'}  •  Exported ${new Date().toLocaleDateString()}`;
      subCell.font = { name: 'Calibri', size: 11, italic: true, color: { argb: 'FF475569' } };
      subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
      ws.getRow(2).height = 22;

      // (row 3 left blank as a spacer)
      // Header row (row 4)
      const headerRow = ws.getRow(4);
      headerRow.values = ['Section', 'Question', 'Answer', 'Status'];
      headerRow.height = 24;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INDIGO_DARK } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });

      let rowIdx = 5;
      let stripe = false;
      for (const section of qaSections) {
        const sectionStart = rowIdx;
        if (section.questions.length === 0) continue;
        for (const q of section.questions) {
          const row = ws.getRow(rowIdx);
          row.getCell(1).value = `${section.icon || ''} ${section.name}`.trim();
          row.getCell(2).value = q.question;
          row.getCell(3).value = q.answer || '';
          const confirmed = q.confirmed && (q.answer || '').trim().length > 0;
          row.getCell(4).value = confirmed ? 'Confirmed' : 'Pending';

          const baseFill = stripe ? STRIPE : 'FFFFFFFF';
          for (let c = 1; c <= 4; c++) {
            const cell = row.getCell(c);
            cell.alignment = { vertical: 'top', horizontal: c === 4 ? 'center' : 'left', wrapText: true, indent: c === 4 ? 0 : 1 };
            cell.border = {
              top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
              left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
              bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
              right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
            };
            if (c === 1) {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SECTION_BG } };
              cell.font = { bold: true, color: { argb: INDIGO_DARK } };
            } else {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseFill } };
            }
          }
          // Status cell colored chip
          const statusCell = row.getCell(4);
          statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: confirmed ? GREEN_BG : AMBER_BG } };
          statusCell.font = { bold: true, color: { argb: confirmed ? GREEN_TX : AMBER_TX } };

          rowIdx++;
          stripe = !stripe;
        }
        // Merge the Section column for this section's block for a grouped look
        if (rowIdx - 1 > sectionStart) {
          ws.mergeCells(sectionStart, 1, rowIdx - 1, 1);
          const merged = ws.getCell(sectionStart, 1);
          merged.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 };
          merged.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SECTION_BG } };
          merged.font = { bold: true, color: { argb: INDIGO_DARK } };
        }
      }

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (project.name || 'project').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
      a.download = `qa-${safeName}-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export Q&A to Excel:', err);
      setImportNotice('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleImportExcel = async (file: File) => {
    setImporting(true);
    setImportNotice(null);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const buf = await file.arrayBuffer();
      await wb.xlsx.load(buf);
      const ws = wb.worksheets[0];
      if (!ws) {
        setImportNotice('No worksheet found in the file.');
        return;
      }

      // Locate the header row that contains "Question" and "Answer".
      let headerRowIdx = -1;
      let qCol = -1, aCol = -1;
      ws.eachRow((row, idx) => {
        if (headerRowIdx >= 0) return;
        const vals: string[] = [];
        row.eachCell({ includeEmpty: true }, (cell, col) => { vals[col] = cellToText(cell.value).trim().toLowerCase(); });
        const q = vals.findIndex((v) => v === 'question');
        const a = vals.findIndex((v) => v === 'answer');
        if (q >= 0 && a >= 0) { headerRowIdx = idx; qCol = q; aCol = a; }
      });

      if (headerRowIdx < 0) {
        setImportNotice('Could not find "Question" and "Answer" columns in the file.');
        return;
      }

      // Build a map of normalized question -> answer.
      const answerByQuestion = new Map<string, string>();
      for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const question = cellToText(row.getCell(qCol).value).trim();
        const answer = cellToText(row.getCell(aCol).value).trim();
        if (question) answerByQuestion.set(normalizeQuestion(question), answer);
      }

      // Apply answers into matching questions. Compute the match count
      // synchronously (a state-updater callback runs later, so counting inside
      // it would always report 0).
      let matched = 0;
      const updatedSections = qaSections.map((s) => ({
        ...s,
        questions: s.questions.map((qq) => {
          const key = normalizeQuestion(qq.question);
          if (answerByQuestion.has(key)) {
            const ans = answerByQuestion.get(key) || '';
            if (ans) matched++;
            return { ...qq, answer: ans, confirmed: ans.length > 0 ? true : qq.confirmed };
          }
          return qq;
        }),
      }));
      setQASections(updatedSections);

      // Persist the bulk import IMMEDIATELY instead of waiting for the 1200ms
      // debounced auto-save. The debounce timer is cleared when the component
      // unmounts, so refreshing shortly after importing would otherwise discard
      // every imported answer (the reported bug). keepalive lets the request
      // finish even if the tab navigates away mid-flight.
      const projectId = localStorage.getItem('selectedProjectId');
      if (projectId && updatedSections.length > 0) {
        if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
        try {
          setSaveState('saving');
          const saveRes = await fetch(`/api/projects/${projectId}/qa`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ qa_sections: updatedSections }),
            keepalive: true,
          });
          setSaveState(saveRes.ok ? 'saved' : 'error');
        } catch {
          setSaveState('error');
        }
      }

      setImportNotice(`Imported answers for ${matched} matching question${matched === 1 ? '' : 's'}.`);
    } catch (err) {
      console.error('Failed to import Q&A from Excel:', err);
      setImportNotice('Import failed. Please ensure it is a valid .xlsx file.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Fetch KB suggestions based on question text
  const fetchKbSuggestions = async (questionText: string) => {
    if (!questionText || questionText.length < 5 || !user?.email) {
      setKbSuggestions([]);
      return;
    }
    setLoadingSuggestions(true);
    try {
      const res = await fetch(`/api/knowledge-bank?user_email=${encodeURIComponent(user.email)}&search=${encodeURIComponent(questionText)}`);
      if (res.ok) {
        const data = await res.json();
        const entries = (data.entries || data || []).slice(0, 3);
        setKbSuggestions(entries);
      }
    } catch {
      setKbSuggestions([]);
    } finally {
      setLoadingSuggestions(false);
    }
  };

  useEffect(() => {
    const fetchProject = async () => {
      const projectId = localStorage.getItem('selectedProjectId');
      
      if (!projectId) {
        setIsLoading(false);
        return;
      }
      
      if (!user?.email) {
        return;
      }
      
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
        if (res.ok) {
          const data = await res.json();
          setProject(data);
          
          // Prefer Q&A previously saved for this project; fall back to templates
          let restored = false;
          try {
            const savedRes = await fetch(`/api/projects/${projectId}/qa`);
            if (savedRes.ok) {
              const saved = await savedRes.json();
              if (Array.isArray(saved?.qa_sections) && saved.qa_sections.length > 0) {
                setQASections(saved.qa_sections);
                restored = true;
              }
            }
          } catch { /* fall back to templates */ }

          if (!restored) {
            const templates = getQATemplates(data.purpose || '', data.provider);
            setQASections(templates);
          }
          hydratedRef.current = true;
        } else {
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Failed to fetch project:', err);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchProject();
  }, [router, user?.email]);

  // Debounced auto-save of Q&A sections to the database
  useEffect(() => {
    if (!hydratedRef.current || qaSections.length === 0) return;
    const projectId = localStorage.getItem('selectedProjectId');
    if (!projectId) return;

    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(async () => {
      try {
        setSaveState('saving');
        const res = await fetch(`/api/projects/${projectId}/qa`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qa_sections: qaSections }),
          keepalive: true,
        });
        setSaveState(res.ok ? 'saved' : 'error');
      } catch {
        setSaveState('error');
      }
    }, 1200);

    return () => {
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    };
  }, [qaSections]);

  // Keep a ref to the latest sections so unload handlers can read them.
  useEffect(() => {
    qaSectionsRef.current = qaSections;
  }, [qaSections]);

  // Safety net: flush the latest Q&A when the tab is hidden/closed so edits
  // still inside the 1200ms debounce window survive a refresh or navigation.
  useEffect(() => {
    const flush = () => {
      if (!hydratedRef.current) return;
      const projectId = localStorage.getItem('selectedProjectId');
      const sections = qaSectionsRef.current;
      if (!projectId || sections.length === 0) return;
      try {
        fetch(`/api/projects/${projectId}/qa`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qa_sections: sections }),
          keepalive: true,
        });
      } catch {
        /* best effort on unload */
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  // Calculate total progress
  const totalQuestions = qaSections.reduce((acc, s) => acc + s.questions.length, 0);
  const answeredQuestions = qaSections.reduce((acc, s) => acc + s.questions.filter(q => q.confirmed).length, 0);
  const progressPercent = totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <LoadingSpinner message="Loading Q&A..." />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-slate-500">Project not found</p>
      </div>
    );
  }

  const providerInfo = getProviderInfo(project.provider);

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/platform/project-mapping">
                <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors">
                  <ArrowLeft className="w-5 h-5 text-slate-600" />
                </button>
              </Link>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center">
                  <MessageSquare className="w-6 h-6 text-indigo-600" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Project Q&A</h1>
                  <p className="text-sm text-slate-500">
                    {project.name} • {providerInfo.name} • {project.purpose || 'General'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {/* Progress */}
              <div className="text-right">
                <p className="text-sm font-medium text-slate-700">{answeredQuestions}/{totalQuestions} answered</p>
                <div className="w-32 h-2 bg-slate-200 rounded-full mt-1">
                  <div 
                    className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
              {/* Hidden file input for Excel import */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportExcel(f);
                }}
              />
              {saveState !== 'idle' && (
                <span className={`text-xs px-2 py-1 rounded-md self-center ${
                  saveState === 'saving' ? 'text-slate-500'
                  : saveState === 'saved' ? 'text-emerald-600'
                  : 'text-red-600'
                }`}>
                  {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? '✓ Saved' : 'Save failed'}
                </span>
              )}
              <button
                onClick={handleExportExcel}
                disabled={exporting}
                title="Download all questions & answers as a styled Excel workbook"
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm disabled:opacity-60"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Export Excel
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                title="Upload a filled Excel file to write answers back into matching questions"
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors text-sm disabled:opacity-60"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Import Excel
              </button>
              <button
                onClick={() => setShowAddSection(true)}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
              >
                <Plus className="w-4 h-4" />
                Add Section
              </button>
            </div>
          </div>

          {/* Import / export notice */}
          {importNotice && (
            <div className="mt-4 flex items-center gap-2 px-4 py-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-sm text-indigo-700">
              <FileSpreadsheet className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1">{importNotice}</span>
              <button onClick={() => setImportNotice(null)} className="text-indigo-400 hover:text-indigo-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Add New Section Form */}
        {showAddSection && (
          <div className="bg-indigo-50 rounded-xl border border-indigo-200 p-4">
            <div className="flex items-center gap-3">
              <input
                type="text"
                placeholder="New section name..."
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              <button
                onClick={() => {
                  if (newSectionName.trim()) {
                    setQASections([...qaSections, {
                      id: `custom-${Date.now()}`,
                      name: newSectionName.trim(),
                      icon: '📋',
                      questions: []
                    }]);
                    setNewSectionName('');
                    setShowAddSection(false);
                  }
                }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                Add
              </button>
              <button
                onClick={() => { setShowAddSection(false); setNewSectionName(''); }}
                className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Q&A Sections */}
        <div className="space-y-4">
          {qaSections.map((section) => (
            <div key={section.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Section Header */}
              <button
                onClick={() => {
                  const newExpanded = new Set(expandedQASections);
                  if (newExpanded.has(section.id)) {
                    newExpanded.delete(section.id);
                  } else {
                    newExpanded.add(section.id);
                  }
                  setExpandedQASections(newExpanded);
                }}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{section.icon}</span>
                  <span className="font-semibold text-slate-900">{section.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    section.questions.filter(q => q.confirmed).length === section.questions.length && section.questions.length > 0
                      ? 'bg-green-100 text-green-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {section.questions.filter(q => q.confirmed).length}/{section.questions.length} answered
                  </span>
                </div>
                {expandedQASections.has(section.id) ? (
                  <ChevronUp className="w-5 h-5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400" />
                )}
              </button>

              {/* Section Questions */}
              {expandedQASections.has(section.id) && (
                <div className="px-6 pb-6 space-y-4">
                  {section.questions.map((question) => (
                    <div
                      key={question.id}
                      className={`p-4 rounded-lg border ${
                        question.confirmed
                          ? 'bg-green-50 border-green-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4 mb-3">
                        <p className="text-sm font-medium text-slate-700 flex items-center gap-2">
                          <HelpCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          {question.question}
                        </p>
                        <button
                          onClick={() => {
                            const updatedSections = qaSections.map(s => {
                              if (s.id === section.id) {
                                return {
                                  ...s,
                                  questions: s.questions.filter(q => q.id !== question.id)
                                };
                              }
                              return s;
                            });
                            setQASections(updatedSections);
                          }}
                          className="text-slate-400 hover:text-red-500 transition-colors flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      
                      {editingQuestion === question.id ? (
                        <div className="space-y-3">
                          <textarea
                            value={question.answer}
                            onChange={(e) => {
                              const updatedSections = qaSections.map(s => {
                                if (s.id === section.id) {
                                  return {
                                    ...s,
                                    questions: s.questions.map(q =>
                                      q.id === question.id ? { ...q, answer: e.target.value } : q
                                    )
                                  };
                                }
                                return s;
                              });
                              setQASections(updatedSections);
                            }}
                            onFocus={() => {
                              if (kbDebounceRef.current) clearTimeout(kbDebounceRef.current);
                              kbDebounceRef.current = setTimeout(() => fetchKbSuggestions(question.question), 300);
                            }}
                            placeholder="Type your answer..."
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm"
                            rows={4}
                          />
                          {/* KB Auto-Suggestions */}
                          {editingQuestion === question.id && (kbSuggestions.length > 0 || loadingSuggestions) && (
                            <div className="mt-2 bg-purple-50 border border-purple-200 rounded-lg p-3">
                              <div className="flex items-center gap-2 mb-2">
                                <Library className="w-3.5 h-3.5 text-purple-600" />
                                <span className="text-xs font-semibold text-purple-700">Knowledge Bank Suggestions</span>
                                {loadingSuggestions && <Loader2 className="w-3 h-3 text-purple-500 animate-spin" />}
                              </div>
                              {kbSuggestions.map((kb) => (
                                <button
                                  key={kb.id}
                                  type="button"
                                  onClick={() => {
                                    const answer = kb.short_answer || kb.answer;
                                    const updatedSections = qaSections.map(s => {
                                      if (s.id === section.id) {
                                        return {
                                          ...s,
                                          questions: s.questions.map(q =>
                                            q.id === question.id ? { ...q, answer: (q.answer ? q.answer + '\n\n' : '') + answer } : q
                                          )
                                        };
                                      }
                                      return s;
                                    });
                                    setQASections(updatedSections);
                                  }}
                                  className="w-full text-left p-2 mb-1 last:mb-0 bg-white rounded-lg border border-purple-100 hover:border-purple-300 transition-colors group"
                                >
                                  <p className="text-xs font-medium text-purple-800 truncate">{kb.question}</p>
                                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{kb.short_answer || kb.answer}</p>
                                  <span className="text-[10px] text-purple-500 font-medium flex items-center gap-1 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Sparkles className="w-3 h-3" /> Click to use this answer
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const updatedSections = qaSections.map(s => {
                                  if (s.id === section.id) {
                                    return {
                                      ...s,
                                      questions: s.questions.map(q =>
                                        q.id === question.id ? { ...q, confirmed: true } : q
                                      )
                                    };
                                  }
                                  return s;
                                });
                                setQASections(updatedSections);
                                setEditingQuestion(null);
                              }}
                              className="flex items-center gap-1 px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700"
                            >
                              <Check className="w-4 h-4" />
                              Confirm Answer
                            </button>
                            <button
                              onClick={() => setEditingQuestion(null)}
                              className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm hover:bg-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-4">
                          {question.answer ? (
                            <p className="text-sm text-slate-600 flex-1 whitespace-pre-wrap">{question.answer}</p>
                          ) : (
                            <p className="text-sm text-slate-400 italic">No answer yet</p>
                          )}
                          <button
                            onClick={() => setEditingQuestion(question.id)}
                            className="flex items-center gap-1 px-3 py-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg text-sm transition-colors flex-shrink-0"
                          >
                            <Edit2 className="w-4 h-4" />
                            {question.answer ? 'Edit' : 'Answer'}
                          </button>
                        </div>
                      )}
                      
                      {question.confirmed && !editingQuestion && (
                        <div className="mt-3 flex items-center gap-1 text-green-600 text-xs">
                          <CheckCircle className="w-3 h-3" />
                          Confirmed
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Add Question to Section */}
                  {addingToSection === section.id ? (
                    <div className="p-4 bg-slate-50 rounded-lg border border-dashed border-slate-300">
                      <input
                        type="text"
                        placeholder="Type your question..."
                        value={newQuestionText}
                        onChange={(e) => setNewQuestionText(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm mb-3"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            if (newQuestionText.trim()) {
                              const updatedSections = qaSections.map(s => {
                                if (s.id === section.id) {
                                  return {
                                    ...s,
                                    questions: [...s.questions, {
                                      id: `custom-q-${Date.now()}`,
                                      question: newQuestionText.trim(),
                                      answer: '',
                                      confirmed: false
                                    }]
                                  };
                                }
                                return s;
                              });
                              setQASections(updatedSections);
                              setNewQuestionText('');
                              setAddingToSection(null);
                            }
                          }}
                          className="flex items-center gap-1 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
                        >
                          <Plus className="w-4 h-4" />
                          Add Question
                        </button>
                        <button
                          onClick={() => { setAddingToSection(null); setNewQuestionText(''); }}
                          className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm hover:bg-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAddingToSection(section.id)}
                      className="w-full p-3 border border-dashed border-slate-300 rounded-lg text-slate-500 hover:border-indigo-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-2 text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Add Question
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}

          {qaSections.length === 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-4">
                <HelpCircle className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-medium text-slate-700 mb-2">No Q&A sections yet</h3>
              <p className="text-slate-500 text-sm max-w-md mx-auto mb-4">
                Add sections and questions to document project requirements.
              </p>
              <button
                onClick={() => setShowAddSection(true)}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm"
              >
                Add First Section
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
