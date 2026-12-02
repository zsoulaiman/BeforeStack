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
  Plus,
  Loader2,
  Download,
  Eye
} from "lucide-react";

interface Architecture {
  id: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at: string;
}

interface Documentation {
  id: string;
  name: string;
  type: 'generated' | 'uploaded';
  source_architecture_id?: string;
  source_architecture_name?: string;
  created_at: string;
  content?: string;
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
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [architectures, setArchitectures] = useState<Architecture[]>([]);
  const [selectedArchitecture, setSelectedArchitecture] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedDoc, setGeneratedDoc] = useState<string | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const documentRef = useRef<HTMLDivElement>(null);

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

  // Load saved documentation when architecture is selected
  const handleSelectArchitecture = async (archId: string) => {
    setSelectedArchitecture(archId);
    setGeneratedDoc(null);
    
    if (!user?.email) return;
    
    setIsLoadingDoc(true);
    try {
      const res = await fetch(`/api/designer/documentations/${archId}?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const doc = await res.json();
        if (doc && doc.content) {
          // Clean any action tags from saved documentation
          setGeneratedDoc(cleanDianaResponse(doc.content));
        }
      }
    } catch (err) {
      console.error('Failed to load documentation:', err);
    } finally {
      setIsLoadingDoc(false);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      const projectId = localStorage.getItem('selectedProjectId');
      
      if (!projectId) {
        router.push('/enterprise-platform');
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
    
    const components = shapes
      .filter((s: any) => s.cloudIcon || s.type === 'cloud-icon')
      .map((s: any) => ({
        id: s.id,
        name: s.cloudIcon?.name || s.text || 'Unknown',
        category: s.cloudIcon?.category || 'General',
        provider: (s.cloudIcon?.provider || 'gcp').toUpperCase(),
      }));
    
    const compMap: Record<string, any> = {};
    components.forEach((c: any) => { compMap[c.id] = c; });
    
    const topology = connections
      .map((conn: any) => {
        const src = compMap[conn.from] || compMap[conn.source];
        const tgt = compMap[conn.to] || compMap[conn.target];
        if (!src || !tgt) return null;
        return { from: src.name, to: tgt.name, label: conn.label || conn.data?.label || '', style: typeof conn.style === 'string' ? conn.style : 'solid' };
      })
      .filter(Boolean);
    
    const byProvider: Record<string, any[]> = {};
    components.forEach((c: any) => { if (!byProvider[c.provider]) byProvider[c.provider] = []; byProvider[c.provider].push(c); });
    
    const byCategory: Record<string, any[]> = {};
    components.forEach((c: any) => { if (!byCategory[c.category]) byCategory[c.category] = []; byCategory[c.category].push(c); });
    
    const patterns: string[] = [];
    const compNames = components.map((c: any) => c.name.toLowerCase());
    if (compNames.some((n: string) => n.includes('load balancer') || n.includes('cdn'))) patterns.push('Edge/CDN layer');
    if (compNames.some((n: string) => n.includes('kubernetes') || n.includes('gke') || n.includes('ecs'))) patterns.push('Container orchestration');
    if (compNames.some((n: string) => n.includes('cloud run') || n.includes('lambda') || n.includes('functions'))) patterns.push('Serverless compute');
    if (compNames.some((n: string) => n.includes('pub/sub') || n.includes('pubsub') || n.includes('kafka'))) patterns.push('Event-driven architecture');
    if (compNames.some((n: string) => n.includes('bigquery') || n.includes('redshift') || n.includes('dataflow'))) patterns.push('Data analytics pipeline');
    if (Object.keys(byProvider).length > 1) patterns.push('Multi-cloud');
    
    return { components, topology, byProvider, byCategory, patterns };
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
      const archData = await archRes.json();
      
      // Run intelligent topology analysis
      const intel = analyzeArchitectureIntelligence(archData);
      
      const componentTable = intel.components
        .map((c: any) => `| ${c.name} | ${c.category} | ${c.provider} |`)
        .join('\n');
      
      const topologyMap = intel.topology
        .map((t: any) => `- ${t.from} → ${t.to}${t.label ? ` (${t.label})` : ''}${t.style === 'dashed' ? ' [async]' : ''}`)
        .join('\n');
      
      const providerSummary = Object.entries(intel.byProvider)
        .map(([provider, comps]) => `- **${provider}**: ${(comps as any[]).length} services (${(comps as any[]).map((c: any) => c.name).join(', ')})`)
        .join('\n');
      
      const categoryBreakdown = Object.entries(intel.byCategory)
        .map(([cat, comps]) => `- **${cat}**: ${(comps as any[]).map((c: any) => c.name).join(', ')}`)
        .join('\n');
      
      const detectedPatterns = intel.patterns.length > 0
        ? intel.patterns.map((p: string) => `- ${p}`).join('\n')
        : '- Standard cloud architecture';
      
      const prompt = `You are a senior cloud solutions architect generating enterprise-grade technical documentation.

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

=== DETECTED PATTERNS ===
${detectedPatterns}

CRITICAL INSTRUCTIONS:
1. Start DIRECTLY with "# ${arch?.name || 'Architecture'} - Technical Architecture Documentation" — NO greetings, NO preamble
2. Use the EXACT topology data above to describe real data flows between named components
3. Reference actual service names, not generic placeholders
4. For the cost section, provide realistic monthly cost ranges

REQUIRED SECTIONS:

# ${arch?.name || 'Architecture'} - Technical Architecture Documentation

## 1. Executive Summary
## 2. Architecture Overview
### 2.1 Component Inventory
| Service | Category | Provider | Purpose | Tier |
### 2.2 Architecture Topology
## 3. Component Deep-Dive
## 4. Data Flow & Integration Patterns
### 4.1 Synchronous Flows
### 4.2 Asynchronous Flows
## 5. Security Architecture
### 5.1 Identity & Access Management
### 5.2 Network Security
### 5.3 Data Protection
### 5.4 Security Risk Assessment
| Risk | Severity | Mitigation |
## 6. Scalability & High Availability
### 6.1 Horizontal Scaling Strategy
### 6.2 Failover & Disaster Recovery
### 6.3 SLA Targets
## 7. Cost Analysis
### 7.1 Service Cost Breakdown
| Service | Tier | Est. Monthly Cost | Notes |
### 7.2 Cost Optimization Recommendations
## 8. Compliance & Governance
## 9. Operational Runbook
### 9.1 Monitoring & Alerting
### 9.2 Incident Response

REMEMBER: Start with "# ${arch?.name || 'Architecture'}" — absolutely NO other text before it!`;

      // Call Diana/Claude to generate real documentation
      const chatRes = await fetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          conversation_id: `doc-gen-${Date.now()}`,
          user_email: user.email
        })
      });
      
      if (chatRes.ok) {
        const chatData = await chatRes.json();
        const rawDocumentation = chatData.response || chatData.message || 'Documentation generation failed';
        // Clean the response from Diana's action tags
        const documentation = cleanDianaResponse(rawDocumentation);
        setGeneratedDoc(documentation);
        
        // Save documentation to database
        await fetch('/api/designer/documentations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            architecture_id: Number.parseInt(selectedArchitecture),
            user_email: user.email,
            content: documentation
          })
        });
      } else {
        throw new Error('Failed to generate documentation from AI');
      }
    } catch (err) {
      console.error('Failed to generate documentation:', err);
      // Fallback to sample
      const arch = architectures.find(a => a.id === selectedArchitecture);
      const sampleDoc = generateSampleDocumentation(arch?.name || 'Architecture');
      setGeneratedDoc(sampleDoc);
    } finally {
      setIsGenerating(false);
    }
  };

  const generateSampleDocumentation = (archName: string) => {
    return `# ${archName} - Technical Documentation

## Overview
This document provides a comprehensive overview of the ${archName} architecture design.

## Architecture Components

### 1. Compute Layer
- **Virtual Machines**: Scalable compute instances for application workloads
- **Container Services**: Kubernetes clusters for microservices deployment
- **Serverless Functions**: Event-driven compute for lightweight operations

### 2. Data Layer
- **Primary Database**: Cloud SQL for transactional data
- **Data Warehouse**: BigQuery for analytics and reporting
- **Cache Layer**: Memorystore for high-performance caching

### 3. Networking
- **VPC Configuration**: Isolated network with private subnets
- **Load Balancing**: Global load balancer for traffic distribution
- **CDN**: Content delivery for static assets

### 4. Security
- **IAM Policies**: Role-based access control
- **Encryption**: Data encrypted at rest and in transit
- **Firewall Rules**: Strict ingress/egress policies

## Deployment Strategy
- Blue-green deployment for zero-downtime updates
- Infrastructure as Code using Terraform
- CI/CD pipeline with automated testing

## Monitoring & Observability
- Cloud Monitoring for metrics and alerts
- Cloud Logging for centralized log management
- Distributed tracing for request tracking

## Cost Optimization
- Auto-scaling based on demand
- Committed use discounts for predictable workloads
- Resource right-sizing recommendations

---
*Generated on ${new Date().toLocaleDateString()}*
`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="flex gap-6 h-[calc(100vh-120px)]">
      {/* Left Sidebar - Architecture Selector */}
      <div className="w-80 flex-shrink-0 flex flex-col">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Documentation</h1>
              <p className="text-xs text-slate-500">Generate from architecture</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 flex-1 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-medium text-slate-700">Select Architecture</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {architectures.length === 0 ? (
              <div className="text-center py-8">
                <PenTool className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No architectures</p>
                <button
                  onClick={() => router.push('/enterprise-platform/design-architecture/designer')}
                  className="mt-2 text-xs text-indigo-600 hover:underline"
                >
                  Create one →
                </button>
              </div>
            ) : (
              architectures.map((arch) => (
                <div
                  key={arch.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectArchitecture(arch.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSelectArchitecture(arch.id); } }}
                  className={`p-3 rounded-lg cursor-pointer transition-all ${
                    selectedArchitecture === arch.id
                      ? 'bg-indigo-50 border-2 border-indigo-500'
                      : 'bg-slate-50 border-2 border-transparent hover:border-indigo-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <PenTool className={`w-4 h-4 ${
                      selectedArchitecture === arch.id ? 'text-indigo-600' : 'text-slate-400'
                    }`} />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-slate-900 truncate">{arch.name}</h4>
                      <p className="text-xs text-slate-500">
                        {new Date(arch.updated_at || arch.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 border-t border-slate-200">
            <button
              onClick={handleGenerateDocumentation}
              disabled={!selectedArchitecture || isGenerating}
              className={`w-full py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                selectedArchitecture && !isGenerating
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Generate
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right Side - Document Preview (PDF-like) */}
      <div className="flex-1 bg-slate-200 rounded-xl p-6 overflow-hidden flex flex-col">
        {generatedDoc ? (
          <>
            {/* Document Header */}
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-700">Generated Documentation</h2>
              <div className="flex items-center gap-2">
                <button 
                  onClick={handlePreview}
                  className="px-3 py-1.5 text-sm bg-white text-slate-600 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                >
                  <Eye className="w-4 h-4" />
                  Preview
                </button>
                <button 
                  onClick={handleDownloadPDF}
                  className="px-3 py-1.5 text-sm bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Download PDF
                </button>
              </div>
            </div>
            
            {/* PDF-like Document - iSolution Style */}
            <div className="flex-1 overflow-y-auto">
              <div className="bg-white rounded-lg shadow-lg mx-auto max-w-4xl min-h-full relative">
                {/* Document Content */}
                <div className="px-12 py-8" ref={documentRef}>
                  <article className="proposal-doc max-w-none">
                    <ReactMarkdown 
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({children}) => (
                          <h1 className="text-2xl font-bold text-[#1E40AF] mb-6 pb-2 border-b-2 border-[#10B981]">
                            {children}
                          </h1>
                        ),
                        h2: ({children}) => (
                          <h2 className="text-xl font-bold text-[#1E40AF] mt-10 mb-4">
                            {children}
                          </h2>
                        ),
                        h3: ({children}) => (
                          <h3 className="text-lg font-semibold text-[#1E40AF] mt-6 mb-3">
                            {children}
                          </h3>
                        ),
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
          </>
        ) : isLoadingDoc ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="w-10 h-10 text-indigo-600 animate-spin mx-auto mb-4" />
              <p className="text-sm text-slate-500">Loading documentation...</p>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <div className="w-20 h-20 bg-slate-300 rounded-xl flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-slate-400" />
              </div>
              <h3 className="text-lg font-medium text-slate-600 mb-2">
                {selectedArchitecture ? 'No Documentation Yet' : 'No Documentation Generated'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md">
                {selectedArchitecture 
                  ? 'Click "Generate" to create documentation for this architecture.'
                  : 'Select an architecture from the left panel and click "Generate" to create documentation.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
