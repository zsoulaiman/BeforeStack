"use client";
import { useState, useRef, useEffect, Suspense, useCallback } from "react";
import { useSearchParams, usePathname } from "next/navigation";
import { 
  Send, 
  Loader2, 
  Cloud, 
  StopCircle,
  FileText,
  Mic,
  MicOff,
  Image as ImageIcon,
  Paperclip,
  X,
  Sparkles,
  Building2,
  DollarSign,
  Target,
  Lightbulb,
  Users,
  History,
  ChevronDown
} from "lucide-react";
import axios from "axios";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useArchitectureBuilder } from "@/hooks/useArchitectureBuilder";
import { motion, AnimatePresence } from "framer-motion";
import { htmlToMarkdown, htmlHasRichStructure } from "@/lib/htmlToMarkdown";
import { useDianaContext, type Message as DianaMessage, type ArchitectureSnapshot } from "@/app/context/DianaContext";
import ArchitecturePreviewCard from "@/components/Chat/ArchitecturePreviewCard";
import { useRouter } from "next/navigation";
import { detectOpsIntent } from "@/lib/agents/opsIntent";
import { streamOpsRun, type OpsRunState } from "@/lib/agents/opsRun";
import { createDesignRun, recordDesignAction, finalizeDesignRun, type DesignRunState } from "@/lib/agents/designRun";
import OpsTraceCard from "@/components/Diana/OpsTraceCard";
import DesignTraceCard from "@/components/Diana/DesignTraceCard";

// Dynamically import Enhanced Architecture Canvas with Learning Panel
const EnhancedArchitectureCanvas = dynamic(
  () => import("@/components/Architecture/EnhancedArchitectureCanvas"),
  { ssr: false }
);

// When running through Docker/nginx, use relative URLs (nginx proxies to backend)
// When running in dev mode (npm run dev), use localhost:8000 directly
const API_BASE_URL = typeof window !== 'undefined' && window.location.port === '3000'
  ? 'http://localhost:8000' // Development: npm run dev on port 3000
  : ''; // Production/Docker: use relative URLs (nginx proxies)

// Diana Modes Configuration
type DianaMode = 'general' | 'proposal' | 'architecture' | 'finops' | 'sales';

interface DianaModeConfig {
  id: DianaMode;
  name: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  description: string;
  systemPrompt: string;
  quickActions: string[];
}

const DIANA_MODES: DianaModeConfig[] = [
  {
    id: 'general',
    name: 'General',
    icon: <Sparkles className="w-4 h-4" />,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    description: 'General cloud consulting assistance',
    systemPrompt: 'You are Casper, a helpful cloud solutions architect assistant.',
    quickActions: ['Design an architecture', 'Explain a service', 'Best practices']
  },
  {
    id: 'proposal',
    name: 'Proposal',
    icon: <FileText className="w-4 h-4" />,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    description: 'Document generation & compliance',
    systemPrompt: 'You are Casper in Proposal Mode. Focus on generating professional proposals, checking compliance requirements, and ensuring all necessary sections are included.',
    quickActions: ['Generate proposal', 'Check compliance', 'Add executive summary']
  },
  {
    id: 'architecture',
    name: 'Architecture',
    icon: <Building2 className="w-4 h-4" />,
    color: 'text-amber-600',
    bgColor: 'bg-amber-100',
    description: 'Technical design & optimization',
    systemPrompt: 'You are Casper in Architecture Mode. Focus on technical cloud architecture design, best practices, scalability patterns, and cost optimization.',
    quickActions: ['Design microservices', 'Optimize costs', 'Security review']
  },
  {
    id: 'finops',
    name: 'FinOps',
    icon: <DollarSign className="w-4 h-4" />,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: 'Cost analysis & ROI projections',
    systemPrompt: 'You are Casper in FinOps Mode. Focus on cost analysis, TCO calculations, ROI projections, and financial optimization strategies.',
    quickActions: ['Calculate TCO', 'ROI projection', 'Cost comparison']
  },
  {
    id: 'sales',
    name: 'Sales',
    icon: <Target className="w-4 h-4" />,
    color: 'text-rose-600',
    bgColor: 'bg-rose-100',
    description: 'Competitive analysis & positioning',
    systemPrompt: 'You are Casper in Sales Mode. Focus on competitive analysis, value proposition, objection handling, and sales positioning strategies.',
    quickActions: ['Competitive analysis', 'Handle objections', 'Value proposition']
  }
];

// Attachment types
interface Attachment {
  id: string;
  type: 'pdf' | 'image' | 'document';
  name: string;
  size: number;
  content?: string;
  preview?: string;
  status?: 'processing' | 'ready' | 'error';
  error?: string;
  // Image attachments (vision): downscaled data URL for preview + the raw
  // base64 payload and media type sent to Claude's vision API.
  dataUrl?: string;
  base64?: string;
  mediaType?: string;
}

// Conversation type for sidebar list
interface Conversation {
  id: string;
  session_id: string;
  title: string;
  preview?: string;
}

// Context types for deal/client awareness
interface DealContext {
  clientName?: string;
  industry?: string;
  dealValue?: number;
  stage?: string;
  previousProposals?: string[];
}

// Project type from localStorage
interface Project {
  id: string;
  name: string;
  clientName: string;
  provider: 'gcp' | 'aws' | 'azure';
  purpose: string;
  description: string;
  architects: string;
  createdAt: string;
  serviceAccountLoaded: boolean;
}

// Loading component for Suspense
function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
    </div>
  );
}

type Message = DianaMessage;
type TokenUsage = NonNullable<Message['token_usage']>;

// Saved architecture type
interface SavedArchitecture {
  id: string;
  name: string;
  nodes: any[];
  edges: any[];
  timestamp: string;
}

// Architecture snapshot type imported from DianaContext for persistence across tab switches

