'use client';

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Node, Edge } from '@xyflow/react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp?: string;
  isStreaming?: boolean;
  // Data-URL thumbnails of any images the user attached to this message, so the
  // image stays visible in the chat bubble after sending.
  images?: string[];
  used_web_search?: boolean;
  steps?: Array<{ step: string; description: string; status: string }>;
  token_usage?: {
    input?: number;
    output?: number;
    cached?: number;
    cost?: number;
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
  };
}

interface ArchitectureSnapshot {
  id: string;
  name: string;
  nodes: Node[];
  edges: Edge[];
  timestamp: string;
  messageIndex: number;
  conversationId: number | null;
}

interface DianaState {
  // Architecture state
  nodes: Node[];
  edges: Edge[];
  clusters: string[];
  showCanvas: boolean;
  architectureSnapshots: ArchitectureSnapshot[];
  
  // Chat state
  messages: Message[];
  dianaConversationHistory: Array<{ role: string; content: string }>;
  dianaContext: Record<string, any>;
  isGatheringRequirements: boolean;
  
  // Session state
  sessionId: string | null;
  conversationId: number | null;
}

interface DianaContextType {
  state: DianaState;
  
  // Architecture actions
  setNodes: (nodes: Node[] | ((prev: Node[]) => Node[])) => void;
  setEdges: (edges: Edge[] | ((prev: Edge[]) => Edge[])) => void;
  setClusters: (clusters: string[] | ((prev: string[]) => string[])) => void;
  setShowCanvas: (show: boolean) => void;
  
  // Chat actions
  setMessages: (messages: Message[] | ((prev: Message[]) => Message[])) => void;
  setDianaConversationHistory: (history: Array<{ role: string; content: string }> | ((prev: Array<{ role: string; content: string }>) => Array<{ role: string; content: string }>)) => void;
  setDianaContext: (context: Record<string, any>) => void;
  setIsGatheringRequirements: (gathering: boolean) => void;
  
  // Session actions
  setSessionId: (id: string | null) => void;
  
  // Snapshot actions
  setArchitectureSnapshots: (snapshots: ArchitectureSnapshot[] | ((prev: ArchitectureSnapshot[]) => ArchitectureSnapshot[])) => void;
  setConversationId: (id: number | null) => void;
  
  // Utility actions
  clearAll: () => void;
  loadState: (state: Partial<DianaState>) => void;
}

const initialState: DianaState = {
  nodes: [],
  edges: [],
  clusters: [],
  showCanvas: false,
  architectureSnapshots: [],
  messages: [],
  dianaConversationHistory: [],
  dianaContext: {},
  isGatheringRequirements: true,
  sessionId: null,
  conversationId: null,
};

const DianaContext = createContext<DianaContextType | undefined>(undefined);

export function DianaProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DianaState>(initialState);

  // Architecture setters
  const setNodes = useCallback((nodes: Node[] | ((prev: Node[]) => Node[])) => {
    setState(prev => ({
      ...prev,
      nodes: typeof nodes === 'function' ? nodes(prev.nodes) : nodes
    }));
  }, []);

  const setEdges = useCallback((edges: Edge[] | ((prev: Edge[]) => Edge[])) => {
    setState(prev => ({
      ...prev,
      edges: typeof edges === 'function' ? edges(prev.edges) : edges
    }));
  }, []);

  const setClusters = useCallback((clusters: string[] | ((prev: string[]) => string[])) => {
    setState(prev => ({
      ...prev,
      clusters: typeof clusters === 'function' ? clusters(prev.clusters) : clusters
    }));
  }, []);

  const setShowCanvas = useCallback((show: boolean) => {
    setState(prev => ({ ...prev, showCanvas: show }));
  }, []);

  // Chat setters
  const setMessages = useCallback((messages: Message[] | ((prev: Message[]) => Message[])) => {
    setState(prev => ({
      ...prev,
      messages: typeof messages === 'function' ? messages(prev.messages) : messages
    }));
  }, []);

  const setDianaConversationHistory = useCallback((history: Array<{ role: string; content: string }> | ((prev: Array<{ role: string; content: string }>) => Array<{ role: string; content: string }>)) => {
    setState(prev => ({
      ...prev,
      dianaConversationHistory: typeof history === 'function' ? history(prev.dianaConversationHistory) : history
    }));
  }, []);

  const setDianaContext = useCallback((context: Record<string, any>) => {
    setState(prev => ({ ...prev, dianaContext: context }));
  }, []);

  const setIsGatheringRequirements = useCallback((gathering: boolean) => {
    setState(prev => ({ ...prev, isGatheringRequirements: gathering }));
  }, []);

  // Session setters
  const setSessionId = useCallback((id: string | null) => {
    setState(prev => ({ ...prev, sessionId: id }));
  }, []);

  const setConversationId = useCallback((id: number | null) => {
    setState(prev => ({ ...prev, conversationId: id }));
  }, []);

  // Snapshot setters
  const setArchitectureSnapshots = useCallback((snapshots: ArchitectureSnapshot[] | ((prev: ArchitectureSnapshot[]) => ArchitectureSnapshot[])) => {
    setState(prev => ({
      ...prev,
      architectureSnapshots: typeof snapshots === 'function' ? snapshots(prev.architectureSnapshots) : snapshots
    }));
  }, []);

  // Utility actions
  const clearAll = useCallback(() => {
    setState(initialState);
  }, []);

  const loadState = useCallback((newState: Partial<DianaState>) => {
    setState(prev => ({ ...prev, ...newState }));
  }, []);

  const value: DianaContextType = {
    state,
    setNodes,
    setEdges,
    setClusters,
    setShowCanvas,
    setMessages,
    setDianaConversationHistory,
    setDianaContext,
    setIsGatheringRequirements,
    setSessionId,
    setConversationId,
    setArchitectureSnapshots,
    clearAll,
    loadState,
  };

  return (
    <DianaContext.Provider value={value}>
      {children}
    </DianaContext.Provider>
  );
}

export function useDianaContext() {
  const context = useContext(DianaContext);
  if (context === undefined) {
    throw new Error('useDianaContext must be used within a DianaProvider');
  }
  return context;
}

export { DianaContext };
export type { DianaState, DianaContextType, Message, ArchitectureSnapshot };
