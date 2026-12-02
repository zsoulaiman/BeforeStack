"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send, Loader2, Sparkles, Plus, History, Menu, LogOut,
  LogIn, UserPlus, AlertCircle, FileText, Building2, DollarSign, Target,
  Paperclip, ImageIcon, Mic, MicOff, StopCircle, MoreHorizontal, Pencil, Trash2, X
} from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { useArchitectureBuilder } from "@/hooks/useArchitectureBuilder";
import { Activity } from "lucide-react";
import ArchitecturePreviewCardDark from "@/components/Chat/ArchitecturePreviewCardDark";
import { Node, Edge } from "@xyflow/react";
import type { GCPNode, GCPEdge } from "@/components/ArchitectureCanvas";
import FormattedMessage from "@/components/Chat/FormattedMessage";
import { calculateHierarchicalLayout, assignEdgeAnchors } from '@/lib/diana/layout-utils';
import { detectOpsIntent } from "@/lib/agents/opsIntent";
import { streamOpsRun, type OpsRunState } from "@/lib/agents/opsRun";
import { createDesignRun, recordDesignAction, finalizeDesignRun, type DesignRunState } from "@/lib/agents/designRun";
import OpsTraceCard from "@/components/Diana/OpsTraceCard";
import DesignTraceCard from "@/components/Diana/DesignTraceCard";

const FloatingDots = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.FloatingDots })),
  { ssr: false }
);

const GridPattern = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.GridPattern })),
  { ssr: false }
);

const GlowOrbs = dynamic(
  () => import("@/components/Landing/FloatingElements").then(mod => ({ default: mod.GlowOrbs })),
  { ssr: false }
);

const EnhancedArchitectureCanvas = dynamic(
  () => import("@/components/Architecture/EnhancedArchitectureCanvas"),
  { ssr: false }
);

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isStreaming?: boolean;
  used_web_search?: boolean;
  steps?: Array<{ step: string; description: string; status: string }>;
}

interface Conversation {
  id: string;
  session_id: string;
  title: string;
  preview: string;
}

interface ArchitectureSnapshot {
  id: string;
  name: string;
  nodes: Node[];
  edges: Edge[];
  timestamp: string;
  messageIndex: number;
}

function normalizeConversationArchitecture(rawNodes: unknown, rawEdges: unknown): { nodes: GCPNode[]; edges: GCPEdge[] } {
  const incomingNodes = Array.isArray(rawNodes) ? rawNodes : [];
  const incomingEdges = Array.isArray(rawEdges) ? rawEdges : [];

  const nodes: GCPNode[] = incomingNodes
    .map((n) => n as Record<string, unknown>)
    .filter((n) => typeof n.id === 'string' && n.id.length > 0)
    .map((n) => {
      const id = String(n.id);
      const type = typeof n.type === 'string' ? n.type : '';

      // Support backend Diana schema (cloud-icon)
      const cloudIconRaw = n.cloudIcon;
      if (type === 'cloud-icon' && cloudIconRaw && typeof cloudIconRaw === 'object') {
        const cloudIcon = cloudIconRaw as Record<string, unknown>;
        const provider = String(cloudIcon.provider || 'gcp');
        const serviceKey = String(cloudIcon.name || 'cloud_generic');
        const iconPath = typeof cloudIcon.path === 'string' && cloudIcon.path.length > 0 ? cloudIcon.path : undefined;
        const cluster = String(cloudIcon.category || 'General');
        const label = typeof n.text === 'string' && n.text.length > 0 ? n.text : serviceKey.replace(/_/g, ' ');
        const x = typeof n.x === 'number' ? n.x : Number(n.x || 0);
        const y = typeof n.y === 'number' ? n.y : Number(n.y || 0);

        return {
          id,
          type: 'gcpService',
          position: { x, y },
          data: {
            serviceKey,
            label,
            cluster,
            provider,
            ...(iconPath ? { iconPath } : {}),
          },
        } as GCPNode;
      }

      // ReactFlow schema
      const data = (n.data || {}) as Record<string, unknown>;
      const position = (n.position as { x?: unknown; y?: unknown } | undefined) || {};
      const serviceKey = String(data.serviceKey ?? (data as any).service_key ?? (data as any).key ?? id ?? 'cloud_generic');
      const label = String(data.label ?? (data as any).name ?? serviceKey.replace(/_/g, ' '));
      const cluster = typeof data.cluster === 'string' && data.cluster.length > 0 ? data.cluster : undefined;
      const provider = typeof data.provider === 'string' && data.provider.length > 0 ? data.provider : undefined;
      const iconPath = typeof data.iconPath === 'string' && data.iconPath.length > 0 ? data.iconPath : undefined;
      const spec = typeof data.spec === 'string' && data.spec.length > 0 ? data.spec : undefined;

      return {
        id,
        type: 'gcpService',
        position: {
          x: Number(position.x ?? (n as any).x ?? 0),
          y: Number(position.y ?? (n as any).y ?? 0),
        },
        data: {
          serviceKey,
          label,
          ...(cluster ? { cluster } : {}),
          ...(provider ? { provider } : {}),
          ...(iconPath ? { iconPath } : {}),
          ...(spec ? { spec } : {}),
        },
      } as GCPNode;
    });

  const edges: GCPEdge[] = incomingEdges
    .map((e) => e as Record<string, unknown>)
    .map((e) => {
      const source = String(e.source ?? e.from ?? '');
      const target = String(e.target ?? e.to ?? '');
      const id = typeof e.id === 'string' && e.id.length > 0 ? e.id : `e-${source}-${target}-${Date.now()}`;
      const data = (e.data || {}) as Record<string, unknown>;
      const label =
        typeof data.label === 'string'
          ? data.label
          : typeof e.label === 'string'
            ? String(e.label)
            : '';

      return {
        id,
        source,
        target,
        type: 'custom',
        data: {
          ...(data || {}),
          ...(label ? { label } : {}),
        },
        ...(label ? { label } : {}),
      } as GCPEdge;
    })
    .filter((e) => Boolean(e.source) && Boolean(e.target));

  return { nodes, edges };
}

type DianaMode = "general" | "proposal" | "architecture" | "finops" | "sales";