function PreSalesBotContent() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  
  // Detect platform from URL path
  const platform = pathname?.includes('/enterprise-platform') ? 'enterprise_platform' : 'custom_platform';
  
  // Use DianaContext for caching state across tab switches
  const dianaCtx = useDianaContext();
  const { 
    state: dianaState,
    setMessages,
    setShowCanvas,
    setDianaConversationHistory,
    setDianaContext,
    setIsGatheringRequirements,
    setSessionId: setDianaSessionId,
    setNodes: setDianaNodes,
    setEdges: setDianaEdges,
    setClusters: setDianaClusters,
    setArchitectureSnapshots,
    setConversationId: setDianaConversationId
  } = dianaCtx;
  
  // Use cached state from context
  const messages = dianaState.messages;
  const showCanvas = dianaState.showCanvas;
  const dianaConversationHistory = dianaState.dianaConversationHistory;
  const dianaContext = dianaState.dianaContext;
  const isGatheringRequirements = dianaState.isGatheringRequirements;
  const architectureSnapshots = dianaState.architectureSnapshots;
  
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Resizable split: width (%) of the left chat panel vs. the right canvas.
  const [chatWidthPct, setChatWidthPct] = useState(42);
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  // Inline cloud-ops runs, keyed by the assistant message timestamp so they
  // survive re-renders and never collide across turns.
  const [opsRuns, setOpsRuns] = useState<Record<string, OpsRunState>>({});
  // Inline architecture-design build traces, keyed by the assistant message timestamp.
  const [designRuns, setDesignRuns] = useState<Record<string, DesignRunState>>({});
  const opsAbortRef = useRef<AbortController | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(dianaState.sessionId);
  const [forceWebSearch, setForceWebSearch] = useState(false);
  const [userEmail, setUserEmail] = useState<string>(() => {
    try {
      if (typeof window !== 'undefined') {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          const parsed = JSON.parse(storedUser);
          const email = parsed?.email;
          if (typeof email === 'string' && email.trim()) return email;
        }
      }
    } catch {}
    return 'anonymous@example.com';
  });
  // currentConversationId now synced with context for persistence
  const [currentConversationId, setCurrentConversationIdLocal] = useState<number | null>(dianaState.conversationId);
  
  // Sync conversationId to context when it changes
  const setCurrentConversationId = useCallback((id: number | null) => {
    setCurrentConversationIdLocal(id);
    setDianaConversationId(id);
  }, [setDianaConversationId]);

  const messagesRef = useRef<Message[]>(messages as Message[]);
  const assistantMessageIndexRef = useRef<number>(-1);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const shouldStopRef = useRef(false);

  // Enhanced Diana features
  const [currentMode, setCurrentMode] = useState<DianaMode>('general');
  const [showModeSelector, setShowModeSelector] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragCounterRef = useRef(0);
  const [isRecording, setIsRecording] = useState(false);
  const [dealContext, setDealContext] = useState<DealContext | null>(null);
  const [showContextPanel, setShowContextPanel] = useState(false);
  const [proactiveSuggestions, setProactiveSuggestions] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  
  // Project context from platform
  const [currentProject, setCurrentProject] = useState<Project | null>(null);

  const getSelectedProjectId = useCallback(() => {
    try {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      return projectIdStr ? Number.parseInt(projectIdStr, 10) : null;
    } catch {
      return null;
    }
  }, []);

  const refreshCurrentProject = useCallback(async () => {
    const projectId = getSelectedProjectId();
    if (!projectId) {
      setCurrentProject(null);
      return;
    }

    try {
      const storedUser = localStorage.getItem('user');
      const storedEmail = storedUser ? JSON.parse(storedUser).email : null;
      if (!storedEmail) return;

      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(storedEmail)}&platform=${platform}`);
      if (res.ok) {
        const project = await res.json();
        setCurrentProject(project);
      }
    } catch (e) {
      console.error('Failed to load project context:', e);
    }
  }, [getSelectedProjectId, platform]);

  // Architecture history state
  const [savedArchitectures, setSavedArchitectures] = useState<SavedArchitecture[]>([]);
  const [showArchitectureHistory, setShowArchitectureHistory] = useState(false);
  const [currentArchitectureId, setCurrentArchitectureId] = useState<string | null>(null);
  const architectureHistoryRef = useRef<HTMLDivElement>(null);
  
  // Architecture snapshots now come from DianaContext (persisted across tab switches)

  // GraphRAG + World Model panel state
  const [showGraphRAGPanel, setShowGraphRAGPanel] = useState(false);

  // Diana conversation context now comes from DianaContext (cached across tabs)
  // dianaConversationHistory, dianaContext, isGatheringRequirements are from context above

  // Conversation list state (used by platform sidebar dropdown)
  const [conversations, setConversations] = useState<Conversation[]>([]);

  // Voice input state
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceInterimText, setVoiceInterimText] = useState('');
  const voiceRecognitionRef = useRef<any>(null);
  const voiceSilenceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Architecture builder hook
  const {
    nodes,
    edges,
    clusters,
    processStreamChunk,
    reset: resetArchitecture,
    loadArchitecture: loadArchitectureFromState
  } = useArchitectureBuilder();

  // Ref to track latest nodes/edges for snapshot capture (avoids stale closure)
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const sawArchitectureActionsInResponseRef = useRef(false);

  useEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [nodes, edges]);

  const createArchitectureSnapshotForMessage = useCallback((messageIndex: number, attempt = 0) => {
    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    if (currentNodes.length === 0) {
      if (attempt < 8) {
        setTimeout(() => createArchitectureSnapshotForMessage(messageIndex, attempt + 1), 250);
      }
      return;
    }

    const snapshotId = `arch_${Date.now()}`;
    const convId = currentConversationId;
    setArchitectureSnapshots(prev => {
      const snapshotName = `Architecture v${prev.length + 1}`;
      return [
        ...prev,
        {
          id: snapshotId,
          name: snapshotName,
          nodes: [...currentNodes],
          edges: [...currentEdges],
          timestamp: new Date().toISOString(),
          messageIndex,
          conversationId: convId
        }
      ];
    });
  }, [currentConversationId]);

  // Sync architecture state to DianaContext for caching across tab switches
  useEffect(() => {
    if (nodes.length > 0 || edges.length > 0) {
      setDianaNodes(nodes);
      setDianaEdges(edges);
      setDianaClusters(clusters);
    }
  }, [nodes, edges, clusters, setDianaNodes, setDianaEdges, setDianaClusters]);

  // Restore architecture from context on mount if context has data but hook doesn't
  useEffect(() => {
    if (dianaState.nodes.length > 0 && nodes.length === 0) {
      loadArchitectureFromState(dianaState.nodes, dianaState.edges);
      setShowCanvas(true);
    }
  }, []); // Only run once on mount

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Restore the saved split width once on mount.
  useEffect(() => {
    try {
      const saved = localStorage.getItem('diana_chat_width_pct');
      if (saved) {
        const v = parseFloat(saved);
        if (!Number.isNaN(v) && v >= 25 && v <= 75) setChatWidthPct(v);
      }
    } catch {}
  }, []);

  // Drag the divider between the chat panel and the canvas to resize them.
  const startDividerDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    setIsDraggingDivider(true);
    let latest = chatWidthPct;
    const onMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      latest = Math.min(75, Math.max(25, pct));
      setChatWidthPct(latest);
    };
    const onUp = () => {
      setIsDraggingDivider(false);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      try { localStorage.setItem('diana_chat_width_pct', String(latest)); } catch {}
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
  }, [chatWidthPct]);

  // Load architecture from backend (defined early so it can be used by loadSessionFromId)
  const loadArchitectureForSession = useCallback(async (sessionIdToLoad: string) => {
    try {
      console.log(`[LOAD ARCH] Loading for session=${sessionIdToLoad}, platform=${platform}`);
      const response = await axios.get(`${API_BASE_URL}/architecture/${sessionIdToLoad}?platform=${platform}`);
      console.log(`[LOAD ARCH] Response:`, response.data);
      const arch = response.data?.architecture || response.data;
      if (arch?.nodes && Array.isArray(arch.nodes) && arch.nodes.length > 0) {
        console.log(`[LOAD ARCH] ✅ Loading ${arch.nodes.length} nodes, ${arch.edges?.length || 0} edges`);
        loadArchitectureFromState(arch.nodes, arch.edges || []);
        setShowCanvas(true);
      } else {
        console.warn(`[LOAD ARCH] ⚠️ No valid architecture found`);
      }
    } catch (error) {
      console.error('[LOAD ARCH] ❌ Error:', error);
    }
  }, [loadArchitectureFromState, platform, setShowCanvas]);

  // Load session by ID - defined as useCallback before it's used
  const loadSessionFromId = useCallback(async (sessionIdToLoad: string) => {
    console.log('🔄 Loading session:', sessionIdToLoad);
    try {
      // First get the conversation details
      const response = await axios.get(`${API_BASE_URL}/api/chat/session/${sessionIdToLoad}?platform=${platform}`);
      console.log('📋 Session response:', response.data);
      if (response.data) {
        const conv = response.data;
        
        // Reset architecture canvas
        resetArchitecture();
        setShowCanvas(false);
        
        // Load messages - use /api prefix for consistency
        const messagesResponse = await axios.get(`${API_BASE_URL}/conversation/${conv.id}/messages?platform=${platform}`);
        console.log('💬 Messages response:', messagesResponse.data);
        const loadedMessages = messagesResponse.data.messages || [];
        
        const formattedMessages: Message[] = [
          {
            role: 'assistant',
            content: "Hi there! 👋 I'm Casper, your Cloud Solutions Architect Assistant. I can help you design cloud architectures, create technical proposals, and support your pre-sales activities. How can I assist you today?",
            timestamp: new Date().toISOString()
          },
          ...loadedMessages.map((msg: any) => ({
            role: msg.role,
            content: msg.content,
            timestamp: msg.timestamp,
            used_web_search: msg.used_web_search,
            steps: msg.steps
          }))
        ];
        
        console.log('📝 Setting messages:', formattedMessages.length);
        setMessages(formattedMessages);
        setSessionId(sessionIdToLoad);
        setCurrentConversationId(conv.id);
        
        // Load architecture if exists
        await loadArchitectureForSession(sessionIdToLoad);
      }
    } catch (error) {
      console.error('❌ Error loading session:', error);
    }
  }, [platform, resetArchitecture, setShowCanvas, setMessages, loadArchitectureForSession]);

  // Handle URL parameters for new chat or loading session
  useEffect(() => {
    const newChat = searchParams.get('new');
    const sessionToLoad = searchParams.get('session');
    
    console.log('🔍 URL params - new:', newChat, 'session:', sessionToLoad);
    
    if (newChat === 'true') {
      // Start fresh - clear everything
      resetArchitecture();
      setShowCanvas(false);
      setMessages([{
        role: 'assistant',
        content: "Hi there! 👋 I'm Casper, your Cloud Solutions Architect Assistant. I can help you design cloud architectures, create technical proposals, and support your pre-sales activities. How can I assist you today?",
        timestamp: new Date().toISOString()
      }]);
      setSessionId(null);
      setCurrentConversationId(null);
      setDianaConversationHistory([]);
      setDianaContext({});
      setIsGatheringRequirements(true);
      localStorage.removeItem('diana_session_id');
    } else if (sessionToLoad) {
      // Load existing session
      loadSessionFromId(sessionToLoad);
    }
  }, [searchParams, loadSessionFromId, resetArchitecture, setShowCanvas, setMessages, setDianaConversationHistory, setDianaContext, setIsGatheringRequirements]);

  // Load saved architectures from database
  const loadSavedArchitecturesFromDB = useCallback(async (email: string, projectId: number | null) => {
    if (!projectId) {
      setSavedArchitectures([]);
      return;
    }
    try {
      const res = await fetch(`/api/designer/architectures?user_email=${encodeURIComponent(email)}&project_id=${projectId}&platform=${platform}`);
      if (res.ok) {
        const archs = await res.json();
        // Convert to SavedArchitecture format for local state
        const converted: SavedArchitecture[] = archs.map((arch: any) => ({
          id: arch.id.toString(),
          name: arch.name,
          nodes: (arch.shapes || []).map((shape: any) => ({
            id: shape.id,
            type: 'gcpService',
            position: { x: shape.x, y: shape.y },
            data: {
              serviceKey: shape.cloudIcon?.name || shape.serviceKey || shape.id,
              label: shape.text || shape.cloudIcon?.name || '',
              cloudIcon: shape.cloudIcon,
              ...(shape.cloudIcon?.path ? { iconPath: shape.cloudIcon.path } : {}),
              ...(shape.cloudIcon?.provider ? { provider: shape.cloudIcon.provider } : {})
            }
          })),
          edges: (arch.connections || []).map((conn: any) => ({
            id: conn.id,
            source: conn.from,
            target: conn.to
          })),
          timestamp: arch.updated_at || arch.created_at
        }));
        setSavedArchitectures(converted);
      }
    } catch (err) {
      console.error('Failed to load saved architectures:', err);
    }
  }, [platform]);

  // If the selected project changes, clear the current session and reload project-scoped saved architectures
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleProjectChange = () => {
      try {
        localStorage.removeItem('diana_session_id');
      } catch {}
      setSessionId(null);
      setCurrentConversationId(null);
      setSavedArchitectures([]);
      refreshCurrentProject();

      const projectId = getSelectedProjectId();
      if (projectId) {
        loadSavedArchitecturesFromDB(userEmail, projectId);
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'selectedProjectId') handleProjectChange();
    };

    window.addEventListener('projectSelected', handleProjectChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('projectSelected', handleProjectChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [userEmail, getSelectedProjectId, loadSavedArchitecturesFromDB, refreshCurrentProject]);

  useEffect(() => {
    // Get user email from localStorage (Mistio stores user data in 'user' key)
    if (typeof window !== 'undefined') {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        const email = parsed.email || 'anonymous@example.com';
        setUserEmail(email);
        // Load saved architectures from database
        loadSavedArchitecturesFromDB(email, getSelectedProjectId());
      }

      // Only clear session if not loading from URL
      const sessionToLoad = searchParams.get('session');
      if (!sessionToLoad) {
        localStorage.removeItem('diana_session_id');
      }
      
      refreshCurrentProject();
    }

    // Add initial message only on client side - check if it's truly empty (no welcome msg yet)
    if (messages.length === 0 || (messages.length === 1 && messages[0]?.role !== 'assistant')) {
      setMessages([{
        role: 'assistant',
        content: "Hi there! 👋 I'm Casper, your Cloud Solutions Architect Assistant. I can help you design cloud architectures, create technical proposals, and support your pre-sales activities. How can I assist you today?",
        timestamp: new Date().toISOString()
      }]);
    }
  }, []);


  // Note: We don't auto-load architecture on page load anymore
  // Architecture is only loaded when user clicks on a saved conversation

  // Load conversations list from backend
  const loadConversations = useCallback(async () => {
    try {
      const projectId = getSelectedProjectId();
      const url = projectId 
        ? `${API_BASE_URL}/api/chat/sessions?user_email=${encodeURIComponent(userEmail)}&platform=${platform}&project_id=${projectId}`
        : `${API_BASE_URL}/api/chat/sessions?user_email=${encodeURIComponent(userEmail)}&platform=${platform}`;
      
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const convList = data.map((s: any) => ({
          id: String(s.id),
          session_id: s.session_id,
          title: s.title || `Chat ${s.id}`,
          preview: s.preview || '',
        })) || [];
        setConversations(convList);
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
  }, [userEmail, platform, getSelectedProjectId]);

  // Load conversations on mount and when chat is created
  useEffect(() => {
    if (userEmail) {
      loadConversations();
    }
    
    const handleChatCreated = () => loadConversations();
    window.addEventListener('presales-chat-created', handleChatCreated);
    return () => window.removeEventListener('presales-chat-created', handleChatCreated);
  }, [userEmail, loadConversations]);



  // Auto-save architecture when nodes change (debounced)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (currentConversationId && nodes.length > 0 && !isStreaming) {
      // Clear previous timeout
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      // Debounce save by 2 seconds
      saveTimeoutRef.current = setTimeout(() => {
        saveArchitecture(currentConversationId);
      }, 2000);
    }
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [nodes.length, edges.length, currentConversationId, isStreaming]);

  useEffect(() => {
    // Only auto-scroll when not streaming to allow free scrolling
    if (!isStreaming) {
      scrollToBottom();
    }
  }, [messages, isStreaming]);


  // Trigger learning when user leaves the page (close tab, navigate away, etc.)
  useEffect(() => {
    const handleBeforeUnload = () => {
      // Use sendBeacon for reliable delivery even when page is closing
      if (messages.length >= 3) {
        navigator.sendBeacon(`${API_BASE_URL}/api/end-session`, '');
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      // Also trigger learning when component unmounts (navigation within app)
      if (messages.length >= 3) {
        axios.post(`${API_BASE_URL}/api/end-session`).catch(() => { });
      }
    };
  }, [messages.length]);

  // Track last processed action index for real-time building
  const lastProcessedActionIndexRef = useRef(0);

  // Stream text character by character with stop capability
  const streamText = async (fullText: string, messageIndex: number, metadata: {
    timestamp?: string;
    used_web_search?: boolean;
    steps?: Array<{ step: string; description: string; status: string; }>;
    token_usage?: TokenUsage;
  }) => {
    const charsPerTick = 3; // Characters to add per tick
    const tickInterval = 10; // Milliseconds between ticks
    setIsStreaming(true);
    shouldStopRef.current = false;
    lastProcessedActionIndexRef.current = 0; // Reset for new stream

    // Pre-extract all action tags and their positions for real-time processing
    const actionMatches: { index: number; action: string }[] = [];
    const actionRegex = /<action>[\s\S]*?<\/action>/g;
    let match;
    while ((match = actionRegex.exec(fullText)) !== null) {
      actionMatches.push({ index: match.index + match[0].length, action: match[0] });
    }
    console.log(`🎬 Found ${actionMatches.length} actions to process during streaming`);

    for (let i = 0; i <= fullText.length; i += charsPerTick) {
      // Check if user requested stop (using ref for immediate response)
      if (shouldStopRef.current) {
        const partialText = fullText.slice(0, i);
        setMessages(prev => {
          const updated = [...prev];
          if (updated[messageIndex]) {
            updated[messageIndex] = {
              role: 'assistant',
              content: partialText + "\n\n*[Response stopped by user]*",
              timestamp: metadata.timestamp || new Date().toISOString(),
              used_web_search: metadata.used_web_search || false,
              steps: metadata.steps || [],
              isStreaming: false
            };
            if (metadata.token_usage) {
              updated[messageIndex].token_usage = metadata.token_usage;
            }
          }
          return updated;
        });
        setIsStreaming(false);
        return;
      }

      const partialText = fullText.slice(0, i);

      // Process actions as they become visible during streaming
      // Check if we've revealed any new complete actions
      for (let j = lastProcessedActionIndexRef.current; j < actionMatches.length; j++) {
        const actionMatch = actionMatches[j];
        if (actionMatch && i >= actionMatch.index) {
          console.log(`🎯 STREAMING: Processing action ${j + 1}/${actionMatches.length}`);
          // Show canvas when first action is processed (Diana is actually designing)
          if (j === 0) {
            setShowCanvas(true);
          }
          processStreamChunk(actionMatch.action);
          lastProcessedActionIndexRef.current = j + 1;
        }
      }

      // Strip action tags from displayed content (hide them during streaming)
      const displayText = partialText
        .replace(/<action>[\s\S]*?<\/action>/g, '') // Remove complete action tags
        .replace(/<action>[\s\S]*$/g, '') // Remove incomplete action tags at end
        .replace(/\n{3,}/g, '\n\n') // Clean up extra newlines
        .trim();

      setMessages(prev => {
        const updated = [...prev];
        if (updated[messageIndex]) {
          updated[messageIndex] = {
            ...updated[messageIndex],
            content: displayText,
            isStreaming: i < fullText.length
          };
        }
        return updated;
      });

      // Removed auto-scroll to allow free scrolling

      await new Promise(resolve => setTimeout(resolve, tickInterval));
    }

    // Final update with complete text
    setMessages(prev => {
      const updated = [...prev];
      if (updated[messageIndex]) {
        const finalMessage: Message = {
          role: 'assistant',
          content: fullText,
          timestamp: metadata.timestamp || new Date().toISOString(),
          used_web_search: metadata.used_web_search || false,
          steps: metadata.steps || [],
          isStreaming: false
        };
        if (metadata.token_usage) {
          finalMessage.token_usage = metadata.token_usage;
        }
        updated[messageIndex] = finalMessage;
      }
      return updated;
    });
    setIsStreaming(false);

    // Don't process actions again here - they were already processed during streaming
    // Processing again would cause flickering/duplicate processing

    // Save architecture after a short delay to ensure nodes/edges are updated
    setTimeout(() => {
      if (currentConversationId && nodes.length > 0) {
        saveArchitecture(currentConversationId);
      }
    }, 1000);
  };

  // Save architecture to backend
  const saveArchitecture = async (conversationId: number) => {
    try {
      console.log(`[SAVE ARCH] Starting save for conversation_id=${conversationId}, platform=${platform}, nodes=${nodes.length}, edges=${edges.length}`);
      const response = await axios.post(`${API_BASE_URL}/architecture/save`, {
        nodes: nodes,
        edges: edges,
        conversation_id: conversationId,
        platform: platform
      });
      console.log(`[SAVE ARCH] ✅ Success:`, response.data);
    } catch (error) {
      console.error('[SAVE ARCH] ❌ Error:', error);
    }
  };

  // Save current architecture to database
  const saveCurrentArchitecture = useCallback(async (name?: string) => {
    if (nodes.length === 0) return null;

    const projectId = getSelectedProjectId();
    if (!projectId) {
      return null;
    }
    
    const archName = name || `Architecture ${new Date().toLocaleDateString()}`;
    
    // Convert React Flow nodes/edges to shapes/connections format for database.
    // Diana-built nodes carry serviceKey/iconPath (not cloudIcon), so a
    // cloudIcon is synthesized to keep icons after a save/load round-trip.
    const shapes = nodes.map((node: any) => {
      const serviceKey = node.data?.serviceKey || node.data?.cloudIcon?.name || node.id;
      const cloudIcon = node.data?.cloudIcon || (serviceKey ? {
        name: serviceKey,
        provider: node.data?.provider || 'gcp',
        ...(node.data?.iconPath ? { path: node.data.iconPath } : {}),
        category: node.data?.cluster || 'General'
      } : null);
      return {
        id: node.id,
        type: cloudIcon ? 'cloud-icon' : 'rectangle',
        x: node.position?.x || 0,
        y: node.position?.y || 0,
        width: node.width || 120,
        height: node.height || 100,
        text: node.data?.label || cloudIcon?.name || '',
        cloudIcon,
        color: node.data?.color || '#FFFFFF',
        borderColor: node.data?.borderColor || '#E5E7EB'
      };
    });
    
    const connections = edges.map((edge: any) => ({
      id: edge.id,
      from: edge.source,
      to: edge.target,
      type: edge.type || 'arrow',
      style: edge.style?.strokeDasharray ? 'dashed' : 'solid',
      color: edge.style?.stroke || '#6366f1'
    }));
    
    try {
      const res = await fetch(`/api/designer/architectures?platform=${platform}` , {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: archName,
          project_id: projectId,
          shapes,
          connections,
          user_email: userEmail
        })
      });
      
      if (res.ok) {
        const savedArch = await res.json();
        // Also update local state for immediate UI feedback
        const newArch: SavedArchitecture = {
          id: savedArch.id.toString(),
          name: archName,
          nodes: [...nodes],
          edges: [...edges],
          timestamp: new Date().toISOString()
        };
        setSavedArchitectures(prev => [...prev, newArch]);
        setCurrentArchitectureId(newArch.id);
        
        // Dispatch event to refresh sidebar
        window.dispatchEvent(new CustomEvent('architecture-saved'));
        
        return newArch.id;
      } else {
        console.error('Failed to save architecture to database');
      }
    } catch (err) {
      console.error('Error saving architecture:', err);
    }
    return null;
  }, [nodes, edges, userEmail, getSelectedProjectId, platform]);

  // Load a saved architecture
  const loadSavedArchitecture = useCallback((archId: string) => {
    const arch = savedArchitectures.find(a => a.id === archId);
    if (arch) {
      loadArchitectureFromState(arch.nodes, arch.edges);
      setCurrentArchitectureId(archId);
      setShowCanvas(true);
      setShowArchitectureHistory(false);
    }
  }, [savedArchitectures, loadArchitectureFromState]);

  // Auto-save architecture when it changes significantly (more than 2 nodes)
  useEffect(() => {
    if (nodes.length >= 2 && !isStreaming) {
      // Check if this is a new architecture (different from current saved one)
      const currentArch = savedArchitectures.find(a => a.id === currentArchitectureId);
      if (!currentArch || currentArch.nodes.length !== nodes.length) {
        // Don't auto-save, but mark as unsaved
      }
    }
  }, [nodes, isStreaming, savedArchitectures, currentArchitectureId]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (architectureHistoryRef.current && !architectureHistoryRef.current.contains(event.target as Node)) {
        setShowArchitectureHistory(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const stopStreaming = () => {
    shouldStopRef.current = true;
    setIsStreaming(false);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // ---- File attachments: extract content server-side so Diana can use it ----
  const processAttachmentFile = useCallback(async (file: File) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const lower = file.name.toLowerCase();
    const attType: Attachment['type'] = lower.endsWith('.pdf') ? 'pdf' : 'document';

    if (file.size > 20 * 1024 * 1024) {
      setAttachments(prev => [...prev, { id, type: attType, name: file.name, size: file.size, status: 'error', error: 'File exceeds 20 MB limit' }]);
      return;
    }

    setAttachments(prev => [...prev, { id, type: attType, name: file.name, size: file.size, status: 'processing' }]);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE_URL}/api/documents/extract-text`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => null))?.detail || `Extraction failed (${res.status})`;
        throw new Error(detail);
      }
      const data = await res.json();
      setAttachments(prev => prev.map(a => a.id === id
        ? { ...a, content: data.text, status: 'ready' }
        : a));
    } catch (err: any) {
      setAttachments(prev => prev.map(a => a.id === id
        ? { ...a, status: 'error', error: err?.message || 'Could not read this file' }
        : a));
    }
  }, []);

  // ---- Image attachments: vision. Downscale client-side (Claude's optimal
  // max edge is ~1568px) and keep base64 so Diana actually SEES the picture —
  // an asset to reuse or a diagram to reproduce — instead of OCR'd text. ----
  const processAttachmentImage = useCallback(async (file: File) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (file.size > 25 * 1024 * 1024) {
      setAttachments(prev => [...prev, { id, type: 'image', name: file.name || 'image', size: file.size, status: 'error', error: 'Image exceeds 25 MB limit' }]);
      return;
    }
    setAttachments(prev => [...prev, { id, type: 'image', name: file.name || 'image', size: file.size, status: 'processing' }]);
    try {
      const MAX_DIM = 1568;
      const objectUrl = URL.createObjectURL(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          try {
            let { width, height } = img;
            if (!width || !height) throw new Error('Empty image');
            const scale = Math.min(1, MAX_DIM / Math.max(width, height));
            width = Math.max(1, Math.round(width * scale));
            height = Math.max(1, Math.round(height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Canvas unavailable');
            ctx.drawImage(img, 0, 0, width, height);
            // Diagrams need crisp lines/text -> PNG; photos -> JPEG to stay small.
            const isPhoto = file.type === 'image/jpeg' || file.type === 'image/jpg';
            resolve(isPhoto ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png'));
          } catch (e) { reject(e); }
        };
        img.onerror = () => reject(new Error('Could not decode this image'));
        img.src = objectUrl;
      }).finally(() => URL.revokeObjectURL(objectUrl));

      const mediaType = dataUrl.slice(5, dataUrl.indexOf(';'));
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      setAttachments(prev => prev.map(a => a.id === id
        ? { ...a, status: 'ready', dataUrl, base64, mediaType }
        : a));
    } catch (err: any) {
      setAttachments(prev => prev.map(a => a.id === id
        ? { ...a, status: 'error', error: err?.message || 'Could not read this image' }
        : a));
    }
  }, []);

  const handleFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    Array.from(files).forEach(file => {
      if (file.type.startsWith('image/')) processAttachmentImage(file);
      else processAttachmentFile(file);
    });
  }, [processAttachmentFile, processAttachmentImage]);

  // Drag & drop ANYWHERE in the browser window while the Diana tab is open:
  // drop an image (or document) onto any part of the page to attach it. We bind
  // document-level listeners (not just the chat panel) and use a counter so the
  // overlay doesn't flicker as the cursor crosses child elements.
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types || []).includes('Files');
    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setIsDraggingFile(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) setIsDraggingFile(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e) && !e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingFile(false);
      if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFiles]);

  // Preserve formatting when pasting rich content (tables, lists, headings):
  // convert the HTML clipboard flavor to Markdown instead of letting the
  // browser flatten it to a single line of plain text.
  const handlePaste = useCallback((e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const clipboard = e.clipboardData;
    if (!clipboard) return;

    // Pasted files become attachments: images go to Claude vision, documents
    // (PDF/DOCX/...) go to server-side text extraction. A pasted screenshot of
    // an architecture diagram is exactly the asset Diana should SEE.
    if (clipboard.files && clipboard.files.length > 0) {
      e.preventDefault();
      handleFiles(clipboard.files);
      return;
    }

    const html = clipboard.getData('text/html');
    if (html && htmlHasRichStructure(html)) {
      const markdown = htmlToMarkdown(html);
      if (markdown) {
        e.preventDefault();
        const target = e.target as HTMLTextAreaElement;
        const start = target.selectionStart ?? input.length;
        const end = target.selectionEnd ?? input.length;
        setInput(prev => prev.slice(0, start) + markdown + prev.slice(end));
      }
    }
    // Plain text paste keeps default behavior (newlines survive in a textarea)
  }, [handleFiles, input.length]);

  // Build the outgoing message: user text + extracted attachment contents.
  // Total payload is capped below the backend's 200k-char message limit so
  // large/multiple documents never trigger a 422 validation error.
  const buildOutgoingMessage = useCallback((text: string) => {
    const ready = attachments.filter(a => a.status === 'ready' && a.content);
    if (ready.length === 0) return text;
    const MAX_TOTAL_CHARS = 180000;
    let budget = MAX_TOTAL_CHARS - text.length;
    const blocks: string[] = [];
    for (const a of ready) {
      if (budget <= 0) break;
      let content = a.content || '';
      if (content.length > budget) {
        content = `${content.slice(0, budget)}\n\n[... document truncated: too large to include in full ...]`;
      }
      blocks.push(`--- ATTACHED DOCUMENT: ${a.name} ---\n${content}`);
      budget -= content.length;
    }
    return `${text}\n\n${blocks.join('\n\n')}`;
  }, [attachments]);

  // Voice input functions
  const startVoiceInput = async () => {
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      alert('Voice input not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }

    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      alert('Please allow microphone access to use voice input.');
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let finalTranscript = '';

    recognition.onresult = (event: any) => {
      // Reset silence timer
      if (voiceSilenceTimerRef.current) clearTimeout(voiceSilenceTimerRef.current);
      
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript + ' ';
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      
      setVoiceInterimText(finalTranscript + interim);
      
      // Start 2-second silence timer
      voiceSilenceTimerRef.current = setTimeout(() => {
        recognition.stop();
        if (finalTranscript.trim()) {
          setInput(finalTranscript.trim());
        }
        setVoiceInterimText('');
        setIsVoiceListening(false);
      }, 2000);
    };

    recognition.onerror = () => {
      setIsVoiceListening(false);
      setVoiceInterimText('');
    };

    recognition.onend = () => {
      setIsVoiceListening(false);
    };

    voiceRecognitionRef.current = recognition;
    recognition.start();
    setIsVoiceListening(true);
  };

  const stopVoiceInput = () => {
    if (voiceRecognitionRef.current) {
      voiceRecognitionRef.current.stop();
    }
    if (voiceSilenceTimerRef.current) {
      clearTimeout(voiceSilenceTimerRef.current);
    }
    setIsVoiceListening(false);
    setVoiceInterimText('');
  };

  const toggleVoiceInput = () => {
    if (isVoiceListening) {
      stopVoiceInput();
    } else {
      startVoiceInput();
    }
  };

  // Drive a multi-agent cloud-ops run for one assistant message: render the
  // live trace card and mirror the synthesized answer into the chat bubble.
  const runOpsForMessage = async (
    message: string,
    assistantTs: string,
    assistantIdx: number,
    history: { role: 'user' | 'assistant'; content: string }[],
  ) => {
    const applyContent = (text: string, streaming: boolean) => {
      setMessages(prev => {
        const updated = [...prev];
        const target = updated[assistantIdx];
        if (target && target.role === 'assistant') {
          updated[assistantIdx] = { ...target, content: text, isStreaming: streaming };
          messagesRef.current = updated;
        }
        return updated;
      });
    };
    try {
      const streamArgs: Parameters<typeof streamOpsRun>[0] = {
        message,
        history,
        runId: assistantTs,
        onState: (s) => {
          setOpsRuns(prev => ({ ...prev, [assistantTs]: s }));
          if (s.text) applyContent(s.text, s.status === 'running');
        },
      };
      if (opsAbortRef.current) streamArgs.signal = opsAbortRef.current.signal;
      const finalState = await streamOpsRun(streamArgs);
      const finalText = finalState.text
        || (finalState.status === 'error'
          ? `**Cloud operations unavailable.** ${finalState.error || ''}`.trim()
          : 'Done.');
      applyContent(finalText, false);
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (attachments.some(a => a.status === 'processing')) return; // wait for processing

    // Ready document attachments carry extracted text; ready image attachments
    // carry base64 we send to Claude's vision API. Allow image-only sends so the
    // user can just drop a diagram and have Diana SEE it.
    const readyAttachments = attachments.filter(a => a.status === 'ready' && a.content);
    const readyImages = attachments.filter(
      a => a.status === 'ready' && a.type === 'image' && a.base64 && a.mediaType
    );
    if ((!input.trim() && readyImages.length === 0) || isLoading) return;

    const imagesPayload = readyImages.map(a => ({ media_type: a.mediaType as string, data: a.base64 as string }));
    const imageDataUrls = readyImages.map(a => a.dataUrl as string).filter(Boolean);

    const attachmentNote = readyAttachments.length > 0
      ? `\n\n\u{1F4CE} ${readyAttachments.map(a => a.name).join(', ')}`
      : '';

    // Add user message immediately. Document contents go to the API as text and
    // only file names show in the bubble; images show as inline thumbnails.
    const userMessage: Message = {
      role: 'user',
      content: input + attachmentNote,
      timestamp: new Date().toISOString(),
      ...(imageDataUrls.length > 0 ? { images: imageDataUrls } : {}),
    };
    const outgoing = buildOutgoingMessage(input);
    const currentInput = outgoing.trim()
      ? outgoing
      : 'Please analyze the attached image in detail. If it is an architecture or system diagram, identify every component and connection and explain it; if I ask you to, reproduce or adapt it exactly on the canvas.';
    setInput('');
    setAttachments([]);
    setIsLoading(true);

    // Add assistant placeholder
    const placeholderMessage: Message = {
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      isStreaming: true
    };

    // IMPORTANT: set a provisional index immediately, then set the authoritative index
    // inside the state updater (which receives the real `prev` messages array).
    assistantMessageIndexRef.current = messagesRef.current.length + 1;
    setMessages(prev => {
      const updated = [...prev, userMessage, placeholderMessage];
      assistantMessageIndexRef.current = updated.length - 1;
      messagesRef.current = updated;
      return updated;
    });

    // Guard: don't let the ops-intent detector hijack a DESIGN conversation.
    // A reply to Diana's requirements questions often mentions IAM, prod, ISO
    // 27001, networking, etc. — which the live-ops detector mistakes for an
    // operational question and routes to the multi-agent backend. If Diana's
    // previous turn was gathering requirements / about to design, or an
    // architecture is already on the canvas, treat the message as design input
    // and keep it on the native design stream.
    const priorAssistantMsg = [...messagesRef.current]
      .slice(0, -1)
      .reverse()
      .find(m => m.role === 'assistant' && (m.content || '').trim());
    const priorAssistantText = (priorAssistantMsg?.content || '').toLowerCase();
    const dianaWasGathering =
      /(requirements?|i'?ll design|i will design|to design|before i design|a few (quick )?questions|landing zone|what types of workloads|how many environments|share these details|design (a|your|the|this|comprehensive))/.test(priorAssistantText)
      && priorAssistantText.includes('?');
    const inDesignContext = dianaWasGathering || nodes.length > 0;

    // Cloud operations: a live ops question (cost spike, IAM exposure, cert
    // expiry, incident, drift, …) is handled by the multi-agent backend with an
    // inline trace card, not the normal design chat stream.
    if (detectOpsIntent(input) && !inDesignContext) {
      const assistantTs = placeholderMessage.timestamp || new Date().toISOString();
      const assistantIdx = assistantMessageIndexRef.current;
      const opsHistory = messagesRef.current
        .slice(0, -2)
        .filter(m => m.content && (m.role === 'user' || m.role === 'assistant'))
        .slice(-10)
        .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
      opsAbortRef.current = new AbortController();
      setIsStreaming(true);
      shouldStopRef.current = false;
      await runOpsForMessage(currentInput, assistantTs, assistantIdx, opsHistory);
      return;
    }

    // Track whether this response actually produced architecture actions
    sawArchitectureActionsInResponseRef.current = false;
    // Stable key for this turn's live design build trace — kept in lockstep with
    // the placeholder message timestamp the trace card is rendered against.
    const designKey = placeholderMessage.timestamp || new Date().toISOString();

    // Create abort controller for this request
    abortControllerRef.current = new AbortController();
    setIsStreaming(true);
    shouldStopRef.current = false;
    lastProcessedActionIndexRef.current = 0;

    try {
      // Use real SSE streaming
      const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: currentInput,
          session_id: sessionId,
          force_web_search: forceWebSearch,
          user_email: userEmail,
          project_id: currentProject?.id || getSelectedProjectId() || null,
          platform: platform,
          // Vision: base64 images Diana SEES (diagrams to reproduce, assets, etc.)
          ...(imagesPayload.length > 0 ? { images: imagesPayload } : {}),
        }),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        let detail = '';
        try {
          const errBody = await response.json();
          detail = typeof errBody?.detail === 'string'
            ? errBody.detail
            : JSON.stringify(errBody?.detail ?? errBody).slice(0, 300);
        } catch { /* non-JSON error body */ }
        throw new Error(`The server rejected the request (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let fullContent = '';
      // SSE frames regularly split across network chunks. Without carrying
      // the partial line over to the next read, split frames fail JSON.parse
      // and are silently dropped — losing text mid-stream and sometimes the
      // stream.end event itself (truncated messages, missing end card).
      let sseBuffer = '';
      const streamMetadata: {
        session_id?: string;
        conversation_id?: number;
        used_web_search?: boolean;
        steps?: Array<{ step: string; description: string; status: string }>;
        token_usage?: TokenUsage;
      } = {};

      while (true) {
        if (shouldStopRef.current) {
          reader.cancel();
          break;
        }

        const { done, value } = await reader.read();
        if (done) {
          sseBuffer += decoder.decode();
          if (!sseBuffer.trim()) break;
        } else {
          sseBuffer += decoder.decode(value, { stream: true });
        }

        const lines = sseBuffer.split('\n');
        // Keep the trailing partial line in the buffer for the next read
        sseBuffer = done ? '' : (lines.pop() ?? '');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'stream.start':
                  // Set session ID and conversation ID
                  console.log(`[STREAM] Start event: session_id=${data.session_id}, conversation_id=${data.conversation_id}`);
                  if (data.session_id && !sessionId) {
                    setSessionId(data.session_id);
                    localStorage.setItem('diana_session_id', data.session_id);
                    console.log(`[STREAM] ✅ Session ID set: ${data.session_id}`);
                    window.dispatchEvent(new CustomEvent('presales-chat-created'));
                  }
                  if (data.conversation_id) {
                    console.log(`[STREAM] ✅ Conversation ID set: ${data.conversation_id}`);
                    setCurrentConversationId(data.conversation_id);
                  }
                  streamMetadata.session_id = data.session_id;
                  streamMetadata.conversation_id = data.conversation_id;
                  break;

                case 'stream.thinking':
                  // Show thinking indicator (already handled by placeholder)
                  break;

                case 'stream.validation':
                  // Architecture validation results from backend
                  if (data.validation) {
                    const v = data.validation;
                    console.log(`✅ Architecture validation: score=${v.score}, issues=${v.issues?.length || 0}, warnings=${v.warnings?.length || 0}`);
                    // Append validation summary to the message
                    if (v.score < 100) {
                      let validationNote = `\n\n---\n**Architecture Quality Score: ${v.score}/100**`;
                      if (v.issues?.length > 0) {
                        validationNote += `\n- ❌ Issues: ${v.issues.join(', ')}`;
                      }
                      if (v.warnings?.length > 0) {
                        validationNote += `\n- ⚠️ Suggestions: ${v.warnings.join(', ')}`;
                      }
                      fullContent += validationNote;
                    }
                  }
                  break;

                case 'stream.delta':
                  // Append content and update message
                  fullContent += data.content;
                  
                  // Process action tags as they stream in
                  const actionRegex = /<action>[\s\S]*?<\/action>/g;
                  let match;
                  const actionMatches: { index: number; action: string }[] = [];
                  while ((match = actionRegex.exec(fullContent)) !== null) {
                    actionMatches.push({ index: match.index + match[0].length, action: match[0] });
                  }
                  
                  // Process new actions
                  for (let j = lastProcessedActionIndexRef.current; j < actionMatches.length; j++) {
                    const actionMatch = actionMatches[j];
                    if (actionMatch) {
                      console.log(`🎯 SSE: Processing action ${j + 1}/${actionMatches.length}`);
                      if (j === 0) {
                        setShowCanvas(true);
                      }
                      processStreamChunk(actionMatch.action);
                      setDesignRuns(prev => ({ ...prev, [designKey]: recordDesignAction(prev[designKey] || createDesignRun(), actionMatch.action) }));
                      sawArchitectureActionsInResponseRef.current = true;
                      lastProcessedActionIndexRef.current = j + 1;
                    }
                  }
                  
                  // Strip action tags from display
                  const displayText = fullContent
                    .replace(/<action>[\s\S]*?<\/action>/g, '')
                    .replace(/<action>[\s\S]*$/g, '')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim();
                  
                  setMessages(prev => {
                    const updated = [...prev];
                    const idx = assistantMessageIndexRef.current;
                    if (idx >= 0 && updated[idx]) {
                      updated[idx] = {
                        ...updated[idx],
                        content: displayText,
                        isStreaming: true
                      };
                    }
                    return updated;
                  });
                  break;

                case 'stream.end':
                  // Final update with metadata
                  streamMetadata.used_web_search = data.used_web_search;
                  streamMetadata.steps = data.steps;
                  streamMetadata.token_usage = data.token_usage;
                  
                  const finalDisplayText = fullContent
                    .replace(/<action>[\s\S]*?<\/action>/g, '')
                    .replace(/<action>[\s\S]*$/g, '')
                    .replace(/\n{3,}/g, '\n\n')
                    .trim();
                  
                  setMessages(prev => {
                    const updated = [...prev];
                    const idx = assistantMessageIndexRef.current;
                    if (idx >= 0 && updated[idx]) {
                      const finalMessage: Message = {
                        role: 'assistant',
                        content: finalDisplayText,
                        // Preserve the placeholder timestamp so the design trace card
                        // (keyed by it) stays attached after the stream completes.
                        timestamp: updated[idx]?.timestamp || data.timestamp || new Date().toISOString(),
                        used_web_search: data.used_web_search || false,
                        steps: data.steps || [],
                        isStreaming: false
                      };
                      if (data.token_usage) {
                        finalMessage.token_usage = data.token_usage;
                      }
                      updated[idx] = finalMessage;
                    }
                    return updated;
                  });
                  // Finalize the live design build trace for this message.
                  setDesignRuns(prev => (prev[designKey] ? { ...prev, [designKey]: finalizeDesignRun(prev[designKey]!) } : prev));

                  // Create exactly ONE architecture card for THIS prompt (if any actions were emitted)
                  // Delay slightly so ReactFlow state finishes applying all actions.
                  if (sawArchitectureActionsInResponseRef.current) {
                    const snapshotMessageIndex = assistantMessageIndexRef.current;
                    setTimeout(() => {
                      if (snapshotMessageIndex >= 0) {
                        createArchitectureSnapshotForMessage(snapshotMessageIndex);
                      }
                    }, 800);
                  }
                  break;

                case 'stream.error':
                  throw new Error(data.error);
              }
            } catch (parseError) {
              if (parseError instanceof Error && parseError.message && !(parseError instanceof SyntaxError)) {
                throw parseError; // re-throw real stream errors
              }
              // Skip invalid JSON lines
              console.debug('SSE parse error:', parseError);
            }
          }
        }
        if (done) break;
      }

      // Save architecture after streaming completes
      setTimeout(() => {
        if (streamMetadata.conversation_id && nodes.length > 0) {
          saveArchitecture(streamMetadata.conversation_id);
        }
      }, 1000);

    } catch (error: any) {
      console.error('Error sending message:', error);
      // Don't show error if request was aborted by user
      if (error.name !== 'AbortError' && error.name !== 'CanceledError') {
        // Update the placeholder with error
        setMessages(prev => {
          const updated = [...prev];
          const idx = assistantMessageIndexRef.current;
          if (idx >= 0) {
            const reason = error?.message && !/failed to fetch/i.test(error.message)
              ? error.message
              : 'Could not reach the backend server.';
            updated[idx] = {
            role: 'assistant',
            content: `❌ Sorry, I encountered an error. ${reason}`,
            timestamp: new Date().toISOString(),
            isStreaming: false
            };
          }
          return updated;
        });
      }
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  // Skip authentication check - rely on site-wide auth
  // The header already shows the user is logged in

  return (
    <div className="bg-white -m-6 h-[calc(100vh-64px)] overflow-hidden flex relative">
      {/* Drag & drop overlay — fixed to the whole viewport since drops are
          accepted anywhere in the window while the Casper tab is open. */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-[100] bg-purple-600/10 backdrop-blur-[2px] border-4 border-dashed border-purple-400 flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-2xl shadow-xl px-8 py-6 flex flex-col items-center gap-2">
            <ImageIcon className="w-10 h-10 text-purple-600" />
            <p className="text-slate-800 font-semibold">Drop an image or file for Casper</p>
            <p className="text-xs text-slate-500">Casper sees images (diagrams, screenshots) and reads PDF, DOCX, XLSX, TXT, MD, CSV, JSON</p>
          </div>
        </div>
      )}
      <div className="flex-1 h-full flex flex-col">
        {messages.length === 1 ? (
          /* Empty State - Enhanced Diana Interface */
          <div className="flex flex-col items-center justify-center min-h-[calc(100vh-200px)] px-4">
            {/* Diana Avatar and Greeting */}
            <div className="text-center mb-8">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full overflow-hidden shadow-lg ring-4 ring-purple-100">
                <Image src="/Diana.png" alt="Casper" width={80} height={80} className="w-full h-full object-cover" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 mb-2">Hi, I&apos;m Casper</h1>
              <p className="text-slate-500">Your AI-powered Cloud Solutions Architect</p>
            </div>

            {/* Mode Selector */}
            <div className="mb-6">
              <p className="text-xs text-slate-400 text-center mb-3">Select a mode for specialized assistance</p>
              <div className="flex flex-wrap justify-center gap-2">
                {DIANA_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => {
                      setCurrentMode(mode.id);
                      setShowModeSelector(false);
                    }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                      currentMode === mode.id
                        ? `${mode.bgColor} ${mode.color} ring-2 ring-offset-2 ring-${mode.color.replace('text-', '')}`
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {mode.icon}
                    {mode.name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 text-center mt-2">
                {DIANA_MODES.find(m => m.id === currentMode)?.description}
              </p>
            </div>

            {/* Input with Enhanced Features */}
            <div className="w-full max-w-2xl">
              {/* Attachments Preview */}
              {attachments.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${
                        att.status === 'error' ? 'bg-red-50 border border-red-200' : 'bg-slate-100'
                      }`}
                      title={att.error || att.name}
                    >
                      {att.status === 'processing'
                        ? <Loader2 className="w-4 h-4 text-purple-500 animate-spin" />
                        : att.type === 'image' && att.dataUrl
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={att.dataUrl} alt={att.name} className="w-8 h-8 rounded object-cover" />
                          : <FileText className={`w-4 h-4 ${att.status === 'error' ? 'text-red-500' : 'text-slate-500'}`} />}
                      <span className={`truncate max-w-[150px] ${att.status === 'error' ? 'text-red-700' : 'text-slate-700'}`}>{att.name}</span>
                      {att.status === 'ready' && <span className="text-[10px] text-green-600 font-medium">ready</span>}
                      {att.status === 'error' && <span className="text-[10px] text-red-600 font-medium">failed</span>}
                      <button
                        onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                        className="text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={sendMessage} className="relative">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if ((input.trim() || attachments.some(a => a.status === 'ready')) && !isLoading) {
                        sendMessage(e);
                      }
                    }
                  }}
                  onPaste={handlePaste}
                  placeholder={`Ask Casper (${DIANA_MODES.find(m => m.id === currentMode)?.name} Mode)...`}
                  className="w-full px-5 py-4 pr-32 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent shadow-sm resize-none min-h-[56px] max-h-[200px]"
                  disabled={isLoading}
                  rows={1}
                />
                {/* Action Buttons */}
                <div className="absolute right-3 top-3 flex items-center gap-1">
                  {/* File Upload */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.xlsx,.xlsm,.txt,.md,.csv,.json,.yaml,.yml,.log"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    title="Upload PDF/Document"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  {/* Image Upload (vision) */}
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    title="Upload an image for Casper to see (diagram, screenshot)"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>

                  {/* Voice Input */}
                  <button
                    type="button"
                    onClick={() => setIsRecording(!isRecording)}
                    className={`p-2 rounded-lg transition-colors ${
                      isRecording 
                        ? 'text-red-500 bg-red-50 hover:bg-red-100' 
                        : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'
                    }`}
                    title={isRecording ? 'Stop Recording' : 'Voice Input'}
                  >
                    {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>

                  {/* Send Button */}
                  <button
                    type="submit"
                    disabled={isLoading || (!input.trim() && !attachments.some(a => a.status === 'ready'))}
                    className="p-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
              </form>

              {/* Options Row */}
              <div className="flex items-center justify-between mt-3">
                <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceWebSearch}
                    onChange={(e) => setForceWebSearch(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  <span>🌐 Web Search</span>
                </label>
                
                {/* Deal Context Button */}
                <button
                  onClick={() => setShowContextPanel(!showContextPanel)}
                  className={`flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg transition-colors ${
                    dealContext 
                      ? 'bg-green-100 text-green-700' 
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  {dealContext ? dealContext.clientName : 'Add Context'}
                </button>
              </div>
            </div>

            {/* Quick Actions based on Mode */}
            <div className="mt-8 w-full max-w-2xl">
              <p className="text-xs text-slate-400 text-center mb-3">Quick actions</p>
              <div className="flex flex-wrap justify-center gap-2">
                {DIANA_MODES.find(m => m.id === currentMode)?.quickActions.map((action, idx) => (
                  <button
                    key={idx}
                    onClick={() => setInput(action)}
                    className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 text-sm rounded-lg border border-slate-200 transition-colors"
                  >
                    {action}
                  </button>
                ))}
              </div>
            </div>

            {/* Proactive Suggestions */}
            {proactiveSuggestions.length > 0 && (
              <div className="mt-6 w-full max-w-2xl">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                  <div className="flex items-start gap-3">
                    <Lightbulb className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-amber-800">Casper&apos;s Suggestions</p>
                      <ul className="mt-2 space-y-1">
                        {proactiveSuggestions.map((suggestion, idx) => (
                          <li key={idx} className="text-sm text-amber-700">• {suggestion}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Context Panel Modal */}
            <AnimatePresence>
              {showContextPanel && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
                  onClick={() => setShowContextPanel(false)}
                >
                  <motion.div
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.95, opacity: 0 }}
                    className="bg-white rounded-2xl shadow-2xl w-[450px] p-6"
                    onClick={e => e.stopPropagation()}
                  >
                    <h3 className="text-lg font-bold text-slate-900 mb-4">Deal Context</h3>
                    <p className="text-sm text-slate-500 mb-4">
                      Add client information for context-aware responses
                    </p>
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Client Name</label>
                        <input
                          type="text"
                          placeholder="e.g., Acme Corporation"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          value={dealContext?.clientName || ''}
                          onChange={(e) => setDealContext(prev => ({ ...prev, clientName: e.target.value }))}
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Industry</label>
                        <select
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          value={dealContext?.industry || ''}
                          onChange={(e) => setDealContext(prev => ({ ...prev, industry: e.target.value }))}
                        >
                          <option value="">Select industry...</option>
                          <option value="healthcare">Healthcare</option>
                          <option value="finance">Finance & Banking</option>
                          <option value="retail">Retail & E-commerce</option>
                          <option value="manufacturing">Manufacturing</option>
                          <option value="technology">Technology</option>
                          <option value="government">Government</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Deal Value</label>
                        <input
                          type="number"
                          placeholder="e.g., 250000"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          value={dealContext?.dealValue || ''}
                          onChange={(e) => setDealContext(prev => ({ ...prev, dealValue: Number(e.target.value) }))}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                      <button
                        onClick={() => {
                          setDealContext(null);
                          setShowContextPanel(false);
                        }}
                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => setShowContextPanel(false)}
                        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                      >
                        Save Context
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          /* Split View: Chat + Architecture Canvas */
          <div ref={splitContainerRef} className="flex-1 flex h-[calc(100vh-64px)] overflow-hidden">
            {/* Left Side: Chat */}
            <div
              className={`${showCanvas || nodes.length > 0 ? 'border-r border-slate-200' : 'w-full'} flex flex-col bg-white ${isDraggingDivider ? '' : 'transition-all duration-500 ease-in-out'} overflow-hidden`}
              style={showCanvas || nodes.length > 0 ? { width: `${chatWidthPct}%`, minWidth: `${chatWidthPct}%` } : undefined}
            >
              <div className={`flex-1 overflow-y-auto overflow-x-hidden px-4 py-4 ${!showCanvas && nodes.length === 0 ? 'mx-auto max-w-3xl w-full' : ''}`} data-chat-messages>
                <div className="space-y-4">

                  {messages.map((message, index) => (
                    index > 0 && (
                      <div key={index}>
                        <div className={`flex gap-4 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`flex gap-3 ${message.role === 'user' ? 'max-w-[80%]' : 'w-full'}`}>
                            {message.role === 'assistant' && (
                              <div className="w-10 h-10 rounded-full flex-shrink-0 overflow-hidden">
                                <Image src="/Diana.png" alt="Casper" width={40} height={40} className="w-full h-full object-cover" />
                              </div>
                            )}
                            <div className={`flex-1 ${message.role === 'user' ? 'bg-slate-100 rounded-2xl px-5 py-3' : ''}`}>
                              <div className={`${message.role === 'user' ? 'text-slate-900' : 'text-slate-800'}`}>
                                {message.role === 'assistant' ? (
                                  <>
                                    {opsRuns[message.timestamp || ''] && (
                                      <OpsTraceCard run={opsRuns[message.timestamp || '']!} />
                                    )}
                                    {designRuns[message.timestamp || ''] && (
                                      <DesignTraceCard run={designRuns[message.timestamp || '']!} />
                                    )}
                                    {/* Show thinking indicator when content is empty and streaming */}
                                    {!message.content && message.isStreaming && !opsRuns[message.timestamp || ''] && !designRuns[message.timestamp || ''] ? (
                                      <div className="flex items-center gap-3 py-4">
                                        <div className="flex items-center gap-2 text-slate-600">
                                          <div className="flex gap-1">
                                            <span className="inline-block w-2 h-2 bg-purple-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                            <span className="inline-block w-2 h-2 bg-purple-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                            <span className="inline-block w-2 h-2 bg-purple-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                          </div>
                                          <span className="text-sm font-medium">Casper is thinking...</span>
                                        </div>
                                      </div>
                                    ) : (
                                      <>
                                        {/* Extract and render base64 images separately */}
                                        {message.content.includes('data:image/png;base64,') && (() => {
                                          const base64Match = message.content.match(/!\[([^\]]*)\]\((data:image\/png;base64,[^)]+)\)/);
                                          if (base64Match) {
                                            return (
                                              <Image
                                                src={base64Match[2]!}
                                                alt={base64Match[1] || 'Architecture Diagram'}
                                                width={800}
                                                height={600}
                                                unoptimized
                                                className="max-w-full h-auto rounded-xl shadow-lg border border-slate-200 my-6 block"
                                              />
                                            );
                                          }
                                          return null;
                                        })()}

                                        <ReactMarkdown
                                          remarkPlugins={[remarkGfm]}
                                          components={{
                                            br: () => <br />,
                                            h1: ({ children }) => <h1 className="text-2xl font-extrabold text-slate-900 mt-6 mb-4 tracking-tight">{children}</h1>,
                                            h2: ({ children }) => <h2 className="text-xl font-bold text-slate-900 mt-6 mb-3 tracking-tight">{children}</h2>,
                                            h3: ({ children }) => <h3 className="text-lg font-semibold text-slate-800 mt-5 mb-2">{children}</h3>,
                                            p: ({ children }) => {
                                              // Skip paragraphs that contain base64 image markdown
                                              const text = String(children);
                                              if (text.includes('data:image/png;base64,') || text.includes('![GCP')) {
                                                return null;
                                              }
                                              return <p className="text-[17px] leading-relaxed my-3 text-slate-700">{children}</p>;
                                            },
                                            ul: ({ children }) => <ul className="list-disc pl-6 my-4 space-y-2">{children}</ul>,
                                            ol: ({ children }) => <ol className="list-decimal pl-6 my-4 space-y-2">{children}</ol>,
                                            li: ({ children }) => <li className="text-[17px] leading-relaxed text-slate-700">{children}</li>,
                                            strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
                                            em: ({ children }) => <em className="italic text-slate-600">{children}</em>,
                                            code: ({ children }) => <code className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded text-sm font-mono">{children}</code>,
                                            pre: ({ children }) => <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl my-4 overflow-x-auto text-sm font-mono">{children}</pre>,
                                            blockquote: ({ children }) => <blockquote className="border-l-4 border-slate-300 pl-4 my-4 italic text-slate-600">{children}</blockquote>,
                                            a: ({ children, href }) => <a href={href} className="text-blue-600 hover:text-blue-800 underline underline-offset-2">{children}</a>,
                                            img: () => null, // Skip img tags in markdown, we handle them above
                                            table: ({ children }) => (
                                              <div className="my-4 overflow-x-auto">
                                                <table className="min-w-full border border-slate-300 rounded-lg overflow-hidden">
                                                  {children}
                                                </table>
                                              </div>
                                            ),
                                            thead: ({ children }) => <thead className="bg-slate-100">{children}</thead>,
                                            tbody: ({ children }) => <tbody className="divide-y divide-slate-200">{children}</tbody>,
                                            tr: ({ children }) => <tr className="hover:bg-slate-50">{children}</tr>,
                                            th: ({ children }) => <th className="px-4 py-3 text-left text-sm font-semibold text-slate-900 border-b border-slate-300">{children}</th>,
                                            td: ({ children }) => <td className="px-4 py-3 text-sm text-slate-700 border-b border-slate-200">{children}</td>,
                                          }}
                                        >
                                          {message.content
                                            .replace(/!\[[^\]]*\]\(data:image\/png;base64,[^)]+\)/g, '')
                                            .replace(/<action>[\s\S]*?<\/action>/g, '')
                                            .replace(/```json\s*<action>[\s\S]*?<\/action>\s*```/g, '')
                                            .replace(/`<action>[\s\S]*?<\/action>`/g, '')
                                            .trim()}
                                        </ReactMarkdown>
                                        {/* Blinking cursor during streaming */}
                                        {message.isStreaming && (
                                          <span className="inline-block w-2 h-5 bg-purple-600 ml-1 animate-pulse" />
                                        )}
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {message.images && message.images.length > 0 && (
                                      <div className="mb-2 flex flex-wrap gap-2 justify-end">
                                        {message.images.map((src, i) => (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img
                                            key={i}
                                            src={src}
                                            alt="Attached image"
                                            className="max-w-[220px] max-h-[220px] rounded-lg border border-slate-200 object-contain bg-white"
                                          />
                                        ))}
                                      </div>
                                    )}
                                    {message.content.trim() && (
                                      <p className="text-[17px] leading-relaxed whitespace-pre-wrap">{message.content}</p>
                                    )}
                                  </>
                                )}
                              </div>
                              {/* Show architecture preview cards for this message */}
                              {message.role === 'assistant' && (() => {
                                // Find snapshots associated with this message index
                                const messageSnapshots = architectureSnapshots.filter(s => s.messageIndex === index);
                                if (messageSnapshots.length > 0) {
                                  return (
                                    <div className="mt-4 space-y-3">
                                      {messageSnapshots.map((snapshot, snapIdx) => (
                                        <ArchitecturePreviewCard
                                          key={snapshot.id}
                                          name={snapshot.name}
                                          nodes={snapshot.nodes}
                                          edges={snapshot.edges}
                                          timestamp={snapshot.timestamp}
                                          isLatest={snapIdx === messageSnapshots.length - 1}
                                          version={`v${architectureSnapshots.indexOf(snapshot) + 1}`}
                                          onView={() => {
                                            // Load this snapshot into the canvas
                                            loadArchitectureFromState(snapshot.nodes, snapshot.edges);
                                            setShowCanvas(true);
                                          }}
                                          onOpenDiana={() => {
                                            // Redirect to the Diana canvas (?load=diana) with the
                                            // EXACT snapshot staged so it renders as-is.
                                            try {
                                              localStorage.setItem('dianaArchitecture', JSON.stringify({
                                                nodes: snapshot.nodes,
                                                edges: snapshot.edges,
                                              }));
                                            } catch (e) {
                                              console.warn('Failed to stage architecture for Diana canvas:', e);
                                            }
                                            router.push('/design-architecture/designer?load=diana');
                                          }}
                                          onMoveToCanvas={() => {
                                            // Hand the EXACT snapshot to the freeform whiteboard (same
                                            // positions, same connections) via the ?import=diana path.
                                            // NOTE: ?load=diana is intercepted by the route gate and
                                            // renders the DianaCanvasWorkspace; ?import=diana renders the
                                            // editable Miro-style whiteboard the user expects.
                                            try {
                                              localStorage.setItem('dianaArchitecture', JSON.stringify({
                                                nodes: snapshot.nodes,
                                                edges: snapshot.edges,
                                              }));
                                              router.push('/design-architecture/designer?import=diana');
                                              return;
                                            } catch (e) {
                                              console.warn('Failed to stage architecture for designer, falling back to DB load:', e);
                                            }
                                            const convId = snapshot.conversationId || currentConversationId;
                                            if (convId) {
                                              router.push(`/design-architecture/designer?conversation_id=${convId}`);
                                            } else if (sessionId) {
                                              router.push(`/design-architecture/designer?session_id=${sessionId}`);
                                            } else {
                                              // Fallback: show canvas in current view
                                              loadArchitectureFromState(snapshot.nodes, snapshot.edges);
                                              setShowCanvas(true);
                                            }
                                          }}
                                          onDownload={() => {
                                            // Download architecture as JSON
                                            const archData = {
                                              name: snapshot.name,
                                              nodes: snapshot.nodes,
                                              edges: snapshot.edges,
                                              timestamp: snapshot.timestamp
                                            };
                                            const blob = new Blob([JSON.stringify(archData, null, 2)], { type: 'application/json' });
                                            const url = URL.createObjectURL(blob);
                                            const a = document.createElement('a');
                                            a.href = url;
                                            a.download = `${snapshot.name.replace(/\s+/g, '_')}.json`;
                                            a.click();
                                            URL.revokeObjectURL(url);
                                          }}
                                        />
                                      ))}
                                    </div>
                                  );
                                }
                                // Fallback: Show button if architecture detected but no snapshot yet
                                if ((message.content.includes('![') || message.content.includes('diagram.png') || message.content.includes('data:image/png;base64')) &&
                                    (message.content.toLowerCase().includes('architecture') || message.content.toLowerCase().includes('diagram')) && 
                                    nodes.length > 0) {
                                  return (
                                    <ArchitecturePreviewCard
                                      name="Generated Architecture"
                                      nodes={nodes}
                                      edges={edges}
                                      timestamp={message.timestamp}
                                      isLatest={true}
                                      onView={() => setShowCanvas(true)}
                                      onOpenDiana={() => {
                                        // Redirect to the Diana canvas (?load=diana) with the live
                                        // architecture staged so it renders as-is.
                                        try {
                                          localStorage.setItem('dianaArchitecture', JSON.stringify({ nodes, edges }));
                                        } catch (e) {
                                          console.warn('Failed to stage architecture for Diana canvas:', e);
                                        }
                                        router.push('/design-architecture/designer?load=diana');
                                      }}
                                      onMoveToCanvas={() => {
                                        // Hand the EXACT live canvas to the freeform whiteboard (same
                                        // positions, same connections) via the ?import=diana path.
                                        try {
                                          localStorage.setItem('dianaArchitecture', JSON.stringify({ nodes, edges }));
                                          router.push('/design-architecture/designer?import=diana');
                                          return;
                                        } catch (e) {
                                          console.warn('Failed to stage architecture for designer, falling back to DB load:', e);
                                        }
                                        if (currentConversationId) {
                                          router.push(`/design-architecture/designer?conversation_id=${currentConversationId}`);
                                        } else if (sessionId) {
                                          router.push(`/design-architecture/designer?session_id=${sessionId}`);
                                        } else {
                                          // Last fallback: show canvas in current view
                                          setShowCanvas(true);
                                        }
                                      }}
                                      onDownload={() => {
                                        const archData = { name: 'Generated Architecture', nodes, edges, timestamp: message.timestamp };
                                        const blob = new Blob([JSON.stringify(archData, null, 2)], { type: 'application/json' });
                                        const url = URL.createObjectURL(blob);
                                        const a = document.createElement('a');
                                        a.href = url;
                                        a.download = 'architecture.json';
                                        a.click();
                                        URL.revokeObjectURL(url);
                                      }}
                                    />
                                  );
                                }
                                return null;
                              })()}
                              <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                                <span>{new Date(message.timestamp || new Date().toISOString()).toLocaleTimeString()}</span>
                                {message.used_web_search && <span>🌐</span>}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  ))}
                  {isLoading && !messages.some(m => m.isStreaming) && (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 bg-purple-600 rounded-full flex items-center justify-center">
                        <Cloud className="w-4 h-4 text-white" />
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Thinking...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input at bottom of chat */}
              <div className={`border-t border-slate-200 bg-white px-4 py-2 flex-shrink-0 ${!showCanvas && nodes.length === 0 ? 'flex justify-center' : ''}`}>
                <div className={`${!showCanvas && nodes.length === 0 ? 'max-w-3xl w-full' : 'w-full'}`}>
                  {/* Stop button when streaming */}
                  {isStreaming && (
                    <div className="mb-2 flex justify-center">
                      <button
                        onClick={stopStreaming}
                        className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                      >
                        <StopCircle className="w-4 h-4" />
                        Stop Generating
                      </button>
                    </div>
                  )}
                  
                  {/* Voice interim text preview */}
                  {isVoiceListening && voiceInterimText && (
                    <div className="mb-2 px-3 py-2 bg-purple-50 border border-purple-200 rounded-lg">
                      <p className="text-purple-700 text-sm italic">"{voiceInterimText}"</p>
                    </div>
                  )}
                  
                  {/* Attachments Preview (chat state) */}
                  {attachments.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${
                            att.status === 'error' ? 'bg-red-50 border border-red-200' : 'bg-slate-100'
                          }`}
                          title={att.error || att.name}
                        >
                          {att.status === 'processing'
                            ? <Loader2 className="w-4 h-4 text-purple-500 animate-spin" />
                            : att.type === 'image' && att.dataUrl
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={att.dataUrl} alt={att.name} className="w-8 h-8 rounded object-cover" />
                              : <FileText className={`w-4 h-4 ${att.status === 'error' ? 'text-red-500' : 'text-slate-500'}`} />}
                          <span className={`truncate max-w-[150px] ${att.status === 'error' ? 'text-red-700' : 'text-slate-700'}`}>{att.name}</span>
                          {att.status === 'ready' && <span className="text-[10px] text-green-600 font-medium">ready</span>}
                          {att.status === 'error' && <span className="text-[10px] text-red-600 font-medium">failed</span>}
                          <button
                            onClick={() => setAttachments(prev => prev.filter(a => a.id !== att.id))}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    {/* Voice Input Button */}
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      disabled={isLoading}
                      className={`p-2.5 rounded-xl transition-all ${
                        isVoiceListening 
                          ? 'bg-red-500 text-white animate-pulse' 
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      } disabled:opacity-50`}
                      title={isVoiceListening ? 'Stop listening' : 'Voice input'}
                    >
                      {isVoiceListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    </button>

                    {/* File Upload */}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.xlsx,.xlsm,.txt,.md,.csv,.json,.yaml,.yml,.log"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading}
                      className="p-2.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all disabled:opacity-50"
                      title="Attach a document (PDF, DOCX, TXT...)"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>

                    {/* Image Upload (vision) */}
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={isLoading}
                      className="p-2.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all disabled:opacity-50"
                      title="Upload an image for Casper to see (diagram, screenshot)"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>

                    {/* Input Form */}
                    <form onSubmit={sendMessage} className="relative flex-1">
                      <textarea
                        value={isVoiceListening ? voiceInterimText : input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                          // Enter without Shift sends the message
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            if ((input.trim() || attachments.some(a => a.status === 'ready')) && !isLoading) {
                              sendMessage(e);
                            }
                          }
                          // Shift+Enter adds a new line (default behavior)
                        }}
                        onPaste={handlePaste}
                        placeholder={isVoiceListening ? "Listening... speak now" : "Ask a follow-up"}
                        className={`w-full px-4 py-2 pr-12 border rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent resize-none min-h-[40px] max-h-[120px] ${
                          isVoiceListening ? 'border-purple-400 bg-purple-50' : 'border-slate-300'
                        }`}
                        disabled={isLoading || isVoiceListening}
                        rows={1}
                        style={{ height: 'auto', minHeight: '40px' }}
                        ref={(el) => {
                          if (el) {
                            el.style.height = 'auto';
                            el.style.height = Math.min(el.scrollHeight, 120) + 'px';
                          }
                        }}
                      />
                      <button
                        type="submit"
                        disabled={isLoading || (!input.trim() && !attachments.some(a => a.status === 'ready')) || isVoiceListening}
                        className="absolute right-3 top-2 p-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                    
                    {/* Architecture History Dropdown - Right side */}
                    <div className="relative" ref={architectureHistoryRef}>
                      <button
                        onClick={() => setShowArchitectureHistory(!showArchitectureHistory)}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border ${
                          savedArchitectures.length > 0 
                            ? 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100' 
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        <History className="w-4 h-4" />
                        <span>{savedArchitectures.length}</span>
                        <ChevronDown className={`w-3 h-3 transition-transform ${showArchitectureHistory ? 'rotate-180' : ''}`} />
                      </button>
                      
                      {/* Dropdown */}
                      <AnimatePresence>
                        {showArchitectureHistory && (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="absolute bottom-full right-0 mb-2 w-72 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden z-50"
                          >
                            <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                              <span className="text-sm font-medium text-slate-700">Saved Architectures</span>
                              {nodes.length > 0 && (
                                <button
                                  onClick={() => saveCurrentArchitecture()}
                                  className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors"
                                >
                                  + Save Current
                                </button>
                              )}
                            </div>
                            {savedArchitectures.length === 0 ? (
                              <div className="p-4 text-center text-sm text-slate-500">
                                No saved architectures yet.<br/>
                                Generate one and click "Save Current"
                              </div>
                            ) : (
                              <div className="max-h-64 overflow-y-auto">
                                {savedArchitectures.map((arch) => (
                                  <button
                                    key={arch.id}
                                    onClick={() => loadSavedArchitecture(arch.id)}
                                    className={`w-full px-4 py-3 text-left hover:bg-purple-50 transition-colors flex items-center justify-between border-b border-slate-100 last:border-0 ${
                                      currentArchitectureId === arch.id ? 'bg-purple-50' : ''
                                    }`}
                                  >
                                    <div>
                                      <div className="text-sm font-medium text-slate-800">{arch.name}</div>
                                      <div className="text-xs text-slate-500">
                                        {arch.nodes.length} services • {new Date(arch.timestamp).toLocaleTimeString()}
                                      </div>
                                    </div>
                                    {currentArchitectureId === arch.id && (
                                      <span className="text-xs px-2 py-0.5 bg-purple-100 text-purple-600 rounded">Active</span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>
            </div>


            {/* Draggable divider: drag left/right to resize chat vs. canvas */}
            {(showCanvas || nodes.length > 0) && (
              <div
                onMouseDown={startDividerDrag}
                role="separator"
                aria-orientation="vertical"
                title="Drag to resize"
                className={`group relative w-1.5 flex-shrink-0 cursor-col-resize ${isDraggingDivider ? 'bg-purple-500' : 'bg-slate-200 hover:bg-purple-400'} transition-colors`}
              >
                {/* Wider invisible hit area for easier grabbing */}
                <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
                {/* Grip handle */}
                <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex h-10 w-1 flex-col items-center justify-center gap-0.5 rounded-full ${isDraggingDivider ? 'bg-white' : 'bg-slate-400 group-hover:bg-white'}`} />
              </div>
            )}

            {/* Right Side: Enhanced Architecture Canvas with Learning Panel */}
            {(showCanvas || nodes.length > 0) && (
              <div className={`flex-1 min-w-0 bg-[#FAFAFA] relative flex flex-col ${isDraggingDivider ? '' : 'transition-all duration-500 ease-in-out'}`}>
                {nodes.length > 0 ? (
                  <EnhancedArchitectureCanvas
                    nodes={nodes}
                    edges={edges}
                    sessionId={sessionId}
                    isBuilding={isStreaming}
                    showLearningPanel={false}
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="text-center px-8 animate-pulse">
                      <div className="text-gray-400 mb-3">
                        <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                        </svg>
                      </div>
                      <h3 className="text-lg font-medium text-gray-700 mb-2">Building Architecture...</h3>
                      <p className="text-sm text-gray-500 max-w-md">
                        Casper is designing your architecture. It will appear here shortly.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Wrap with Suspense for useSearchParams
export default function PreSalesBotPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <PreSalesBotContent />
    </Suspense>
  );
}
