"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { 
  BookOpen,
  FileText,
  PenTool,
  Loader2,
  Download,
  Eye,
  Sparkles,
  ChevronRight,
  Clock,
  FileCode,
  Layers,
  Copy,
  Check,
  ListTree
} from "lucide-react";

interface Architecture {
  id: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

interface Shape {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  cloudIcon?: {
    name: string;
    category: string;
    provider: string;
    path: string;
  };
}

interface Connection {
  id: string;
  from: string;
  to: string;
  type?: string;
  style?: string;
  color?: string;
}

// Known mismatched icon filenames where the saved iconPath doesn't match the
// actual asset filename. Maps the basename WITHOUT .svg extension.
// Whenever a renderer encounters one of these saved paths it will rewrite to the actual file.
const GCP_ICON_FILENAME_ALIASES: Record<string, string> = {
  // saved key             -> actual file basename
  gke: 'google_kubernetes_engine',
  memorystore_redis: 'memorystore',
  vertex_ai: 'vertexai',
};

function resolveCloudIconPath(path: string | undefined | null): string {
  if (!path || typeof path !== 'string') return path || '';
  // Only patch GCP paths (others have their own provider-specific resolution upstream)
  const m = path.match(/^\/logo-cloud\/gcp_svg\/([^/]+)\.svg$/i);
  if (!m) return path;
  const basename = m[1].toLowerCase();
  const alias = GCP_ICON_FILENAME_ALIASES[basename];
  if (alias) return `/logo-cloud/gcp_svg/${alias}.svg`;
  return path;
}

// Transform ReactFlow shapes/connections from DB into the flat format used by this page
function normalizeShapes(raw: any[]): Shape[] {
  return (raw || []).map((s: any) => {
    // Already in flat format
    if (typeof s.x === 'number') {
      const flat = { ...(s as Shape) };
      if (flat.cloudIcon?.path) {
        flat.cloudIcon = { ...flat.cloudIcon, path: resolveCloudIconPath(flat.cloudIcon.path) };
      }
      return flat;
    }
    // ReactFlow format: position.x/y, data.label/iconPath/category/provider
    const pos = s.position || {};
    const data = s.data || {};
    return {
      id: s.id,
      type: s.type || 'unknown',
      x: pos.x ?? 0,
      y: pos.y ?? 0,
      width: s.width || data.width || 120,
      height: s.height || data.height || 120,
      text: data.label || s.text || '',
      cloudIcon: data.iconPath ? {
        name: data.label || '',
        category: data.category || 'General',
        provider: data.provider || 'gcp',
        path: resolveCloudIconPath(data.iconPath),
      } : (s.cloudIcon ? { ...s.cloudIcon, path: resolveCloudIconPath(s.cloudIcon?.path) } : s.cloudIcon),
    } as Shape;
  });
}

function normalizeConnections(raw: any[]): Connection[] {
  return (raw || []).map((c: any) => ({
    id: c.id,
    from: c.from || c.source || '',
    to: c.to || c.target || '',
    type: c.type || 'straight',
    style: typeof c.style === 'string' ? c.style : (c.animated || c.style?.strokeDasharray ? 'dashed' : 'solid'),
    color: c.color || (typeof c.style === 'object' ? c.style?.stroke : undefined) || c.markerEnd?.color || '#6366F1',
  } as Connection));
}

// Provider accent colors — mirrors the canvas DesignerServiceNode palette so
// the documentation diagram matches the real React Flow canvas.
const PROVIDER_ACCENT: Record<string, { border: string; bg: string }> = {
  aws: { border: '#FF9900', bg: '#FFF8F0' },
  azure: { border: '#0078D4', bg: '#F0F7FF' },
  gcp: { border: '#4285F4', bg: '#F0F4FF' },
};
function getProviderAccent(provider?: string): { border: string; bg: string } {
  return PROVIDER_ACCENT[(provider || 'gcp').toLowerCase()] ?? { border: '#4285F4', bg: '#F0F4FF' };
}

// Build an SVG path that matches the canvas edge type (straight/bezier/step/smoothstep).
function buildEdgePath(type: string | undefined, sx: number, sy: number, tx: number, ty: number): string {
  switch ((type || 'straight').toLowerCase()) {
    case 'bezier': {
      const my = sy + (ty - sy) / 2;
      return `M ${sx},${sy} C ${sx},${my} ${tx},${my} ${tx},${ty}`;
    }
    case 'step':
    case 'smoothstep': {
      const my = (sy + ty) / 2;
      return `M ${sx},${sy} L ${sx},${my} L ${tx},${my} L ${tx},${ty}`;
    }
    default:
      return `M ${sx},${sy} L ${tx},${ty}`;
  }
}

// Point where the line from a rectangle's center toward (towardX, towardY)
// crosses the rectangle border. Used so connections attach at node edges (like
// the canvas) instead of running under the boxes — which keeps arrowheads visible.
function rectBorderPoint(cx: number, cy: number, w: number, h: number, towardX: number, towardY: number) {
  const dx = towardX - cx;
  const dy = towardY - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const halfW = w / 2;
  const halfH = h / 2;
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
  const scale = Math.min(scaleX, scaleY);
  return { x: cx + dx * scale, y: cy + dy * scale };
}


// Function to clean Diana's response from action tags and conversational intro
function cleanDianaResponse(response: string): string {
  // Remove action tags like <action>{...}</action>
  let cleaned = response.replace(/<action[^>]*>.*?<\/action>/gs, '');
  
  // Remove thinking tags
  cleaned = cleaned.replace(/<thinking>.*?<\/thinking>/gs, '');
  
  // Remove any remaining XML-like tags that aren't markdown
  cleaned = cleaned.replace(/<\/?action[^>]*>/g, '');
  cleaned = cleaned.replace(/<\/?thinking[^>]*>/g, '');
  
  // Split into lines and process
  const lines = cleaned.split('\n');
  
  // Patterns that indicate conversational/preamble text to remove
  const conversationalPatterns = [
    /^(Excellent|Great|Perfect|Sure|Absolutely|Of course|Certainly|Wonderful|Fantastic)[!,.\s]/i,
    /^(Let me|Now let me|I'll|I will|I'd be happy|I would be happy|Here's|Here is|This is)/i,
    /^(Now let me|Let me now|First,? let me|Allow me)/i,
    /^(Now I'll|Now I will|I'm going to|I am going to)/i,
    /step by step/i,
    /^(Based on|Looking at|Analyzing)/i,
    /^(The following|Below is|What follows)/i,
    /fascinating|comprehensive documentation for your/i,
    /enterprise transformation/i,
    /let me connect these components/i,
    /show the data and traffic flow/i,
    /absolutely critical for/i,
  ];
  
  // Find where the actual documentation starts
  let startIndex = 0;
  let foundDocStart = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // Skip empty lines at start
    if (!line) continue;
    
    // Check if this line looks like documentation start
    // Documentation typically starts with: # Title, ## Section, 1. Section, **1. Section**
    const isDocStart = 
      /^#{1,3}\s+\S/.test(line) ||  // # Heading, ## Heading, ### Heading
      /^[\*_]{2}\d+\.\s/.test(line) ||  // **1. Section**
      /^\d+\.\s+(Executive|Introduction|Overview|Architecture|Summary)/i.test(line) ||  // 1. Executive Summary
      /^(Executive Summary|Architecture Overview|Introduction)/i.test(line);  // Direct section name
    
    // Check if it's conversational
    const isConversational = conversationalPatterns.some(pattern => pattern.test(line));
    
    if (isDocStart && !isConversational) {
      startIndex = i;
      foundDocStart = true;
      break;
    }
    
    // Also look for project name patterns that indicate doc start
    // e.g., "ELM-2: SAP to GCP Migration - Technical Architecture Documentation"
    if (/^[A-Z0-9][\w\-]+:.*Documentation$/i.test(line) ||
        /^[A-Z0-9][\w\-]+.*Technical Architecture/i.test(line) ||
        /^[A-Z][\w\s]+- Technical Architecture Documentation$/i.test(line)) {
      // Prepend with # to make it a proper heading
      lines[i] = '# ' + line;
      startIndex = i;
      foundDocStart = true;
      break;
    }
  }
  
  // If we found a document start, trim everything before it
  if (foundDocStart) {
    cleaned = lines.slice(startIndex).join('\n');
  } else {
    // Fallback: just remove lines that match conversational patterns
    const filteredLines = lines.filter(line => {
      const trimmed = line.trim();
      if (!trimmed) return true; // Keep empty lines
      return !conversationalPatterns.some(pattern => pattern.test(trimmed));
    });
    cleaned = filteredLines.join('\n');
  }
  
  // Ensure the document starts with a proper heading
  const trimmedCleaned = cleaned.trim();
  if (trimmedCleaned && !trimmedCleaned.startsWith('#')) {
    // Find first non-empty line and make it a heading if it looks like a title
    const firstLine = trimmedCleaned.split('\n')[0];
    if (firstLine && !firstLine.startsWith('-') && !firstLine.startsWith('*') && !firstLine.match(/^\d+\.\s/)) {
      cleaned = '# ' + cleaned.trim();
    }
  }
  
  // Clean up extra whitespace
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();
  
  return cleaned;
}

export default function DocumentationPage() {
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

  const [isLoading, setIsLoading] = useState(true);
  const [architectures, setArchitectures] = useState<Architecture[]>([]);
  const [selectedArchitecture, setSelectedArchitecture] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedDoc, setGeneratedDoc] = useState<string | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [archShapes, setArchShapes] = useState<Shape[]>([]);
  const [archConnections, setArchConnections] = useState<Connection[]>([]);
  const [showArchPreview, setShowArchPreview] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showToc, setShowToc] = useState(true);
  const [activeTocId, setActiveTocId] = useState<string | null>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Slugify heading text to create a consistent anchor ID
  const slugify = (text: string) =>
    text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').trim();

  // Copy markdown to clipboard
  const handleCopyMarkdown = () => {
    if (!generatedDoc) return;
    navigator.clipboard.writeText(generatedDoc).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Extract TOC headings from markdown with slugified IDs
  const tocItems: { id: string; level: number; text: string }[] = (generatedDoc || '').split('\n')
    .filter(line => /^#{1,3}\s/.test(line.trim()))
    .reduce<{ id: string; level: number; text: string }[]>((acc, line) => {
      const match = line.match(/^(#{1,3})\s+(.+)/);
      if (match && match[1] && match[2]) {
        const rawText = match[2].replace(/\*\*/g, '').replace(/[*_`]/g, '').trim();
        const slug = slugify(rawText);
        // Ensure unique IDs if duplicates exist
        const existing = acc.filter(t => t.id.startsWith(slug)).length;
        acc.push({ id: existing > 0 ? `${slug}-${existing}` : slug, level: match[1].length, text: rawText });
      }
      return acc;
    }, []);

  // Scroll to a TOC heading
  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el && scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      const elTop = el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      container.scrollTo({ top: elTop - 24, behavior: 'smooth' });
      setActiveTocId(id);
    }
  };

  // Scroll-spy: track which heading is currently visible
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || tocItems.length === 0) return;
    const handleScroll = () => {
      const containerTop = container.getBoundingClientRect().top;
      let current: string | null = null;
      for (const item of tocItems) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top - containerTop <= 80) current = item.id;
        }
      }
      if (current) setActiveTocId(current);
    };
    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [tocItems]);

  // Preview - opens document in new tab
  const handlePreview = () => {
    if (!generatedDoc) return;
    
    const arch = architectures.find(a => a.id === selectedArchitecture);
    const title = arch?.name || 'Documentation';
    
    // Create HTML content with styling
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${title} - Documentation</title>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 900px; margin: 0 auto; padding: 40px 20px; line-height: 1.6; color: #334155; }
          h1 { color: #1E40AF; border-bottom: 2px solid #10B981; padding-bottom: 8px; }
          h2 { color: #1E40AF; margin-top: 32px; }
          h3 { color: #1E40AF; }
          table { width: 100%; border-collapse: collapse; margin: 16px 0; }
          th { background: linear-gradient(to right, #1E40AF, #3B82F6); color: white; padding: 12px; text-align: left; }
          td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
          tr:nth-child(even) { background: #f8fafc; }
          code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 14px; }
          pre { background: #1e293b; color: #e2e8f0; padding: 16px; border-radius: 8px; overflow-x: auto; }
          blockquote { border-left: 4px solid #10B981; padding-left: 16px; margin: 16px 0; background: #ecfdf5; padding: 12px 16px; border-radius: 0 8px 8px 0; }
          ul, ol { padding-left: 24px; }
          li { margin: 8px 0; }
          @media print { body { padding: 20px; } }
        </style>
      </head>
      <body>
        ${documentRef.current?.innerHTML || ''}
      </body>
      </html>
    `;
    
    const newWindow = window.open('', '_blank');
    if (newWindow) {
      newWindow.document.write(htmlContent);
      newWindow.document.close();
    }
  };

  // Download PDF using browser print
  const handleDownloadPDF = () => {
    if (!generatedDoc) return;
    
    const arch = architectures.find(a => a.id === selectedArchitecture);
    const title = arch?.name || 'Documentation';
    
    // Create printable HTML
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${title} - Documentation</title>
        <meta charset="utf-8">
        <style>
          @page { margin: 20mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 100%; margin: 0; padding: 0; line-height: 1.6; color: #334155; font-size: 12pt; }
          h1 { color: #1E40AF; border-bottom: 2px solid #10B981; padding-bottom: 8px; font-size: 20pt; }
          h2 { color: #1E40AF; margin-top: 24px; font-size: 16pt; }
          h3 { color: #1E40AF; font-size: 14pt; }
          table { width: 100%; border-collapse: collapse; margin: 12px 0; page-break-inside: avoid; }
          th { background: #1E40AF; color: white; padding: 8px; text-align: left; font-size: 11pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          td { padding: 8px; border-bottom: 1px solid #e2e8f0; font-size: 11pt; }
          tr:nth-child(even) { background: #f8fafc; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          code { background: #f1f5f9; padding: 2px 4px; border-radius: 3px; font-size: 10pt; }
          pre { background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 10pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          blockquote { border-left: 3px solid #10B981; padding-left: 12px; margin: 12px 0; background: #ecfdf5; padding: 8px 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          ul, ol { padding-left: 20px; }
          li { margin: 4px 0; }
        </style>
      </head>
      <body>
        ${documentRef.current?.innerHTML || ''}
      </body>
      </html>
    `;
    
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(htmlContent);
      printWindow.document.close();
      
      // Wait for content to load then trigger print
      printWindow.onload = () => {
        setTimeout(() => {
          printWindow.print();
        }, 250);
      };
    }
  };

  // Load saved documentation and architecture data when architecture is selected
  const handleSelectArchitecture = async (archId: string) => {
    setSelectedArchitecture(archId);
    setGeneratedDoc(null);
    setArchShapes([]);
    setArchConnections([]);
    
    if (!user?.email) return;
    
    setIsLoadingDoc(true);
    try {
      // Load documentation
      const docRes = await fetch(`/api/designer/documentations/${archId}?user_email=${encodeURIComponent(user.email)}`);
      if (docRes.ok) {
        const doc = await docRes.json();
        if (doc && doc.content) {
          setGeneratedDoc(cleanDianaResponse(doc.content));
        }
      }
      
      // Load architecture data (shapes and connections)
      const archRes = await fetch(`/api/designer/architectures/${archId}?user_email=${encodeURIComponent(user.email)}`);
      if (archRes.ok) {
        const archData = await archRes.json();
        setArchShapes(normalizeShapes(archData.shapes));
        setArchConnections(normalizeConnections(archData.connections));
      }
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setIsLoadingDoc(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      const projectId = localStorage.getItem('selectedProjectId');
      
      if (!projectId) {
        setIsLoading(false);
        return;
      }
      
      if (!user?.email) {
        return;
      }
      
      try {
        // Fetch saved architectures from designer API (project_id required by backend)
        const archUrl = projectId
          ? `/api/designer/architectures?user_email=${encodeURIComponent(user.email)}&project_id=${encodeURIComponent(projectId)}`
          : `/api/designer/architectures?user_email=${encodeURIComponent(user.email)}`;
        const archRes = await fetch(archUrl);
        if (archRes.ok) {
          const archData = await archRes.json();
          setArchitectures(archData);
        }
        
      } catch (err) {
        console.error('Failed to fetch data:', err);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchData();
  }, [router, user?.email]);

  // Smart topology analyzer - extracts rich intelligence from architecture data
  const analyzeArchitectureIntelligence = (archData: any) => {
    const shapes = archData.shapes || [];
    const connections = archData.connections || [];
    
    // Extract ALL components - cloud-icon shapes AND any other named shapes
    const components = shapes
      .filter((s: any) => {
        // Include cloud-icon shapes
        if (s.cloudIcon || s.type === 'cloud-icon') return true;
        // Include any shape that has meaningful text/name
        if (s.text && s.text.trim()) return true;
        return false;
      })
      .map((s: any) => ({
        id: s.id,
        name: s.cloudIcon?.name || s.text || 'Unknown',
        category: s.cloudIcon?.category || s.type || 'General',
        provider: s.cloudIcon?.provider ? (s.cloudIcon.provider).toUpperCase() : 'Custom',
        compliance: s.cloudIcon?.compliance || [],
        costTier: s.cloudIcon?.costTier || 'standard',
        shapeType: s.type || 'unknown',
      }));
    
    // Build component lookup map
    const compMap: Record<string, any> = {};
    components.forEach((c: any) => { compMap[c.id] = c; });
    
    // Also index ALL shapes by id for connection lookup
    const allShapeMap: Record<string, any> = {};
    shapes.forEach((s: any) => { allShapeMap[s.id] = s; });
    
    // Map connections to named topology - handle from/to AND source/target formats
    const topology = connections
      .map((conn: any) => {
        const srcId = conn.from || conn.source;
        const tgtId = conn.to || conn.target;
        const src = compMap[srcId] || (allShapeMap[srcId] ? { name: allShapeMap[srcId].text || allShapeMap[srcId].cloudIcon?.name || srcId } : null);
        const tgt = compMap[tgtId] || (allShapeMap[tgtId] ? { name: allShapeMap[tgtId].text || allShapeMap[tgtId].cloudIcon?.name || tgtId } : null);
        if (!src || !tgt) return null;
        return {
          from: src.name,
          to: tgt.name,
          type: conn.type || 'arrow',
          label: conn.label || conn.data?.label || '',
          style: typeof conn.style === 'string' ? conn.style : (conn.style?.strokeDasharray ? 'dashed' : 'solid'),
        };
      })
      .filter(Boolean);
    
    // Group by provider
    const byProvider: Record<string, any[]> = {};
    components.forEach((c: any) => {
      const p = c.provider;
      if (!byProvider[p]) byProvider[p] = [];
      byProvider[p].push(c);
    });
    
    // Group by category
    const byCategory: Record<string, any[]> = {};
    components.forEach((c: any) => {
      const cat = c.category;
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(c);
    });
    
    // Detect architectural patterns
    const patterns: string[] = [];
    const categoryNames = Object.keys(byCategory).map(c => c.toLowerCase());
    const compNames = components.map((c: any) => c.name.toLowerCase());
    
    if (compNames.some((n: string) => n.includes('load balancer') || n.includes('cdn') || n.includes('cloud armor')))
      patterns.push('Edge/CDN layer with traffic management');
    if (compNames.some((n: string) => n.includes('kubernetes') || n.includes('gke') || n.includes('ecs') || n.includes('aks')))
      patterns.push('Container orchestration (Kubernetes)');
    if (compNames.some((n: string) => n.includes('cloud run') || n.includes('lambda') || n.includes('functions')))
      patterns.push('Serverless compute');
    if (compNames.some((n: string) => n.includes('pub/sub') || n.includes('pubsub') || n.includes('kafka') || n.includes('event')))
      patterns.push('Event-driven / message queue architecture');
    if (compNames.some((n: string) => n.includes('bigquery') || n.includes('redshift') || n.includes('dataflow')))
      patterns.push('Data analytics / warehouse pipeline');
    if (compNames.some((n: string) => n.includes('vertex') || n.includes('sagemaker') || n.includes('ai') || n.includes('ml')))
      patterns.push('AI/ML inference or training pipeline');
    if (Object.keys(byProvider).length > 1)
      patterns.push('Multi-cloud architecture');
    if (compNames.some((n: string) => n.includes('vpc') || n.includes('firewall') || n.includes('iam')))
      patterns.push('Network security boundaries (VPC/IAM)');
    if (compNames.some((n: string) => n.includes('memorystore') || n.includes('redis') || n.includes('elasticache')))
      patterns.push('Caching layer for performance');
    if (compNames.some((n: string) => n.includes('monitoring') || n.includes('logging') || n.includes('trace')))
      patterns.push('Observability stack (monitoring/logging)');
    
    // Detect data flow direction (ingress → processing → storage)
    const layers: string[] = [];
    if (categoryNames.some(c => c.includes('network'))) layers.push('Networking/Edge');
    if (categoryNames.some(c => c.includes('compute') || c.includes('serverless') || c.includes('container'))) layers.push('Compute/Processing');
    if (categoryNames.some(c => c.includes('database') || c.includes('storage'))) layers.push('Data Persistence');
    if (categoryNames.some(c => c.includes('analytics') || c.includes('ai'))) layers.push('Analytics/Intelligence');
    if (categoryNames.some(c => c.includes('security'))) layers.push('Security/Identity');
    if (categoryNames.some(c => c.includes('operations') || c.includes('monitoring'))) layers.push('Operations/Observability');
    
    return { components, topology, byProvider, byCategory, patterns, layers };
  };

  const generateFallbackDocumentation = (archName: string, shapes: Shape[], connections: Connection[]) => {
    const intel = analyzeArchitectureIntelligence({ shapes, connections });
    const components = intel.components;
    const topology = intel.topology;
    const byProvider = intel.byProvider as Record<string, any[]>;
    const byCategory = intel.byCategory as Record<string, any[]>;
    const patterns = intel.patterns;
    const layers = intel.layers;

    const componentRows = components
      .map((c: any) => `| ${c.name} | ${c.category} | ${c.provider} | Core service | Standard |`)
      .join('\n');

    const connRows = topology
      .map((t: any) => `- **${t.from}** → **${t.to}**${t.label ? ` (${t.label})` : ''}${t.style === 'dashed' ? ' [async]' : ' [sync]'}`)
      .join('\n');

    const providerSummary = Object.entries(byProvider)
      .map(([p, comps]) => `- **${p}**: ${comps.length} services (${comps.map((c: any) => c.name).join(', ')})`)
      .join('\n');

    const categorySummary = Object.entries(byCategory)
      .map(([cat, comps]) => `- **${cat}**: ${comps.map((c: any) => c.name).join(', ')}`)
      .join('\n');

    const providerCount = Object.keys(byProvider).length;
    const primaryProvider = Object.entries(byProvider).sort((a, b) => (b[1] as any[]).length - (a[1] as any[]).length)[0]?.[0] || 'Cloud';
    const layerFlow = layers.length > 0 ? layers.join(' → ') : 'Single-tier';
    const detectedPatterns = patterns.length > 0 ? patterns.map((p: string) => `- ${p}`).join('\n') : '- Standard cloud architecture';

    const componentDeepDives = components.map((c: any) => `### ${c.name}
- **Category**: ${c.category}
- **Provider**: ${c.provider}
- **Purpose**: Core ${c.category.toLowerCase()} service handling ${c.category.toLowerCase()} workloads
- **Recommended Tier**: Production-grade with auto-scaling enabled
- **Dependencies**: ${topology.filter((t: any) => t.from === c.name || t.to === c.name).map((t: any) => t.from === c.name ? t.to : t.from).join(', ') || 'None detected'}
- **Failure Impact**: ${topology.filter((t: any) => t.from === c.name).length > 2 ? 'HIGH — multiple downstream dependencies' : topology.filter((t: any) => t.from === c.name).length > 0 ? 'MEDIUM — has downstream consumers' : 'LOW — leaf service'}
- **Scaling**: Horizontal auto-scaling recommended based on CPU/memory utilization
`).join('\n');

    const riskRows = [
      components.length > 5 ? `| Architecture Complexity | Multiple components (${components.length}) increase integration risk | Medium | Thorough integration testing |` : null,
      providerCount > 1 ? `| Multi-Cloud Complexity | ${providerCount} providers increase operational overhead | Medium | Unified monitoring & IaC |` : null,
      `| Vendor Lock-in | Dependency on ${primaryProvider} managed services | Low | Abstract with service interfaces |`,
      `| Data Consistency | Distributed data across ${Object.keys(byCategory).filter(c => c.toLowerCase().includes('database') || c.toLowerCase().includes('storage')).length || 1} storage services | Medium | Implement saga/event sourcing patterns |`,
      `| Scalability Bottleneck | Single points of failure in topology | Medium | Add redundancy and load balancing |`,
      `| Security Exposure | ${components.length} services require IAM configuration | High | Least-privilege IAM policies |`,
    ].filter(Boolean).join('\n');

    return `# ${archName} - Technical Architecture Documentation

## 1. Executive Summary

This document provides comprehensive technical documentation for the **${archName}** architecture. The solution comprises **${components.length} cloud services** across **${providerCount} cloud provider(s)** with **${topology.length} integration connections**, designed to deliver a scalable, production-ready cloud platform.

The architecture follows a **${layerFlow}** layered approach, leveraging managed cloud services to minimize operational overhead while maximizing scalability and reliability. Key architectural patterns detected include: ${patterns.join(', ') || 'standard cloud patterns'}.

This documentation covers component inventory, integration topology, security considerations, cost analysis, and implementation guidance for the presales and delivery teams.

## 2. Architecture Overview

### 2.1 Architecture Layers
**Data Flow**: ${layerFlow}

The architecture is organized into ${layers.length || 1} logical layer(s), with data flowing through ${topology.length} defined integration paths between components.

### 2.2 Provider Distribution
${providerSummary || '- Single provider architecture'}

### 2.3 Category Breakdown
${categorySummary || '- General services'}

### 2.4 Detected Patterns
${detectedPatterns}

## 3. Component Inventory

| Service | Category | Provider | Role | Tier |
|---------|----------|----------|------|------|
${componentRows || '| No components | - | - | - | - |'}

## 4. Connection Topology & Data Flow

${connRows || 'No connections mapped.'}

**Total Integration Points**: ${topology.length}
**Synchronous Flows**: ${topology.filter((t: any) => t.style !== 'dashed').length}
**Asynchronous Flows**: ${topology.filter((t: any) => t.style === 'dashed').length}

## 5. Component Deep-Dive

${componentDeepDives || 'No components to analyze.'}

## 6. Security Architecture

### 6.1 Identity & Access Management
- Each service should have a dedicated service account with least-privilege permissions
- Use IAM roles scoped to specific resources rather than project-level access
- Implement workload identity for ${primaryProvider} services

### 6.2 Network Security
- Deploy services within a VPC with private subnets
- Use private endpoints for all service-to-service communication
- Implement Cloud Armor / WAF for internet-facing endpoints
- Enable VPC Flow Logs for network monitoring

### 6.3 Data Protection
- Enable encryption at rest for all storage and database services
- Use TLS 1.3 for all data in transit
- Implement key rotation policies via Cloud KMS / Key Vault

## 7. Risk Assessment

| Risk | Description | Severity | Mitigation |
|------|------------|----------|------------|
${riskRows}

## 8. Cost Analysis

### 8.1 Service Cost Estimates
| Service | Category | Est. Monthly (Low) | Est. Monthly (High) |
|---------|----------|--------------------|--------------------|
${components.map((c: any) => `| ${c.name} | ${c.category} | Varies by tier | Varies by usage |`).join('\n')}

### 8.2 Cost Optimization Recommendations
- Use committed use discounts (1-3 year) for stable workloads
- Implement auto-scaling to match demand and reduce idle costs
- Use preemptible/spot instances for non-critical batch workloads
- Review and right-size instances quarterly based on utilization data

## 9. Implementation Roadmap

### Phase 1: Foundation (Weeks 1-2)
- Set up ${primaryProvider} project/account structure, IAM, and networking
- Configure VPC, subnets, firewall rules, and DNS
- Establish CI/CD pipeline and Infrastructure-as-Code (Terraform)

### Phase 2: Core Services (Weeks 3-5)
- Deploy ${components.slice(0, Math.ceil(components.length / 2)).map((c: any) => c.name).join(', ')}
- Configure service-to-service authentication and networking
- Implement data layer with encryption and backup policies

### Phase 3: Integration & Testing (Weeks 6-7)
- ${components.length > Math.ceil(components.length / 2) ? `Deploy remaining services: ${components.slice(Math.ceil(components.length / 2)).map((c: any) => c.name).join(', ')}` : 'Complete service deployment'}
- Integration testing across all ${topology.length} connection paths
- Security audit and penetration testing

### Phase 4: Go-Live (Weeks 8-9)
- Production cutover and traffic migration
- Monitoring, alerting, and runbook setup
- Performance tuning and optimization

## 10. Team Requirements

| Role | Count | Key Skills |
|------|-------|-----------|
| Cloud Architect | 1 | ${primaryProvider}, networking, security |
| Backend Engineer | ${Math.max(2, Math.ceil(components.length / 3))} | Microservices, API design, ${primaryProvider} services |
| DevOps Engineer | 1 | Terraform, CI/CD, Kubernetes |
| QA Engineer | 1 | Integration testing, load testing |
| Project Manager | 1 | Agile, cloud migrations |

## 11. Operational Runbook

### 11.1 Monitoring
- Set up dashboards for each of the ${components.length} services
- Configure alerts for latency > P95 thresholds, error rates > 1%, and CPU > 80%
- Implement distributed tracing across all service connections

### 11.2 Backup & Recovery
- Automated daily backups for all data services
- RPO: 1 hour | RTO: 4 hours (recommended targets)
- Regular disaster recovery drills quarterly

---
*Generated on ${new Date().toLocaleDateString()} | ${components.length} components | ${topology.length} connections | ${providerCount} provider(s)*

> **Note**: This documentation was generated from architecture analysis. Click **Regenerate with Latest Data** for AI-enhanced documentation with deeper insights, specific SKU recommendations, and detailed cost breakdowns.
`;
  };

  const handleGenerateDocumentation = async () => {
    if (!selectedArchitecture || !user?.email) return;
    
    setIsGenerating(true);
    try {
      const arch = architectures.find(a => a.id === selectedArchitecture);
      
      // First, fetch the full architecture data with shapes
      const archRes = await fetch(`/api/designer/architectures/${selectedArchitecture}?user_email=${encodeURIComponent(user.email)}`);
      if (!archRes.ok) {
        throw new Error('Failed to fetch architecture data');
      }
      const archDataRaw = await archRes.json();
      // Normalize ReactFlow format to flat format before analysis
      const archData = {
        ...archDataRaw,
        shapes: normalizeShapes(archDataRaw.shapes),
        connections: normalizeConnections(archDataRaw.connections),
      };
      
      // Also update local state so diagram refreshes
      setArchShapes(archData.shapes);
      setArchConnections(archData.connections);

      // INSTANT: Show fallback documentation immediately so user doesn't wait
      const fallbackDoc = generateFallbackDocumentation(arch?.name || 'Architecture', archData.shapes, archData.connections);
      setGeneratedDoc(fallbackDoc);
      setIsGenerating(false); // User can already read & interact
      
      // Run intelligent topology analysis
      const intel = analyzeArchitectureIntelligence(archData);
      
      // Build rich component inventory with provider tags
      const componentTable = intel.components
        .map((c: any) => `| ${c.name} | ${c.category} | ${c.provider} |`)
        .join('\n');
      
      // Build topology map (A → B connections)
      const topologyMap = intel.topology
        .map((t: any) => `- ${t.from} → ${t.to}${t.label ? ` (${t.label})` : ''}${t.style === 'dashed' ? ' [async]' : ''}`)
        .join('\n');
      
      // Provider summary
      const providerSummary = Object.entries(intel.byProvider)
        .map(([provider, comps]) => `- **${provider}**: ${(comps as any[]).length} services (${(comps as any[]).map((c: any) => c.name).join(', ')})`)
        .join('\n');
      
      // Category breakdown
      const categoryBreakdown = Object.entries(intel.byCategory)
        .map(([cat, comps]) => `- **${cat}**: ${(comps as any[]).map((c: any) => c.name).join(', ')}`)
        .join('\n');
      
      // Detected patterns
      const detectedPatterns = intel.patterns.length > 0
        ? intel.patterns.map((p: string) => `- ${p}`).join('\n')
        : '- Standard cloud architecture';
      
      // Detected layers
      const architectureLayers = intel.layers.length > 0
        ? intel.layers.join(' → ')
        : 'Single-tier';
      
      const prompt = `You are a senior cloud solutions architect and presales consultant generating enterprise-grade technical documentation for a client-facing proposal. Analyze the following architecture deeply and produce comprehensive, professional documentation that a presales team can use directly.

ARCHITECTURE: "${arch?.name || 'Architecture'}"

=== COMPONENT INVENTORY (${intel.components.length} services) ===
| Service | Category | Provider |
|---------|----------|----------|
${componentTable || '| No components | - | - |'}

=== CONNECTION TOPOLOGY (${intel.topology.length} connections) ===
${topologyMap || 'No connections mapped'}

=== PROVIDER DISTRIBUTION ===
${providerSummary || '- No providers detected'}

=== CATEGORY BREAKDOWN ===
${categoryBreakdown || '- No categories'}

=== DETECTED ARCHITECTURAL PATTERNS ===
${detectedPatterns}

=== ARCHITECTURE LAYERS ===
${architectureLayers}

CRITICAL INSTRUCTIONS:
1. Start DIRECTLY with "# ${arch?.name || 'Architecture'} - Technical Architecture Documentation" — NO greetings, NO preamble, NO conversational text
2. Use the EXACT component names and topology data above — do NOT invent or add services that are not listed
3. Reference actual service names from the inventory, not generic placeholders
4. For each service, provide specific GCP/AWS/Azure configuration recommendations
5. Provide realistic monthly cost ranges based on the actual services listed
6. Be thorough — this document should be 3000+ words and client-ready

REQUIRED SECTIONS (generate ALL of them with rich detail):

# ${arch?.name || 'Architecture'} - Technical Architecture Documentation

## 1. Executive Summary
[3 paragraphs: what this architecture solves, business value it delivers, key technical differentiators. Reference detected patterns: ${intel.patterns.slice(0, 3).join(', ') || 'standard cloud'}. Mention the ${intel.components.length} services across ${Object.keys(intel.byProvider).length} provider(s).]

## 2. Architecture Overview
[Describe the ${architectureLayers} layer flow in detail. Explain how all ${intel.components.length} components collaborate. Include a text-based architecture diagram showing the data flow.]

### 2.1 Component Inventory
| Service | Category | Provider | Purpose | Recommended SKU/Tier |
|---------|----------|----------|---------|---------------------|
[List ALL ${intel.components.length} components with detailed purpose and specific recommended tier]

### 2.2 Architecture Topology & Data Flow
[Use the connection data to describe EXACT data flow paths. For each connection, explain what data flows, the protocol, and whether it's sync or async]

## 3. Component Deep-Dive
[For EACH of the ${intel.components.length} components create a subsection with: purpose, recommended configuration (instance type, region, replicas), scaling characteristics, dependencies on other components in this architecture, failure impact analysis, and best practices]

## 4. Data Flow & Integration Patterns
### 4.1 Request Lifecycle
[Map the complete end-to-end request path through the architecture using actual component names]
### 4.2 Synchronous Flows
[Detail request-response paths between components]
### 4.3 Asynchronous Flows
[Event-driven / message queue paths if applicable]
### 4.4 Data Pipeline
[ETL / analytics flows if applicable]

## 5. Security Architecture
### 5.1 Identity & Access Management
[IAM roles, service accounts, least-privilege recommendations specific to these services]
### 5.2 Network Security
[VPC design, firewall rules, private endpoints for each service]
### 5.3 Data Protection
[Encryption at rest and in transit for each data-handling component]
### 5.4 Security Risk Assessment
| Risk | Affected Components | Severity | Likelihood | Mitigation Strategy |
|------|-------------------|----------|------------|-------------------|
[At least 5 specific risks based on the actual architecture]

## 6. Scalability & Performance Engineering
### 6.1 Horizontal Scaling Strategy
[Auto-scaling policies for each compute component]
### 6.2 Performance Targets
| Component | Max Latency | Throughput Target | Scaling Trigger |
|-----------|------------|------------------|----------------|
### 6.3 Failover & Disaster Recovery
[Multi-zone/multi-region strategy for each component]
### 6.4 SLA Targets
| Component | Target Uptime | RPO | RTO |
|-----------|---------------|-----|-----|

## 7. Cost Analysis
### 7.1 Service Cost Breakdown
| Service | SKU/Tier | Est. Monthly Cost (Low) | Est. Monthly Cost (High) | Notes |
|---------|----------|------------------------|-------------------------|-------|
[Realistic cost estimates for EACH service — use actual GCP/AWS pricing tiers]
### 7.2 Total Cost Summary
[Sum up low/high monthly and annual estimates]
### 7.3 Cost Optimization Recommendations
[At least 3 specific recommendations: committed use discounts, spot instances, right-sizing, storage tiering]

## 8. Implementation Roadmap
### 8.1 Phase 1: Foundation (Weeks 1-2)
[Infrastructure setup, networking, IAM]
### 8.2 Phase 2: Core Services (Weeks 3-6)
[Deploy primary compute and data services]
### 8.3 Phase 3: Integration & Testing (Weeks 7-8)
[Connect services, load testing, security audit]
### 8.4 Phase 4: Go-Live & Optimization (Weeks 9-10)
[Production cutover, monitoring setup, performance tuning]

## 9. Team & Skills Requirements
| Role | Count | Key Skills | Phase |
|------|-------|-----------|-------|
[Specific team composition needed to implement this architecture]

### 9.1 Effort Estimation
| Phase | Duration | Team Size | Total Person-Days |
|-------|----------|-----------|------------------|

## 10. Risk Assessment & Mitigation
| Risk | Impact | Probability | Mitigation | Owner |
|------|--------|------------|------------|-------|
[At least 5 delivery risks specific to this architecture]

## 11. Compliance & Governance
### 11.1 Data Residency
### 11.2 Regulatory Compliance (GDPR, SOC2, ISO 27001)
### 11.3 Audit & Logging Strategy

## 12. Operational Runbook
### 12.1 Monitoring & Alerting
[Specific metrics and alert thresholds for each component]
### 12.2 Incident Response Procedures
### 12.3 Backup & Recovery Procedures
### 12.4 Maintenance Windows

## 13. Decision Log
| Decision | Rationale | Alternatives Considered | Date |
|----------|-----------|----------------------|------|
[Key architecture decisions and why these specific services were chosen over alternatives]

REMEMBER: Start with "# ${arch?.name || 'Architecture'}" — absolutely NO other text before it! Use ONLY the services listed in the component inventory. Do NOT invent services that aren't in the architecture.`;

      // Background AI upgrade: fetch AI-enhanced doc with 60s timeout
      // User already sees fallback doc — this silently upgrades if AI responds
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 60000);

      fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: prompt,
          conversation_id: Math.floor(Math.random() * 900000) + 100000,
          user_email: user.email
        })
      })
        .then(async (chatRes) => {
          clearTimeout(timeout);
          if (!chatRes.ok) return;
          const chatData = await chatRes.json();
          const rawDocumentation = chatData.response || chatData.message || '';
          if (!rawDocumentation || rawDocumentation.length < 200) return;
          const documentation = cleanDianaResponse(rawDocumentation);
          setGeneratedDoc(documentation);

          // Save documentation to database
          fetch('/api/designer/documentations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              architecture_id: Number.parseInt(selectedArchitecture!),
              user_email: user!.email,
              content: documentation
            })
          }).catch(() => {});

          // Save to GCS
          try {
            const projectId = localStorage.getItem('selectedProjectId');
            if (projectId) {
              const projectRes = await fetch(`/api/projects/${projectId}?user_email=${encodeURIComponent(user!.email)}`);
              if (projectRes.ok) {
                const projectData = await projectRes.json();
                const orgRes = await fetch(`/api/organizations/${projectData.organization_id}?user_email=${encodeURIComponent(user!.email)}`);
                if (orgRes.ok) {
                  const orgData = await orgRes.json();
                  const docBlob = new Blob([documentation], { type: 'text/markdown' });
                  const docFile = new File([docBlob], `${arch?.name || 'architecture'}_documentation.md`, { type: 'text/markdown' });
                  const formData = new FormData();
                  formData.append('file', docFile);
                  formData.append('user_email', user!.email);
                  formData.append('org_name', orgData.name);
                  formData.append('project_name', projectData.name);
                  formData.append('type', 'file');
                  await fetch('/api/storage/upload', { method: 'POST', body: formData });
                }
              }
            }
          } catch {}
        })
        .catch(() => {
          clearTimeout(timeout);
          // AI failed/timed out — user already has fallback doc, no action needed
        });

    } catch (err) {
      console.error('Failed to generate documentation:', err);
      // Fallback: generate doc from actual architecture data (no fake services)
      const arch = architectures.find(a => a.id === selectedArchitecture);
      const fbDoc = generateFallbackDocumentation(arch?.name || 'Architecture', archShapes, archConnections);
      setGeneratedDoc(fbDoc);
    } finally {
      setIsGenerating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg">
            <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
          <p className="text-slate-500 text-sm">Loading documentation...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-6 h-[calc(100vh-120px)]">
      {/* Left Sidebar - Architecture Selector */}
      <div className="w-[320px] flex-shrink-0 flex flex-col gap-4">
        {/* Header Card */}
        <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-5 shadow-lg">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <BookOpen className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Documentation</h1>
              <p className="text-amber-100 text-sm">AI-powered generation</p>
            </div>
          </div>
        </div>

        {/* Architecture List Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/60 flex-1 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-700">Select Architecture</h3>
              </div>
              <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                {architectures.length} saved
              </span>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-3">
            {architectures.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <PenTool className="w-8 h-8 text-slate-300" />
                </div>
                <p className="text-sm font-medium text-slate-600 mb-1">No architectures yet</p>
                <p className="text-xs text-slate-400 mb-4">Create your first architecture to generate docs</p>
                <button
                  onClick={() => router.push('/design-architecture/designer')}
                  className="text-sm text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1 mx-auto"
                >
                  Create Architecture
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {architectures.map((arch) => {
                  const isSelected = selectedArchitecture === arch.id;
                  return (
                    <div
                      key={arch.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectArchitecture(arch.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSelectArchitecture(arch.id); } }}
                      className={`group p-4 rounded-xl cursor-pointer transition-all duration-200 ${
                        isSelected
                          ? 'bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-400 shadow-sm'
                          : 'bg-slate-50 border-2 border-transparent hover:border-amber-200 hover:bg-amber-50/50'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                          isSelected 
                            ? 'bg-amber-500 text-white' 
                            : 'bg-white text-slate-400 group-hover:bg-amber-100 group-hover:text-amber-500'
                        }`}>
                          <FileCode className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className={`text-sm font-semibold truncate transition-colors ${
                            isSelected ? 'text-amber-700' : 'text-slate-700'
                          }`}>
                            {arch.name}
                          </h4>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <p className="text-xs text-slate-400">
                              {new Date(arch.updated_at || arch.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Architecture Intelligence Stats */}
          {selectedArchitecture && (archShapes.length > 0 || archConnections.length > 0) && (
            <div className="px-4 py-3 border-t border-slate-100 bg-gradient-to-b from-amber-50/50 to-white">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Architecture Intelligence</p>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="bg-white rounded-lg p-2 border border-slate-100">
                  <p className="text-lg font-bold text-amber-600">{archShapes.length}</p>
                  <p className="text-[10px] text-slate-500">Components</p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-slate-100">
                  <p className="text-lg font-bold text-blue-600">{archConnections.length}</p>
                  <p className="text-[10px] text-slate-500">Connections</p>
                </div>
              </div>
              {/* Detected providers */}
              <div className="flex flex-wrap gap-1 mb-2">
                {[...new Set(archShapes
                  .filter(s => s.cloudIcon?.provider)
                  .map(s => (s.cloudIcon?.provider || 'gcp').toUpperCase())
                )].map(provider => (
                  <span key={provider} className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    provider === 'GCP' ? 'bg-blue-100 text-blue-700' :
                    provider === 'AWS' ? 'bg-orange-100 text-orange-700' :
                    provider === 'AZURE' ? 'bg-sky-100 text-sky-700' :
                    'bg-slate-100 text-slate-600'
                  }`}>
                    {provider}
                  </span>
                ))}
              </div>
              {/* Category breakdown */}
              <div className="space-y-1">
                {Object.entries(
                  archShapes
                    .filter(s => s.cloudIcon?.category || s.text)
                    .reduce((acc: Record<string, number>, s) => {
                      const cat = s.cloudIcon?.category || s.type || 'General';
                      acc[cat] = (acc[cat] || 0) + 1;
                      return acc;
                    }, {})
                ).slice(0, 4).map(([cat, count]) => (
                  <div key={cat} className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-600 truncate">{cat}</span>
                    <span className="text-[10px] font-semibold text-slate-500">{count as number}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Generate Button */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/30">
            <button
              onClick={handleGenerateDocumentation}
              disabled={!selectedArchitecture || isGenerating}
              className={`w-full py-3 rounded-xl text-sm font-semibold transition-all duration-200 flex items-center justify-center gap-2 ${
                selectedArchitecture && !isGenerating
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600 shadow-md hover:shadow-lg transform hover:-translate-y-0.5'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating with AI...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate Documentation
                </>
              )}
            </button>
            {generatedDoc && selectedArchitecture && (
              <button
                onClick={handleGenerateDocumentation}
                disabled={isGenerating}
                className="w-full mt-2 py-2 rounded-lg text-xs font-medium text-amber-600 hover:bg-amber-50 transition-colors flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3 h-3" />
                Regenerate with Latest Data
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Side - Document Preview */}
      <div className="flex-1 bg-gradient-to-br from-slate-100 to-slate-200 rounded-2xl overflow-hidden flex flex-col shadow-inner">
        {generatedDoc ? (
          <>
            {/* Document Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-white/60 backdrop-blur-sm border-b border-slate-200/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-green-400 to-emerald-500 rounded-xl flex items-center justify-center shadow-sm">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Generated Documentation</h2>
                  <p className="text-xs text-slate-500">Ready to download or preview</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setShowToc(!showToc)}
                  className={`px-3 py-2 text-sm rounded-xl transition-all flex items-center gap-2 shadow-sm border ${
                    showToc ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="Toggle Table of Contents"
                >
                  <ListTree className="w-4 h-4" />
                </button>
                <button 
                  onClick={handleCopyMarkdown}
                  className="px-3 py-2 text-sm bg-white text-slate-600 hover:bg-slate-50 rounded-xl transition-all flex items-center gap-2 shadow-sm border border-slate-200 hover:border-slate-300"
                >
                  {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied!' : 'Copy MD'}
                </button>
                <button 
                  onClick={handlePreview}
                  className="px-4 py-2 text-sm bg-white text-slate-600 hover:bg-slate-50 rounded-xl transition-all flex items-center gap-2 shadow-sm border border-slate-200 hover:border-slate-300"
                >
                  <Eye className="w-4 h-4" />
                  Preview
                </button>
                <button 
                  onClick={handleDownloadPDF}
                  className="px-4 py-2 text-sm bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600 rounded-xl transition-all flex items-center gap-2 shadow-md hover:shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  Download PDF
                </button>
              </div>
            </div>
            
            {/* PDF-like Document with optional TOC */}
            <div className="flex-1 overflow-y-auto p-6" ref={scrollContainerRef}>
              <div className="flex gap-4 mx-auto max-w-6xl">
                {/* TOC Sidebar */}
                {showToc && tocItems.length > 0 && (
                  <div className="w-56 flex-shrink-0 sticky top-0 self-start">
                    <div className="bg-white rounded-xl border border-slate-200/60 shadow-sm p-4 max-h-[calc(100vh-280px)] overflow-y-auto">
                      <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <ListTree className="w-3.5 h-3.5" />
                        Contents
                      </h4>
                      <nav className="space-y-0.5">
                        {tocItems.map((item) => {
                          const isActive = activeTocId === item.id;
                          return (
                            <button
                              key={item.id}
                              onClick={() => scrollToHeading(item.id)}
                              className={`block w-full text-left text-xs py-1.5 px-2 rounded-md transition-all truncate ${
                                isActive
                                  ? 'bg-amber-50 text-amber-700 font-semibold'
                                  : item.level === 1 ? 'font-semibold text-slate-800 hover:text-amber-600 hover:bg-amber-50/50' :
                                    item.level === 2 ? 'pl-4 text-slate-600 hover:text-amber-600 hover:bg-amber-50/50' :
                                    'pl-7 text-slate-400 hover:text-amber-600 hover:bg-amber-50/50'
                              }`}
                              title={item.text}
                            >
                              {item.text}
                            </button>
                          );
                        })}
                      </nav>
                    </div>
                  </div>
                )}

                {/* Document */}
                <div className="flex-1 bg-white rounded-xl shadow-xl min-h-full relative border border-slate-200/60">
                {/* Document Content */}
                <div className="px-12 py-10" ref={documentRef}>
                  <article className="proposal-doc max-w-none">
                    {/* Architecture Diagram Section */}
                    {(archShapes.length > 0 || archConnections.length > 0) && (
                      <div className="mb-10">
                        <div className="flex items-center justify-between mb-4">
                          <h2 className="text-xl font-bold text-[#1E40AF]">Architecture Diagram</h2>
                          <button
                            onClick={() => setShowArchPreview(!showArchPreview)}
                            className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
                          >
                            {showArchPreview ? 'Hide' : 'Show'} Diagram
                          </button>
                        </div>
                        {showArchPreview && (
                          <div 
                            ref={canvasRef}
                            className="relative bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl border border-slate-200 overflow-hidden"
                            style={{ height: '400px' }}
                          >
                            {/* Mini Canvas Preview */}
                            <svg 
                              className="w-full h-full"
                              viewBox={(() => {
                                if (archShapes.length === 0) return "0 0 800 400";
                                const minX = Math.min(...archShapes.map(s => s.x)) - 50;
                                const minY = Math.min(...archShapes.map(s => s.y)) - 50;
                                const maxX = Math.max(...archShapes.map(s => s.x + (s.width || 100))) + 50;
                                const maxY = Math.max(...archShapes.map(s => s.y + (s.height || 100))) + 50;
                                return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
                              })()}
                              preserveAspectRatio="xMidYMid meet"
                            >
                              {/* Per-edge arrow markers (one per connection so the */}
                              {/* arrowhead color matches its line, like the canvas) */}
                              <defs>
                                {archConnections.map((conn) => (
                                  <marker
                                    key={`m-${conn.id}`}
                                    id={`arrow-${conn.id}`}
                                    markerWidth="12"
                                    markerHeight="12"
                                    refX="9"
                                    refY="3.5"
                                    orient="auto"
                                    markerUnits="userSpaceOnUse"
                                  >
                                    <polygon points="0 0, 10 3.5, 0 7" fill={conn.color || '#6366F1'} />
                                  </marker>
                                ))}
                              </defs>

                              {/* Connections — match canvas edge type, color and dash */}
                              {archConnections.map((conn) => {
                                const fromId = conn.from || (conn as any).source;
                                const toId = conn.to || (conn as any).target;
                                const fromShape = archShapes.find(s => s.id === fromId);
                                const toShape = archShapes.find(s => s.id === toId);
                                if (!fromShape || !toShape) return null;

                                const fw = fromShape.width || 100;
                                const fh = fromShape.height || 100;
                                const tw = toShape.width || 100;
                                const th = toShape.height || 100;
                                const fromCx = fromShape.x + fw / 2;
                                const fromCy = fromShape.y + fh / 2;
                                const toCx = toShape.x + tw / 2;
                                const toCy = toShape.y + th / 2;
                                // Attach at the node borders (like the canvas) so the line
                                // doesn't run under the boxes and the arrowhead stays visible.
                                const start = rectBorderPoint(fromCx, fromCy, fw, fh, toCx, toCy);
                                const rawEnd = rectBorderPoint(toCx, toCy, tw, th, fromCx, fromCy);
                                // Pull the arrow tip a few px outside the target border so the
                                // arrowhead sits in the gap and isn't covered by the node.
                                const len = Math.hypot(rawEnd.x - toCx, rawEnd.y - toCy) || 1;
                                const end = {
                                  x: rawEnd.x + ((rawEnd.x - toCx) / len) * 4,
                                  y: rawEnd.y + ((rawEnd.y - toCy) / len) * 4,
                                };
                                const stroke = conn.color || '#6366F1';

                                return (
                                  <path
                                    key={conn.id}
                                    d={buildEdgePath(conn.type, start.x, start.y, end.x, end.y)}
                                    fill="none"
                                    stroke={stroke}
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeDasharray={conn.style === 'dashed' ? '6,5' : undefined}
                                    markerEnd={`url(#arrow-${conn.id})`}
                                  />
                                );
                              })}

                              {/* Shapes — match canvas service card (provider accent + tint) */}
                              {archShapes.map((shape) => {
                                const w = shape.width || 100;
                                const h = shape.height || 100;
                                const label = shape.cloudIcon?.name || shape.text || '';
                                const hasIcon = shape.cloudIcon?.path;
                                const accent = getProviderAccent(shape.cloudIcon?.provider);
                                const iconBox = Math.min(w, h) * 0.42;
                                const displayLabel = label.length > 18 ? label.substring(0, 18) + '...' : label;
                                return (
                                  <g key={shape.id} transform={`translate(${shape.x}, ${shape.y})`}>
                                    <rect
                                      width={w}
                                      height={h}
                                      rx="16"
                                      fill={hasIcon ? accent.bg : '#ffffff'}
                                      stroke={hasIcon ? accent.border : '#cbd5e1'}
                                      strokeWidth="1.5"
                                      filter="drop-shadow(0 2px 6px rgba(0,0,0,0.08))"
                                    />
                                    {hasIcon && (
                                      <rect width={w} height="3.5" rx="1.5" fill={accent.border} />
                                    )}
                                    {hasIcon ? (
                                      <>
                                        <image
                                          href={shape.cloudIcon!.path}
                                          x={(w - iconBox) / 2}
                                          y={h * 0.18}
                                          width={iconBox}
                                          height={iconBox}
                                          preserveAspectRatio="xMidYMid meet"
                                        />
                                        <text x={w / 2} y={h - 14} textAnchor="middle" fontSize="11" fill="#1f2937" fontWeight="600">
                                          {displayLabel}
                                        </text>
                                      </>
                                    ) : (
                                      <text x={w / 2} y={h / 2 + 4} textAnchor="middle" fontSize="12" fill="#475569" fontWeight="500">
                                        {displayLabel}
                                      </text>
                                    )}
                                  </g>
                                );
                              })}
                            </svg>
                            
                            {/* Component count badge */}
                            <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-lg shadow-sm border border-slate-200 text-xs text-slate-600">
                              <span className="font-semibold text-amber-600">{archShapes.length}</span> components • 
                              <span className="font-semibold text-blue-600 ml-1">{archConnections.length}</span> connections
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    
                    <ReactMarkdown 
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({children}) => {
                          const text = typeof children === 'string' ? children : (Array.isArray(children) ? children.map(c => typeof c === 'string' ? c : '').join('') : '');
                          const id = slugify(String(text || ''));
                          const existingIds = documentRef.current?.querySelectorAll(`[id^="${id}"]`);
                          const finalId = existingIds && existingIds.length > 0 && !documentRef.current?.querySelector(`#${CSS.escape(id)}`) ? `${id}-${existingIds.length}` : id;
                          return (
                            <h1 id={finalId} className="text-2xl font-bold text-[#1E40AF] mb-6 pb-2 border-b-2 border-[#10B981] scroll-mt-6">
                              {children}
                            </h1>
                          );
                        },
                        h2: ({children}) => {
                          const text = typeof children === 'string' ? children : (Array.isArray(children) ? children.map(c => typeof c === 'string' ? c : '').join('') : '');
                          const id = slugify(String(text || ''));
                          return (
                            <h2 id={id} className="text-xl font-bold text-[#1E40AF] mt-10 mb-4 scroll-mt-6">
                              {children}
                            </h2>
                          );
                        },
                        h3: ({children}) => {
                          const text = typeof children === 'string' ? children : (Array.isArray(children) ? children.map(c => typeof c === 'string' ? c : '').join('') : '');
                          const id = slugify(String(text || ''));
                          return (
                            <h3 id={id} className="text-lg font-semibold text-[#1E40AF] mt-6 mb-3 scroll-mt-6">
                              {children}
                            </h3>
                          );
                        },
                        p: ({children}) => (
                          <p className="text-slate-700 leading-relaxed mb-4 text-justify">
                            {children}
                          </p>
                        ),
                        ul: ({children}) => (
                          <ul className="list-disc list-outside ml-6 mb-4 space-y-2 text-slate-700">
                            {children}
                          </ul>
                        ),
                        ol: ({children}) => (
                          <ol className="list-decimal list-outside ml-6 mb-4 space-y-2 text-slate-700">
                            {children}
                          </ol>
                        ),
                        li: ({children}) => (
                          <li className="text-slate-700 leading-relaxed pl-2">
                            {children}
                          </li>
                        ),
                        strong: ({children}) => (
                          <strong className="font-semibold text-slate-900">{children}</strong>
                        ),
                        table: ({children}) => (
                          <div className="my-6 overflow-x-auto rounded-lg border border-slate-200 shadow-sm">
                            <table className="w-full border-collapse">
                              {children}
                            </table>
                          </div>
                        ),
                        thead: ({children}) => (
                          <thead className="bg-gradient-to-r from-[#1E40AF] to-[#3B82F6]">
                            {children}
                          </thead>
                        ),
                        th: ({children}) => (
                          <th className="px-4 py-3 text-left text-sm font-semibold text-white border-r border-blue-400 last:border-r-0">
                            {children}
                          </th>
                        ),
                        td: ({children}) => (
                          <td className="px-4 py-3 text-sm text-slate-700 border-b border-slate-200 border-r border-slate-100 last:border-r-0">
                            {children}
                          </td>
                        ),
                        tr: ({children, ...props}) => {
                          const isHeader = (props as any).node?.parentNode?.tagName === 'thead';
                          return (
                            <tr className={isHeader ? '' : 'even:bg-slate-50 hover:bg-blue-50/50 transition-colors'}>
                              {children}
                            </tr>
                          );
                        },
                        blockquote: ({children}) => (
                          <blockquote className="border-l-4 border-[#10B981] pl-4 py-2 my-4 bg-emerald-50 rounded-r-lg italic text-slate-600">
                            {children}
                          </blockquote>
                        ),
                        code: ({children, className}) => {
                          const isInline = !className;
                          return isInline ? (
                            <code className="bg-slate-100 px-1.5 py-0.5 rounded text-sm font-mono text-slate-800">
                              {children}
                            </code>
                          ) : (
                            <code className="block bg-slate-900 text-slate-100 p-4 rounded-lg text-sm font-mono overflow-x-auto">
                              {children}
                            </code>
                          );
                        },
                        hr: () => (
                          <hr className="my-8 border-t-2 border-slate-200" />
                        ),
                      }}
                    >
                      {generatedDoc}
                    </ReactMarkdown>
                  </article>
                </div>
              </div>
              </div>
            </div>
          </>
        ) : isLoadingDoc ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-amber-100 to-orange-100 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
                <Loader2 className="w-10 h-10 text-amber-500 animate-spin" />
              </div>
              <p className="text-sm font-medium text-slate-600">Loading documentation...</p>
              <p className="text-xs text-slate-400 mt-1">Please wait a moment</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="text-center max-w-md">
              {/* Decorative illustration */}
              <div className="relative mb-6">
                <div className="w-24 h-24 bg-gradient-to-br from-amber-100 to-orange-100 rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                  <FileText className="w-12 h-12 text-amber-400" />
                </div>
                <div className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-500 rounded-lg flex items-center justify-center shadow-md transform rotate-12">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-slate-700 mb-2">
                {selectedArchitecture ? 'Ready to Generate' : 'No Documentation Yet'}
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed mb-6">
                {selectedArchitecture 
                  ? 'Click the "Generate Documentation" button to create comprehensive technical documentation for your architecture using AI.'
                  : 'Select an architecture from the left panel to get started. Our AI will analyze your design and create detailed documentation.'}
              </p>
              
              {/* Feature highlights */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-white/60 rounded-xl">
                  <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center mx-auto mb-2">
                    <BookOpen className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className="text-xs text-slate-600 font-medium">Comprehensive</p>
                </div>
                <div className="p-3 bg-white/60 rounded-xl">
                  <div className="w-8 h-8 bg-green-100 rounded-lg flex items-center justify-center mx-auto mb-2">
                    <FileCode className="w-4 h-4 text-green-600" />
                  </div>
                  <p className="text-xs text-slate-600 font-medium">Technical</p>
                </div>
                <div className="p-3 bg-white/60 rounded-xl">
                  <div className="w-8 h-8 bg-purple-100 rounded-lg flex items-center justify-center mx-auto mb-2">
                    <Download className="w-4 h-4 text-purple-600" />
                  </div>
                  <p className="text-xs text-slate-600 font-medium">Exportable</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