const modes = [
  { id: "general" as DianaMode, label: "General", icon: Sparkles, description: "General cloud consulting assistance", quickActions: ["Design an architecture", "Explain a service", "Best practices"] },
  { id: "proposal" as DianaMode, label: "Proposal", icon: FileText, description: "Document generation & compliance", quickActions: ["Generate proposal", "Check compliance", "Add executive summary"] },
  { id: "architecture" as DianaMode, label: "Architecture", icon: Building2, description: "Technical design & optimization", quickActions: ["Design microservices", "Optimize reliability", "Security review"] },
  { id: "finops" as DianaMode, label: "Estimation", icon: DollarSign, description: "BOM generation & budget validation", quickActions: ["Generate BOM", "Validate budget", "TCO analysis"] },
  { id: "sales" as DianaMode, label: "Sales", icon: Target, description: "Competitive analysis & positioning", quickActions: ["Competitive analysis", "Handle objections", "Value proposition"] },
];

const API_BASE_URL = typeof window !== 'undefined'
  ? (process.env.NEXT_PUBLIC_BACKEND_URL || (window.location.port === '3000' ? 'http://localhost:8000' : ''))
  : '';

function DianaPageLegacy() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, logout, token } = useAuth();

  // Redirect to login if not authenticated (after auth loading completes)
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/login?redirect=/diana');
    }
  }, [authLoading, isAuthenticated, router]);

  const {
    nodes,
    edges,
    isBuilding,
    processStreamChunk,
    reset: resetArchitecture,
    loadArchitecture,
    reconcileOrphans,
  } = useArchitectureBuilder();
  
  
  const [messages, setMessages] = useState<Message[]>([]);
  // Inline cloud-ops runs, keyed by the assistant message id.
  const [opsRuns, setOpsRuns] = useState<Record<string, OpsRunState>>({});
  // Inline architecture-design build traces, keyed by the assistant message id.
  const [designRuns, setDesignRuns] = useState<Record<string, DesignRunState>>({});
  const opsAbortRef = useRef<AbortController | null>(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showCreditsModal, setShowCreditsModal] = useState(false);
  const [requestCount, setRequestCount] = useState(0);
  const [requestLimit, setRequestLimit] = useState(10);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedMode, setSelectedMode] = useState<DianaMode>("general");
  const [sessionId, setSessionIdState] = useState<string | null>(null);
  const [currentConversationId, setCurrentConversationIdState] = useState<number | null>(null);
  const [architectureSnapshots, setArchitectureSnapshots] = useState<ArchitectureSnapshot[]>([]);
  
  // Context menu and rename dialog state for conversations
  const [contextMenu, setContextMenu] = useState<{
    id: string;
    session_id: string;
    title: string;
    x: number;
    y: number;
  } | null>(null);
  const [renameDialog, setRenameDialog] = useState<{
    id: string;
    session_id: string;
    title: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  
  // Use refs to track latest values to avoid closure issues
  const sessionIdRef = useRef<string | null>(null);
  const conversationIdRef = useRef<number | null>(null);
  
  // Wrapper to keep ref in sync with state
  const setSessionId = useCallback((id: string | null) => {
    sessionIdRef.current = id;
    setSessionIdState(id);
    if (id) {
      localStorage.setItem('diana_public_session_id', id);
    }
  }, []);
  
  const setCurrentConversationId = useCallback((id: number | null) => {
    conversationIdRef.current = id;
    setCurrentConversationIdState(id);
    if (id) {
      localStorage.setItem('diana_public_conversation_id', String(id));
    }
  }, []);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const shouldStopRef = useRef(false);
  const assistantMessageIndexRef = useRef<number>(-1);
  const lastProcessedActionIndexRef = useRef(0);

  // Voice input state
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [voiceInterimText, setVoiceInterimText] = useState('');
  const voiceRecognitionRef = useRef<any>(null);
  const voiceSilenceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // File upload state
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploadedImages, setUploadedImages] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Refs for tracking nodes/edges for snapshot creation
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const sawArchitectureActionsRef = useRef(false);

  useEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [nodes, edges]);

  // Initialize session from localStorage on mount
  useEffect(() => {
    const storedSessionId = localStorage.getItem('diana_public_session_id');
    const storedConvId = localStorage.getItem('diana_public_conversation_id');
    if (storedSessionId) {
      sessionIdRef.current = storedSessionId;
      setSessionIdState(storedSessionId);
    }
    if (storedConvId) {
      const convId = Number.parseInt(storedConvId, 10);
      if (!isNaN(convId)) {
        conversationIdRef.current = convId;
        setCurrentConversationIdState(convId);
      }
    }
  }, []);

  // Create architecture snapshot after architecture actions complete
  const createArchitectureSnapshot = useCallback((messageIndex: number, attempt = 0) => {
    const currentNodes = nodesRef.current;
    const currentEdges = edgesRef.current;
    // Wait for both nodes AND edges to be populated.
    // Edges are added with setTimeout(100ms) in useArchitectureBuilder,
    // so they may lag behind nodes. Retry up to 12 times (3s total).
    if (currentNodes.length === 0 || (currentEdges.length === 0 && attempt < 10)) {
      if (attempt < 12) {
        setTimeout(() => createArchitectureSnapshot(messageIndex, attempt + 1), 250);
      } else if (currentNodes.length > 0) {
        // Final fallback: capture with whatever edges we have (possibly empty)
        console.warn('⚠️ createArchitectureSnapshot: capturing with', currentNodes.length, 'nodes and', currentEdges.length, 'edges after max retries');
        doCapture(messageIndex, currentNodes, currentEdges);
      }
      return;
    }

    console.log('📸 createArchitectureSnapshot: capturing', currentNodes.length, 'nodes,', currentEdges.length, 'edges at attempt', attempt);
    doCapture(messageIndex, currentNodes, currentEdges);
  }, []);

  const doCapture = useCallback((messageIndex: number, currentNodes: any[], currentEdges: any[]) => {
    const snapshotId = `arch_${Date.now()}`;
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
          messageIndex
        }
      ];
    });
  }, []);

  useEffect(() => {
    if (isAuthenticated && user?.email) {
      loadRequestCount();
      loadConversations();
    }
  }, [isAuthenticated, user?.email]);

  const loadRequestCount = async () => {
    if (!user?.email || !token) return;
    try {
      const res = await fetch(`/api/diana/credits`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        const used = Number(data.diana_credits_used || 0);
        const total = Number(data.diana_credits || 10);
        setRequestCount(used);
        setRequestLimit(total);
      }
    } catch (err) {
      console.error("Failed to load request count:", err);
    }
  };

  const loadConversations = async (autoLoadLast: boolean = true) => {
    if (!user?.email || !token) return;
    try {
      // In Docker, nginx routes /api/chat/* straight to the FastAPI backend
      // (bypassing the Next.js proxy), and the backend requires user_email as a
      // query param — so pass it explicitly (same pattern as the platform bot).
      const res = await fetch(`/api/chat/sessions?user_email=${encodeURIComponent(user.email)}&platform=public_diana`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        const convList = data.map((s: any) => ({
          id: String(s.id),
          session_id: s.session_id,
          title: s.title || `Chat ${s.id}`,
          preview: s.preview || '',
        })) || [];
        setConversations(convList);
        
        // Auto-load the most recent conversation on initial page load
        if (autoLoadLast && convList.length > 0 && messages.length === 0 && !currentConversationId) {
          const mostRecent = convList[0];
          loadConversation(Number(mostRecent.id));
        }
      }
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
  };

  // Load a specific conversation with messages and architecture
  const loadConversation = async (conversationId: number) => {
    if (!conversationId) return;
    try {
      setArchitectureSnapshots([]);

      let rawMessages: any[] = [];
      let loadedMessages: Message[] = [];

      // Load messages
      const messagesRes = await fetch(
        `${API_BASE_URL}/conversation/${conversationId}/messages?platform=public_diana`,
        {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (messagesRes.ok) {
        const data = await messagesRes.json();
        rawMessages = data.messages || [];
        loadedMessages = rawMessages.map((msg: any, idx: number) => ({
          id: `msg_${conversationId}_${idx}`,
          role: msg.role?.toLowerCase() === 'user' ? 'user' : 'assistant',
          content: msg.content || '',
          timestamp: msg.created_at || new Date().toISOString(),
          isStreaming: false,
        }));
        setMessages(loadedMessages);
      }

      // Load architecture
      const archRes = await fetch(
        `${API_BASE_URL}/architecture/conversation/${conversationId}?platform=public_diana`,
        {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (archRes.ok) {
        const archData = await archRes.json();
        if (archData.nodes && archData.nodes.length > 0) {
          const normalized = normalizeConversationArchitecture(archData.nodes, archData.edges || []);

          // Use the direct loadArchitecture function for reliable state restoration
          loadArchitecture(normalized.nodes, normalized.edges);

          // Recreate a preview card snapshot so it persists after refresh.
          // Attach it to the last assistant message (or last message as fallback).
          let lastAssistantIndex = -1;
          for (let i = rawMessages.length - 1; i >= 0; i--) {
            const role = (rawMessages[i]?.role || '').toLowerCase();
            if (role === 'assistant') {
              lastAssistantIndex = i;
              break;
            }
          }
          if (lastAssistantIndex < 0) lastAssistantIndex = Math.max(0, rawMessages.length - 1);

          setArchitectureSnapshots([
            {
              id: `arch_${conversationId}_${Date.now()}`,
              name: 'Architecture v1',
              nodes: normalized.nodes,
              edges: normalized.edges,
              timestamp: new Date().toISOString(),
              messageIndex: lastAssistantIndex,
            },
          ]);
        }
      }

      // Set current conversation context
      setCurrentConversationId(conversationId);
      // Clear session ID since we're loading an existing conversation
      setSessionId(null);
    } catch (err) {
      console.error("Failed to load conversation:", err);
    }
  };

  // Save architecture to backend - use refs for latest data (avoids stale closure)
  const saveArchitecture = async (conversationId: number) => {
    const latestNodes = nodesRef.current;
    const latestEdges = edgesRef.current;
    if (!conversationId || latestNodes.length === 0) return;
    console.log('💾 saveArchitecture: saving', latestNodes.length, 'nodes,', latestEdges.length, 'edges for conversation', conversationId);
    try {
      await fetch(`${API_BASE_URL}/architecture/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          nodes: latestNodes,
          edges: latestEdges,
          conversation_id: conversationId,
          platform: 'public_diana',
        }),
      });
    } catch (err) {
      console.error("Failed to save architecture:", err);
    }
  };

  useEffect(() => {
    if (!isStreaming) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isStreaming]);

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

  // File upload handlers
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setUploadedFiles(prev => [...prev, ...files]);
    }
    // Reset input so same file can be selected again
    if (e.target) e.target.value = '';
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      setUploadedImages(prev => [...prev, ...imageFiles]);
    }
    if (e.target) e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    
    const files = Array.from(e.dataTransfer.files);
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    const otherFiles = files.filter(f => !f.type.startsWith('image/'));
    
    if (imageFiles.length > 0) {
      setUploadedImages(prev => [...prev, ...imageFiles]);
    }
    if (otherFiles.length > 0) {
      setUploadedFiles(prev => [...prev, ...otherFiles]);
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const removeImage = (index: number) => {
    setUploadedImages(prev => prev.filter((_, i) => i !== index));
  };

  const stopStreaming = () => {
    shouldStopRef.current = true;
    setIsStreaming(false);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // Drive a multi-agent cloud-ops run for one assistant message: render the
  // live trace card and mirror the synthesized answer into the chat bubble.
  const runOpsForMessage = async (
    message: string,
    assistantId: string,
    history: { role: 'user' | 'assistant'; content: string }[],
  ) => {
    const applyContent = (content: string, streaming: boolean) => {
      setMessages(prev =>
        prev.map(m => (m.id === assistantId ? { ...m, content, isStreaming: streaming } : m)),
      );
    };
    try {
      const streamArgs: Parameters<typeof streamOpsRun>[0] = {
        message,
        history,
        runId: assistantId,
        onState: (s) => {
          setOpsRuns(prev => ({ ...prev, [assistantId]: s }));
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
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (messageText?: string) => {
    const text = messageText || input.trim();
    if (!text || isLoading) return;

    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }

    if (requestCount >= requestLimit) {
      setShowLimitModal(true);
      return;
    }

    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    const assistantMessageId = `msg_${Date.now() + 1}`;
    const placeholderMessage: Message = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };

    setMessages(prev => {
      const updated = [...prev, userMessage, placeholderMessage];
      assistantMessageIndexRef.current = updated.length - 1;
      return updated;
    });
    
    setInput("");
    // Reset textarea height after submission
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
    setIsLoading(true);
    setIsStreaming(true);
    shouldStopRef.current = false;
    lastProcessedActionIndexRef.current = 0;
    sawArchitectureActionsRef.current = false;

    // Cloud operations: a live ops question (cost spike, IAM exposure, cert
    // expiry, incident, drift, …) is handled by the multi-agent backend with an
    // inline trace card, not the normal design chat stream.
    if (detectOpsIntent(text)) {
      const opsHistory = messages
        .filter(m => m.content && (m.role === 'user' || m.role === 'assistant'))
        .slice(-10)
        .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }));
      opsAbortRef.current = new AbortController();
      loadRequestCount();
      await runOpsForMessage(text, assistantMessageId, opsHistory);
      return;
    }

    // Credits are consumed server-side for public_diana. Sync counter from backend.
    loadRequestCount();

    // Create abort controller for this request
    abortControllerRef.current = new AbortController();

    try {
      // Use SSE streaming endpoint - same as platform Diana
      // Use refs to get latest values (avoid stale closure)
      const currentSessionId = sessionIdRef.current;
      const currentConvId = conversationIdRef.current;
      
      const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          message: text,
          session_id: currentSessionId,
          conversation_id: currentConvId,
          user_email: user?.email,
          platform: 'public_diana',
          provider: 'gcp',  // Default to GCP for public Diana
          // Include current architecture state so Diana can see what she designed
          current_architecture: nodes.length > 0 ? {
            nodes: nodes.map(n => ({
              id: n.id,
              label: n.data?.label,
              serviceKey: n.data?.serviceKey,
              cluster: n.data?.cluster,
              provider: n.data?.provider,
            })),
            edges: edges.map(e => ({
              source: e.source,
              target: e.target,
              label: e.label || e.data?.label,
            })),
            summary: `Current architecture has ${nodes.length} services: ${nodes.map(n => n.data?.label).join(', ')}`
          } : null
        }),
        signal: abortControllerRef.current.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        if (shouldStopRef.current) {
          reader.cancel();
          break;
        }

        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              switch (data.type) {
                case 'stream.start':
                  // Always update refs and state with server-provided IDs
                  if (data.session_id) {
                    sessionIdRef.current = data.session_id;
                    setSessionIdState(data.session_id);
                    localStorage.setItem('diana_public_session_id', data.session_id);
                  }
                  if (data.conversation_id) {
                    conversationIdRef.current = data.conversation_id;
                    setCurrentConversationIdState(data.conversation_id);
                    localStorage.setItem('diana_public_conversation_id', String(data.conversation_id));
                  }
                  break;

                case 'stream.delta':
                  fullContent += data.content;

                  // Process action tags as they stream in (same mechanism as platform Diana)
                  const actionMatches = fullContent.match(/<action>[\s\S]*?<\/action>/g) || [];
                  if (actionMatches.length > 0) {
                    console.log('🎯 Found action tags:', actionMatches.length, 'lastProcessed:', lastProcessedActionIndexRef.current);
                  }
                  for (let j = lastProcessedActionIndexRef.current; j < actionMatches.length; j++) {
                    const actionMatch = actionMatches[j];
                    if (!actionMatch) continue;
                    if (j === 0) setShowCanvas(true);
                    processStreamChunk(actionMatch);
                    setDesignRuns(prev => ({ ...prev, [assistantMessageId]: recordDesignAction(prev[assistantMessageId] || createDesignRun(), actionMatch) }));
                    sawArchitectureActionsRef.current = true;
                    lastProcessedActionIndexRef.current = j + 1;
                  }

                  // Strip action tags from display content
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
                  // Ensure any final action tags are processed
                  {
                    const actionMatchesEnd = fullContent.match(/<action>[\s\S]*?<\/action>/g) || [];
                    for (let j = lastProcessedActionIndexRef.current; j < actionMatchesEnd.length; j++) {
                      const actionMatch = actionMatchesEnd[j];
                      if (!actionMatch) continue;
                      if (j === 0) setShowCanvas(true);
                      processStreamChunk(actionMatch);
                      setDesignRuns(prev => ({ ...prev, [assistantMessageId]: recordDesignAction(prev[assistantMessageId] || createDesignRun(), actionMatch) }));
                      sawArchitectureActionsRef.current = true;
                      lastProcessedActionIndexRef.current = j + 1;
                    }
                  }
                  // Finalize the live design build trace for this message.
                  setDesignRuns(prev => (prev[assistantMessageId] ? { ...prev, [assistantMessageId]: finalizeDesignRun(prev[assistantMessageId]!) } : prev));

                  // Strip both complete AND any dangling/unterminated <action> tag
                  // (a truncated response can leave an open tag that would leak).
                  const finalDisplayText = fullContent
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
                        content: finalDisplayText,
                        timestamp: data.timestamp || new Date().toISOString(),
                        used_web_search: data.used_web_search || false,
                        steps: data.steps || [],
                        isStreaming: false
                      };
                    }
                    return updated;
                  });

                  // Create architecture snapshot and save to backend if actions were emitted
                  if (sawArchitectureActionsRef.current && currentConversationId) {
                    const snapshotMsgIndex = assistantMessageIndexRef.current;
                    const convId = currentConversationId;
                    // Deterministic safety net: once edges (added with setTimeout(100ms))
                    // have settled, connect any orphan service so the architecture is
                    // never displayed/saved as disconnected fragments.
                    setTimeout(() => {
                      reconcileOrphans();
                    }, 450);
                    // Delay snapshot creation to allow edges + reconciliation to
                    // propagate through React state → useEffect → refs
                    setTimeout(() => {
                      if (snapshotMsgIndex >= 0) {
                        createArchitectureSnapshot(snapshotMsgIndex);
                      }
                    }, 800);
                    // Save architecture to backend with extra delay for edge refs to stabilize
                    setTimeout(() => {
                      saveArchitecture(convId);
                    }, 1600);
                  }
                  
                  // Reload conversations list after new message
                  loadConversations();
                  // Refresh credits after server-side consumption
                  loadRequestCount();
                  break;

                case 'stream.error':
                  if (data.error === 'CREDITS_EXHAUSTED' || data.code === 'CREDITS_EXHAUSTED') {
                    setShowCreditsModal(true);
                    shouldStopRef.current = true;
                    setIsStreaming(false);
                    setIsLoading(false);
                    return;
                  }
                  throw new Error(data.error);
              }
            } catch (parseError) {
              console.debug('SSE parse error:', parseError);
            }
          }
        }
      }

    } catch (err: any) {
      console.error("Error:", err);
      if (err.name !== 'AbortError') {
        setMessages(prev => {
          const updated = [...prev];
          const idx = assistantMessageIndexRef.current;
          if (idx >= 0 && updated[idx]) {
            updated[idx] = {
              ...updated[idx],
              content: "Sorry, an error occurred. Please try again.",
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const startNewChat = () => {
    setMessages([]);
    // Clear refs and localStorage
    sessionIdRef.current = null;
    conversationIdRef.current = null;
    setSessionIdState(null);
    setCurrentConversationIdState(null);
    localStorage.removeItem('diana_public_session_id');
    localStorage.removeItem('diana_public_conversation_id');
    resetArchitecture();
    setShowCanvas(false);
    setArchitectureSnapshots([]);
  };

  // Handle right-click context menu for conversations
  const handleContextMenu = (e: React.MouseEvent, convId: string, sessionId: string, title: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ id: convId, session_id: sessionId, title, x: e.clientX, y: e.clientY });
  };

  // Close context menu when clicking outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
    return;
  }, [contextMenu]);

  // Delete conversation
  const handleDeleteConversation = async (sessionId: string, convId: string) => {
    if (!user?.email || !token) return;
    if (!confirm('Are you sure you want to delete this conversation?')) return;
    
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/chat/sessions/${sessionId}?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        // If deleting current conversation, clear it
        if (currentConversationId === Number(convId)) {
          startNewChat();
        }
        loadConversations(false);
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
    setContextMenu(null);
  };

  // Rename conversation
  const handleRenameConversation = async () => {
    if (!renameDialog || !user?.email || !token || !renameValue.trim()) return;
    
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/chat/sessions/${renameDialog.session_id}?platform=public_diana`,
        {
          method: 'PUT',
          headers: { 
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ title: renameValue.trim(), user_email: user.email }),
        }
      );
      if (res.ok) {
        loadConversations(false);
      }
    } catch (err) {
      console.error('Failed to rename conversation:', err);
    }
    setRenameDialog(null);
    setRenameValue('');
  };

  const remainingRequests = Math.max(0, requestLimit - requestCount);
  const currentMode = (modes.find(m => m.id === selectedMode) ?? modes[0])!;

  return (
    <div className="h-screen flex bg-[#0a0a0a] relative overflow-hidden">
      {/* Background Elements */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <FloatingDots />
        <GridPattern />
        <GlowOrbs />
      </div>

      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            className="w-64 bg-[#0a0a0a]/80 backdrop-blur-xl border-r border-white/10 flex flex-col relative z-20"
          >
            <div className="p-4 border-b border-white/5">
              <Link href="/" className="flex items-center gap-2 mb-4">
                <Image src="/pisales.svg" alt="PiSales" width={24} height={24} />
                <span className="font-bold text-white">Diana</span>
              </Link>
              <button
                onClick={startNewChat}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white text-sm font-semibold rounded-lg hover:from-orange-600 hover:to-orange-700 transition-all shadow-lg shadow-orange-500/20"
              >
                <Plus className="w-4 h-4" /> New Chat
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <div className="text-xs font-medium text-gray-500 uppercase mb-2 flex items-center gap-1">
                <History className="w-3 h-3" /> Recent
              </div>
              {isAuthenticated ? (
                conversations.length > 0 ? (
                  conversations.slice(0, 10).map((conv) => (
                    <div 
                      key={conv.id}
                      className={`group flex items-center gap-1 px-2 py-2 text-sm rounded-lg hover:bg-white/5 cursor-pointer transition-colors ${
                        currentConversationId === Number(conv.id) 
                          ? 'bg-white/10 text-white border-l-2 border-orange-500' 
                          : 'text-gray-400 hover:text-white'
                      }`}
                      onContextMenu={(e) => handleContextMenu(e, conv.id, conv.session_id, conv.title)}
                    >
                      <button
                        onClick={() => loadConversation(Number(conv.id))}
                        className="flex-1 text-left truncate"
                      >
                        {conv.title}
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleContextMenu(e, conv.id, conv.session_id, conv.title); }}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/10 rounded transition-opacity"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-500 text-center py-4">No conversations yet</p>
                )
              ) : (
                <p className="text-xs text-orange-500/80 text-center py-4">Sign in to see history</p>
              )}
            </div>

            <div className="p-4 border-t border-white/5">
              {isAuthenticated && (
                <div className="bg-white/5 rounded-xl p-3 mb-3 border border-white/10">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-gray-400">Free Requests</span>
                    <span className="font-semibold text-white">{remainingRequests}/{requestLimit}</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <motion.div 
                      className={`h-full rounded-full ${remainingRequests <= 2 ? 'bg-gradient-to-r from-red-500 to-red-600' : 'bg-gradient-to-r from-orange-500 to-orange-400'}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${requestLimit > 0 ? (remainingRequests / requestLimit) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              )}
              {isAuthenticated ? (
                <button onClick={() => { logout(); router.push("/"); }} className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-sm text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              ) : (
                <div className="space-y-2">
                  <Link href="/diana/login" className="flex items-center justify-center gap-2 w-full px-3 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white text-sm font-semibold rounded-lg hover:from-orange-600 hover:to-orange-700 transition-all">
                    <LogIn className="w-4 h-4" /> Sign In
                  </Link>
                  <Link href="/diana/signup" className="flex items-center justify-center gap-2 w-full px-3 py-2.5 bg-white/5 border border-white/10 text-slate-300 text-sm rounded-lg hover:bg-white/10 transition-colors">
                    <UserPlus className="w-4 h-4" /> Create Account
                  </Link>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main */}
      <main className="flex-1 flex flex-col relative z-10">
        <header className="h-14 border-b border-white/10 bg-[#0a0a0a]/80 backdrop-blur-xl flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
              <Menu className="w-5 h-5 text-gray-400 hover:text-white" />
            </button>
            <span className="font-semibold text-white">Diana AI</span>
            {isStreaming && (
              <button 
                onClick={stopStreaming}
                className="flex items-center gap-1 px-2 py-1 bg-red-500/20 text-red-400 text-xs rounded-lg hover:bg-red-500/30 transition-colors"
              >
                <StopCircle className="w-3 h-3" /> Stop
              </button>
            )}
          </div>
          <Link href="/" className="text-sm text-orange-500 hover:text-orange-400 transition-colors font-medium">Back to Home</Link>
        </header>

        <div className="flex-1 flex overflow-hidden">
          <section className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center px-4 py-12">
              {/* Diana Avatar */}
              <motion.div 
                className="relative mb-6"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5 }}
              >
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-orange-500/30 via-red-500/20 to-amber-500/30 p-1 shadow-lg shadow-orange-500/20">
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#1a1f2e] flex items-center justify-center">
                    <Image 
                      src="/Diana.png" 
                      alt="Diana AI" 
                      width={112} 
                      height={112} 
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
                <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 rounded-full border-4 border-[#0a0a0a]" />
              </motion.div>

              <motion.h1 
                className="text-3xl font-bold text-white mb-2"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
              >
                Hi, I'm Diana
              </motion.h1>
              <motion.p 
                className="text-gray-400 text-center max-w-md mb-8"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3 }}
              >
                Your AI-powered Cloud Solutions Architect
              </motion.p>

              {/* Mode Selection */}
              <motion.div 
                className="mb-3 text-sm text-gray-500"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
              >
                Select a mode for specialized assistance
              </motion.div>
              
              <motion.div 
                className="flex flex-wrap justify-center gap-2 mb-4"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.5 }}
              >
                {modes.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setSelectedMode(mode.id)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium transition-all ${
                      selectedMode === mode.id
                        ? 'bg-gradient-to-r from-orange-500/20 via-red-500/20 to-amber-500/20 border-2 border-orange-400/50 text-white shadow-lg shadow-orange-500/20'
                        : 'bg-white/5 border border-white/10 text-gray-400 hover:bg-gradient-to-r hover:from-orange-500/10 hover:to-red-500/10 hover:border-orange-500/30 hover:text-white'
                    }`}
                  >
                    <mode.icon className={`w-4 h-4 ${selectedMode === mode.id ? 'text-orange-400' : ''}`} />
                    {mode.label}
                  </button>
                ))}
              </motion.div>

              <motion.p 
                className="text-sm text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-red-400 mb-8"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
              >
                {currentMode.description}
              </motion.p>

              {/* Quick Actions based on mode */}
              <motion.div 
                className="grid grid-cols-3 gap-3 max-w-lg w-full"
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.7 }}
              >
                {currentMode.quickActions.map((action, i) => (
                  <button 
                    key={i} 
                    onClick={() => handleSend(action)} 
                    className="p-3 bg-gradient-to-br from-orange-500/5 to-red-500/5 border border-orange-500/20 rounded-xl text-sm text-center text-slate-300 hover:from-orange-500/15 hover:to-red-500/15 hover:border-orange-400/40 hover:text-white transition-all shadow-sm hover:shadow-orange-500/10"
                  >
                    {action}
                  </button>
                ))}
              </motion.div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
                  {messages.map((msg, index) => (
                    <motion.div 
                      key={msg.id} 
                      className={`flex gap-4 ${msg.role === "user" ? "justify-end" : "flex-col"}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      {msg.role === "assistant" ? (
                        <>
                          <div className="flex gap-4">
                            <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0 bg-gradient-to-br from-orange-500/30 to-red-500/30 p-0.5 shadow-md shadow-orange-500/10">
                              <Image src="/Diana.png" alt="Diana" width={40} height={40} className="w-full h-full rounded-full object-cover" />
                            </div>
                            <div className="flex-1 max-w-[85%] rounded-2xl px-5 py-4 bg-gradient-to-br from-white/5 to-white/10 border border-white/10 text-slate-100 shadow-lg">
                              <div className="prose prose-sm prose-invert max-w-none
                                prose-headings:text-white prose-headings:font-semibold prose-headings:mt-4 prose-headings:mb-2
                                prose-h1:text-xl prose-h2:text-lg prose-h3:text-base
                                prose-p:text-slate-300 prose-p:leading-relaxed prose-p:my-2
                                prose-a:text-orange-400 prose-a:no-underline hover:prose-a:underline
                                prose-code:text-orange-300 prose-code:bg-orange-500/10 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md
                                prose-pre:bg-black/30 prose-pre:border prose-pre:border-white/10
                                prose-blockquote:border-l-2 prose-blockquote:border-orange-400 prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-orange-300
                              ">
                                {opsRuns[msg.id] && <OpsTraceCard run={opsRuns[msg.id]!} />}
                                {designRuns[msg.id] && <DesignTraceCard run={designRuns[msg.id]!} />}
                                {msg.content ? (
                                  <FormattedMessage content={msg.content} isStreaming={Boolean(msg.isStreaming)} />
                                ) : msg.isStreaming && !opsRuns[msg.id] && !designRuns[msg.id] ? (
                                  <div className="flex items-center gap-2 text-slate-400">
                                    <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
                                    <span>Diana is thinking...</span>
                                  </div>
                                ) : null}
                                {msg.isStreaming && msg.content && (
                                  <span className="inline-block w-1.5 h-4 bg-gradient-to-b from-orange-400 to-red-500 rounded-sm animate-pulse ml-0.5" />
                                )}
                              </div>
                            </div>
                          </div>
                          {/* Architecture preview cards for this message */}
                          {(() => {
                            const messageSnapshots = architectureSnapshots.filter(s => s.messageIndex === index);
                            if (messageSnapshots.length > 0) {
                              return (
                                <div className="mt-4 space-y-3">
                                  {messageSnapshots.map((snapshot, snapIdx) => (
                                    <ArchitecturePreviewCardDark
                                      key={snapshot.id}
                                      name={snapshot.name}
                                      nodes={snapshot.nodes}
                                      edges={snapshot.edges}
                                      timestamp={snapshot.timestamp}
                                      isLatest={snapIdx === messageSnapshots.length - 1}
                                      version={`v${architectureSnapshots.indexOf(snapshot) + 1}`}
                                      onView={() => {
                                        setShowCanvas(true);
                                      }}
                                      onMoveToCanvas={() => {
                                        if (!token || !user?.email) {
                                          setShowAuthModal(true);
                                          return;
                                        }

                                        (async () => {
                                          try {
                                            // Use snapshot edges, but fall back to current refs if snapshot has none
                                            const snapshotEdges = (snapshot.edges?.length ?? 0) > 0
                                              ? snapshot.edges
                                              : edgesRef.current;
                                            console.log('🚀 Diana onMoveToCanvas - snapshot edges:', snapshot.edges?.length, 'using:', snapshotEdges?.length);
                                            // Apply smart hierarchical layout before saving
                                            const { nodes: layoutedNodes, edges: layoutedEdges } = calculateHierarchicalLayout(
                                              snapshot.nodes as Node[],
                                              snapshotEdges as Edge[]
                                            );
                                            console.log('🚀 After layout - edges:', layoutedEdges?.length);
                                            // Apply edge anchors for proper routing
                                            const anchoredEdges = assignEdgeAnchors(layoutedNodes, layoutedEdges);
                                            console.log('🚀 After anchoring - edges:', anchoredEdges?.length, anchoredEdges);

                                            const res = await fetch(
                                              `/api/designer/architectures?user_email=${encodeURIComponent(user.email)}&platform=public_diana`,
                                              {
                                                method: 'POST',
                                                headers: {
                                                  'Content-Type': 'application/json',
                                                  Authorization: `Bearer ${token}`,
                                                },
                                                body: JSON.stringify({
                                                  name: snapshot.name,
                                                  shapes: layoutedNodes,
                                                  connections: anchoredEdges,
                                                }),
                                              }
                                            );

                                            if (!res.ok) {
                                              const err = (await res.json().catch(() => ({}))) as { error?: string };
                                              throw new Error(err.error || `Failed to create architecture (${res.status})`);
                                            }

                                            const created = (await res.json()) as { id?: number };
                                            if (!created?.id) {
                                              throw new Error('Failed to create architecture');
                                            }

                                            // Stage the exact snapshot so the canvas workspace
                                            // (rendered on ?load=diana) reproduces the presales
                                            // banded layout 100%. The DB row above keeps it in
                                            // "My Architectures"; session continuity comes from the
                                            // diana_public_* localStorage keys the chat maintains.
                                            localStorage.setItem(
                                              'dianaArchitecture',
                                              JSON.stringify({
                                                nodes: snapshot.nodes,
                                                edges: snapshot.edges,
                                                name: snapshot.name,
                                              })
                                            );
                                            router.push('/diana/designer?load=diana');
                                          } catch (err) {
                                            console.error('Failed to move architecture to designer:', err);
                                            alert('Failed to open canvas. Please try again.');
                                          }
                                        })();
                                      }}
                                      onDownload={() => {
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
                            return null;
                          })()}
                        </>
                      ) : (
                        <div className="max-w-[75%] rounded-2xl px-4 py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/20">
                          <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      )}
                    </motion.div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Voice interim display */}
            {isVoiceListening && voiceInterimText && (
              <div className="border-t border-white/5 bg-[#0a0a0a] px-4 py-2">
                <div className="max-w-3xl mx-auto flex items-center gap-2">
                  <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-sm text-slate-400 italic">{voiceInterimText}</span>
                </div>
              </div>
            )}

            {/* Input Area */}
            <div 
              className="border-t border-white/10 bg-[#0a0a0a]/80 backdrop-blur-xl p-4"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="max-w-3xl mx-auto">
                {/* Uploaded files preview */}
                {(uploadedFiles.length > 0 || uploadedImages.length > 0) && (
                  <div className="mb-3 flex flex-wrap gap-2">
                    {uploadedImages.map((file, idx) => (
                      <div key={`img-${idx}`} className="relative group">
                        <div className="w-16 h-16 rounded-lg overflow-hidden border border-white/20 bg-white/5">
                          <Image
                            src={URL.createObjectURL(file)}
                            alt={file.name}
                            width={64}
                            height={64}
                            unoptimized
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <button
                          onClick={() => removeImage(idx)}
                          className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {uploadedFiles.map((file, idx) => (
                      <div key={`file-${idx}`} className="relative group flex items-center gap-2 px-3 py-2 rounded-lg border border-white/20 bg-white/5">
                        <FileText className="w-4 h-4 text-orange-400" />
                        <span className="text-xs text-slate-300 max-w-[100px] truncate">{file.name}</span>
                        <button
                          onClick={() => removeFile(idx)}
                          className="w-4 h-4 bg-red-500 rounded-full flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Drag overlay */}
                {isDragOver && (
                  <div className="absolute inset-0 bg-orange-500/10 border-2 border-dashed border-orange-500 rounded-2xl flex items-center justify-center z-10 pointer-events-none">
                    <div className="text-center">
                      <ImageIcon className="w-8 h-8 text-orange-500 mx-auto mb-2" />
                      <p className="text-sm text-orange-400">Drop files here</p>
                    </div>
                  </div>
                )}

                <div className={`flex items-end gap-3 bg-white/5 border rounded-2xl p-3 focus-within:border-orange-500/50 focus-within:ring-1 focus-within:ring-orange-500/20 transition-all ${isDragOver ? 'border-orange-500' : 'border-white/10'}`}>
                  {/* Hidden file inputs */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileSelect}
                    accept=".pdf,.doc,.docx,.txt,.json,.yaml,.yml,.md"
                  />
                  <input
                    ref={imageInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      // Auto-resize textarea
                      e.target.style.height = 'auto';
                      e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px';
                    }}
                    onPaste={(e) => {
                      // Resize after paste
                      setTimeout(() => {
                        const target = e.target as HTMLTextAreaElement;
                        target.style.height = 'auto';
                        target.style.height = Math.min(target.scrollHeight, 200) + 'px';
                      }, 0);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={`Ask Diana (${currentMode.label} Mode)...`}
                    rows={1}
                    className="flex-1 bg-transparent border-none outline-none resize-none px-1 py-1 text-sm text-white placeholder-slate-500 whitespace-pre-wrap overflow-y-auto max-h-[200px]"
                  />
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="p-2 text-slate-400 hover:text-slate-300 transition-colors"
                      title="Attach files"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={() => imageInputRef.current?.click()}
                      className="p-2 text-slate-400 hover:text-slate-300 transition-colors"
                      title="Upload images"
                    >
                      <ImageIcon className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={toggleVoiceInput}
                      className={`p-2 transition-colors ${isVoiceListening ? 'text-red-400 animate-pulse' : 'text-slate-400 hover:text-slate-300'}`}
                    >
                      {isVoiceListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    </button>
                    <button
                      onClick={() => handleSend()}
                      disabled={!input.trim() || isLoading}
                      className={`p-2.5 rounded-xl transition-all ${
                        input.trim() && !isLoading 
                          ? "bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-500/30 hover:from-orange-600 hover:to-orange-700" 
                          : "bg-white/10 text-slate-500"
                      }`}
                    >
                      {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {showCanvas && (
            <aside className="w-[45%] bg-white border-l border-gray-200">
              {nodes.length > 0 ? (
                <div className="h-full relative">
                  {/* Dark overlay header */}
                  <div className="absolute top-0 left-0 right-0 z-10 bg-white h-12 flex items-center px-4 border-b border-gray-200">
                    <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">Architecture Canvas</span>
                    <div className="ml-auto flex items-center gap-2">
                      <span className="text-xs text-slate-500">{nodes.length} services</span>
                      <span className="text-xs text-slate-500">•</span>
                      <span className="text-xs text-slate-500">{edges.length} connections</span>
                    </div>
                  </div>
                  <EnhancedArchitectureCanvas
                    nodes={nodes as any}
                    edges={edges as any}
                    sessionId={sessionId}
                    conversationId={currentConversationId}
                    isBuilding={isStreaming}
                    showLearningPanel={false}
                  />
                </div>
              ) : (
                <div className="h-full flex items-center justify-center bg-white">
                  <div className="text-center px-8 animate-pulse">
                    <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-orange-50 flex items-center justify-center border border-orange-100">
                      <Building2 className="w-8 h-8 text-orange-500" />
                    </div>
                    <h3 className="text-lg font-medium text-slate-900 mb-2">Building Architecture...</h3>
                    <p className="text-sm text-slate-500 max-w-md">
                      Diana is designing your architecture. It will appear here shortly.
                    </p>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      </main>

      {/* Auth Modal */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4" 
            onClick={() => setShowAuthModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }} 
              className="bg-[#0d1221] border border-white/10 rounded-2xl p-6 max-w-sm w-full shadow-2xl" 
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center">
                <div className="w-14 h-14 bg-gradient-to-br from-orange-500/20 to-orange-600/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <LogIn className="w-7 h-7 text-orange-500" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Sign in to continue</h3>
                <p className="text-sm text-slate-400 mb-6">Create a free account to chat with Diana.</p>
                <div className="space-y-3">
                  <Link href="/diana/signup" className="block w-full py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-semibold rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all">
                    Create Free Account
                  </Link>
                  <Link href="/diana/login" className="block w-full py-3 bg-white/5 border border-white/10 text-white font-semibold rounded-xl hover:bg-white/10 transition-colors">
                    Sign In
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Token Purchase Modal */}
      <AnimatePresence>
        {showLimitModal && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4" 
            onClick={() => setShowLimitModal(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }} 
              className="bg-[#0d1221] border border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl" 
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-gradient-to-br from-amber-500/20 to-amber-600/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-7 h-7 text-amber-500" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Out of tries</h3>
                <p className="text-sm text-slate-400">You've used all your free requests. Purchase more tries to continue chatting with Diana.</p>
              </div>

              <div className="space-y-3 mb-4">
                <button className="w-full flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-orange-500/30 transition-all group">
                  <div className="text-left">
                    <div className="font-semibold text-white">50 Tries</div>
                    <div className="text-xs text-slate-500">$0.30 per try</div>
                  </div>
                  <div className="text-lg font-bold text-orange-500">$15</div>
                </button>

                <button className="w-full flex items-center justify-between p-4 bg-gradient-to-r from-orange-500/10 to-orange-600/5 border-2 border-orange-500/30 rounded-xl hover:from-orange-500/20 hover:to-orange-600/10 transition-all relative">
                  <span className="absolute -top-2 left-4 px-2 py-0.5 bg-orange-500 text-white text-xs font-semibold rounded">Popular</span>
                  <div className="text-left">
                    <div className="font-semibold text-white">100 Tries</div>
                    <div className="text-xs text-slate-500">$0.25 per try</div>
                  </div>
                  <div className="text-lg font-bold text-orange-500">$25</div>
                </button>

                <button className="w-full flex items-center justify-between p-4 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 hover:border-orange-500/30 transition-all">
                  <div className="text-left">
                    <div className="font-semibold text-white">200 Tries</div>
                    <div className="text-xs text-slate-500">$0.20 per try</div>
                  </div>
                  <div className="text-lg font-bold text-orange-500">$40</div>
                </button>

                <div className="relative">
                  <div className="w-full p-4 bg-white/5 border border-white/10 rounded-xl">
                    <div className="flex items-center justify-between mb-3">
                      <div className="font-semibold text-white">Custom Amount</div>
                      <div className="text-xs text-slate-500">$0.16 per try</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">$</span>
                      <input 
                        type="number" 
                        min="50" 
                        placeholder="50" 
                        className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-orange-500/50"
                      />
                      <span className="text-xs text-slate-500 whitespace-nowrap">min $50</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-2">≈ 312+ tries</div>
                  </div>
                </div>
              </div>

              <button className="w-full py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-semibold rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all mb-3">
                Purchase Tries
              </button>
              <button onClick={() => setShowLimitModal(false)} className="w-full text-sm text-slate-500 hover:text-slate-300 transition-colors">
                Maybe Later
              </button>
            </motion.div>
          </motion.div>
        )}

        {/* Credits Exhausted Modal */}
        {showCreditsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setShowCreditsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#0d1221] border border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-center mb-5">
                <div className="w-14 h-14 bg-gradient-to-br from-amber-500/20 to-amber-600/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Activity className="w-7 h-7 text-amber-500" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Out of credits</h3>
                <p className="text-sm text-slate-400">You've used all your credits. Request a recharge to continue chatting with Diana.</p>
              </div>
              <div className="space-y-3">
                <button
                  onClick={async () => {
                    try {
                      await fetch(`${API_BASE_URL}/api/public/payments/request`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ credits: 100, amount: 0, currency: 'USD', note: 'Request recharge from public Diana' }),
                      });
                      setShowCreditsModal(false);
                    } catch {}
                  }}
                  className="w-full py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white font-semibold rounded-xl hover:from-orange-600 hover:to-orange-700 transition-all"
                >
                  Request Recharge
                </button>
                <button
                  onClick={() => setShowCreditsModal(false)}
                  className="w-full text-sm text-slate-500 hover:text-slate-300 transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Context Menu for Conversations */}
        {contextMenu && (
          <div
            className="fixed z-[100] bg-[#1a1a2e] rounded-xl shadow-xl border border-white/10 py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 border-b border-white/10">
              <p className="text-xs text-gray-400 truncate">{contextMenu.title}</p>
            </div>
            <button
              onClick={() => {
                setRenameDialog({ id: contextMenu.id, session_id: contextMenu.session_id, title: contextMenu.title });
                setRenameValue(contextMenu.title);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-200 hover:bg-white/10 transition-colors"
            >
              <Pencil className="w-4 h-4" />
              Rename
            </button>
            <button
              onClick={() => handleDeleteConversation(contextMenu.session_id, contextMenu.id)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        )}

        {/* Rename Dialog */}
        {renameDialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => { setRenameDialog(null); setRenameValue(''); }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-[#0d1221] border border-white/10 rounded-2xl shadow-2xl w-full max-w-md mx-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
                <h3 className="text-lg font-semibold text-white">Rename Conversation</h3>
                <button
                  onClick={() => { setRenameDialog(null); setRenameValue(''); }}
                  className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-400" />
                </button>
              </div>
              <div className="p-6">
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleRenameConversation(); }}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-white placeholder-gray-500"
                  placeholder="Enter new name..."
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-3 px-6 py-4 border-t border-white/10">
                <button
                  onClick={() => { setRenameDialog(null); setRenameValue(''); }}
                  className="px-4 py-2 text-sm font-medium text-gray-400 hover:bg-white/10 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleRenameConversation}
                  className="px-4 py-2 text-sm font-medium bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg hover:from-orange-600 hover:to-orange-700 transition-colors"
                >
                  Save
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function DianaPage() {
  return <DianaPageLegacy />;
}
