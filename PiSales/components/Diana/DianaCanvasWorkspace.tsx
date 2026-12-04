"use client";

// Shared "Open in Canvas" workspace. Renders the EXACT presales experience —
// the EnhancedArchitectureCanvas (banded layout, role/security bands, Terraform
// switcher) driven by useArchitectureBuilder, plus a faithful Diana chat that
// streams from the same /chat/stream contract used on the /diana page. This is
// mounted by the designer routes when ?load=diana so "Open in Canvas" matches
// the presales canvas 100% and Diana behaves identically.

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Send,
  Loader2,
  Sparkles,
  Download,
  Save,
  ArrowLeft,
  MessageSquare,
  X,
} from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { useArchitectureBuilder } from "@/hooks/useArchitectureBuilder";
import type { GCPNode, GCPEdge } from "@/components/ArchitectureCanvas";

// EnhancedArchitectureCanvas relies on browser-only ReactFlow/Monaco internals.
const EnhancedArchitectureCanvas = dynamic(
  () => import("@/components/Architecture/EnhancedArchitectureCanvas"),
  { ssr: false }
);

// Mirror the presales API base resolution (relative URLs behind nginx in
// Docker, localhost:8000 in `npm run dev`).
const API_BASE_URL =
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_BACKEND_URL ||
      (window.location.port === "3000" ? "http://localhost:8000" : "")
    : "";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isStreaming?: boolean;
}

interface DianaCanvasWorkspaceProps {
  /** Diana backend platform key — routes persona/credits the same as presales. */
  platform?: string;
  /** localStorage key for the persisted session id (per platform). */
  sessionStorageKey?: string;
  /** localStorage key for the persisted conversation id (per platform). */
  convStorageKey?: string;
  /** Where the "Back" button returns to (the originating chat). */
  backHref?: string;
}

const SUGGESTED_PROMPTS = [
  "Design a scalable web app on GCP",
  "Add a caching layer and a CDN",
  "Make it highly available across regions",
  "Add observability and security best practices",
];

export default function DianaCanvasWorkspace({
  platform = "public_diana",
  sessionStorageKey = "diana_public_session_id",
  convStorageKey = "diana_public_conversation_id",
  backHref = "/diana",
}: DianaCanvasWorkspaceProps) {
  const router = useRouter();
  const { user, token } = useAuth();

  const {
    nodes,
    edges,
    isBuilding,
    processStreamChunk,
    loadArchitecture,
    reconcileOrphans,
  } = useArchitectureBuilder();

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [archName, setArchName] = useState("Architecture");
  const [seeded, setSeeded] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const sessionIdRef = useRef<string | null>(null);
  const convIdRef = useRef<number | null>(null);
  const assistantIdxRef = useRef<number>(-1);
  const lastActionIdxRef = useRef<number>(0);
  const sawActionsRef = useRef<boolean>(false);
  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<GCPNode[]>([]);
  const edgesRef = useRef<GCPEdge[]>([]);

  useEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [nodes, edges]);

  // Seed the canvas from the architecture handed over by "Open in Canvas".
  // EnhancedArchitectureCanvas re-applies layoutArchitecture internally, so the
  // banded layout is reproduced regardless of the transferred positions.
  useEffect(() => {
    if (seeded) return;
    try {
      const raw = localStorage.getItem("dianaArchitecture");
      if (raw) {
        const data = JSON.parse(raw) as {
          nodes?: GCPNode[];
          edges?: GCPEdge[];
          name?: string;
          sessionId?: string | null;
          conversationId?: number | null;
        };
        const seedNodes = Array.isArray(data.nodes) ? data.nodes : [];
        const seedEdges = Array.isArray(data.edges) ? data.edges : [];
        if (seedNodes.length > 0) {
          loadArchitecture(seedNodes, seedEdges);
        }
        if (data.name) setArchName(data.name);
        if (data.sessionId) sessionIdRef.current = data.sessionId;
        if (data.conversationId) convIdRef.current = data.conversationId;
        // Consume it so a refresh doesn't reload stale data.
        localStorage.removeItem("dianaArchitecture");
      }
    } catch (err) {
      console.error("Failed to seed Diana canvas:", err);
    }

    // Fall back to the persisted session so the Diana chat continues the same
    // conversation when the handover did not carry one.
    try {
      if (!sessionIdRef.current) {
        const s = localStorage.getItem(sessionStorageKey);
        if (s) sessionIdRef.current = s;
      }
      if (!convIdRef.current) {
        const c = localStorage.getItem(convStorageKey);
        if (c && !Number.isNaN(Number(c))) convIdRef.current = Number(c);
      }
    } catch {
      /* localStorage may be unavailable */
    }

    setSeeded(true);
  }, [seeded, loadArchitecture, sessionStorageKey, convStorageKey]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      const now = Date.now();
      const userMsg: Message = {
        id: `u_${now}`,
        role: "user",
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      const assistantMsg: Message = {
        id: `a_${now}`,
        role: "assistant",
        content: "",
        timestamp: new Date().toISOString(),
        isStreaming: true,
      };
      setMessages((prev) => {
        const next = [...prev, userMsg, assistantMsg];
        assistantIdxRef.current = next.length - 1;
        return next;
      });
      setInput("");
      setIsStreaming(true);
      lastActionIdxRef.current = 0;
      sawActionsRef.current = false;
      abortRef.current = new AbortController();

      const liveNodes = nodesRef.current;
      const liveEdges = edgesRef.current;

      try {
        const res = await fetch(`${API_BASE_URL}/chat/stream`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: "include",
          body: JSON.stringify({
            message: trimmed,
            session_id: sessionIdRef.current,
            conversation_id: convIdRef.current,
            user_email: user?.email,
            platform,
            provider: "gcp",
            current_architecture:
              liveNodes.length > 0
                ? {
                    nodes: liveNodes.map((n) => ({
                      id: n.id,
                      label: n.data?.label,
                      serviceKey: n.data?.serviceKey,
                      cluster: n.data?.cluster,
                      provider: n.data?.provider,
                    })),
                    edges: liveEdges.map((e) => ({
                      source: e.source,
                      target: e.target,
                      label: e.label || e.data?.label,
                    })),
                    summary: `Current architecture has ${liveNodes.length} services: ${liveNodes
                      .map((n) => n.data?.label)
                      .join(", ")}`,
                  }
                : null,
          }),
          signal: abortRef.current.signal,
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullContent = "";
        let buffer = "";

        const processNewActions = () => {
          const matches =
            fullContent.match(/<action>[\s\S]*?<\/action>/g) || [];
          for (let j = lastActionIdxRef.current; j < matches.length; j++) {
            const m = matches[j];
            if (!m) continue;
            processStreamChunk(m);
            sawActionsRef.current = true;
            lastActionIdxRef.current = j + 1;
          }
        };

        const displayText = (final: boolean) =>
          fullContent
            .replace(/<action>[\s\S]*?<\/action>/g, "")
            .replace(final ? /(?!)/ : /<action>[\s\S]*$/g, "")
            .replace(/\n{3,}/g, "\n\n")
            .trim();

        // eslint-disable-next-line no-constant-condition
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? ""; // keep the trailing partial line

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            let data: any;
            try {
              data = JSON.parse(line.slice(6));
            } catch {
              continue;
            }

            if (data.type === "stream.start") {
              if (data.session_id) {
                sessionIdRef.current = data.session_id;
                try {
                  localStorage.setItem(sessionStorageKey, data.session_id);
                } catch {
                  /* ignore */
                }
              }
              if (data.conversation_id) {
                convIdRef.current = data.conversation_id;
                try {
                  localStorage.setItem(
                    convStorageKey,
                    String(data.conversation_id)
                  );
                } catch {
                  /* ignore */
                }
              }
            } else if (data.type === "stream.delta") {
              fullContent += data.content || "";
              processNewActions();
              const disp = displayText(false);
              setMessages((prev) => {
                const u = [...prev];
                const i = assistantIdxRef.current;
                const cur = u[i];
                if (i >= 0 && cur) {
                  u[i] = { ...cur, content: disp, isStreaming: true };
                }
                return u;
              });
            } else if (data.type === "stream.end") {
              processNewActions();
              const disp = displayText(true);
              setMessages((prev) => {
                const u = [...prev];
                const i = assistantIdxRef.current;
                const cur = u[i];
                if (i >= 0 && cur) {
                  u[i] = {
                    ...cur,
                    content: disp,
                    isStreaming: false,
                    timestamp: data.timestamp || new Date().toISOString(),
                  };
                }
                return u;
              });
              if (sawActionsRef.current) {
                // Let edges (added with a 100ms delay in the builder) settle,
                // then connect any orphan service — same safety net as presales.
                setTimeout(() => reconcileOrphans(), 450);
              }
            } else if (data.type === "stream.error") {
              throw new Error(data.error || data.code || "stream error");
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        console.error("Diana chat error:", err);
        setMessages((prev) => {
          const u = [...prev];
          const i = assistantIdxRef.current;
          const cur = u[i];
          if (i >= 0 && cur) {
            u[i] = {
              ...cur,
              content:
                (cur.content ? cur.content + "\n\n" : "") +
                "⚠️ Something went wrong reaching Casper. Please try again.",
              isStreaming: false,
            };
          }
          return u;
        });
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [
      isStreaming,
      token,
      user?.email,
      platform,
      processStreamChunk,
      reconcileOrphans,
      sessionStorageKey,
      convStorageKey,
    ]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const handleExport = useCallback(() => {
    const payload = {
      name: archName,
      nodes: nodesRef.current,
      edges: edgesRef.current,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${archName.replace(/\s+/g, "-").toLowerCase() || "architecture"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [archName]);

  const handleSave = useCallback(async () => {
    if (nodesRef.current.length === 0 || saveState === "saving") return;
    setSaveState("saving");
    try {
      await fetch(`${API_BASE_URL}/architecture/save`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({
          nodes: nodesRef.current,
          edges: edgesRef.current,
          conversation_id: convIdRef.current,
          platform,
        }),
      });
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 2000);
    } catch (err) {
      console.error("Failed to save architecture:", err);
      setSaveState("idle");
    }
  }, [platform, token, saveState]);

  const hasArchitecture = nodes.length > 0;

  const headerCounts = useMemo(
    () => `${nodes.length} services · ${edges.length} connections`,
    [nodes.length, edges.length]
  );

  return (
    <div className="flex h-screen w-full flex-col bg-[#FAFAFA]">
      {/* Top toolbar (designer chrome) */}
      <div className="flex h-14 flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push(backHref)}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="h-6 w-px bg-slate-200" />
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-slate-800">{archName}</span>
            <span className="text-xs text-slate-400">{headerCounts}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={!hasArchitecture}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasArchitecture || saveState === "saving"}
            className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saveState === "saving" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saveState === "saved" ? "Saved" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              chatOpen
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "border border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            <MessageSquare className="h-4 w-4" /> Casper
          </button>
        </div>
      </div>

      {/* Body: canvas + Diana chat */}
      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {hasArchitecture ? (
            <EnhancedArchitectureCanvas
              nodes={nodes}
              edges={edges}
              sessionId={sessionIdRef.current}
              conversationId={convIdRef.current}
              isBuilding={isBuilding}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50">
                <Sparkles className="h-7 w-7 text-orange-500" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800">
                Design with Casper
              </h3>
              <p className="max-w-sm text-sm text-slate-500">
                Ask Casper to design a cloud architecture and it will appear here,
                laid out exactly like the presales canvas.
              </p>
            </div>
          )}
        </div>

        {/* Diana chat panel */}
        {chatOpen && (
          <div className="flex w-[380px] flex-shrink-0 flex-col border-l border-slate-200 bg-white">
            <div className="flex h-12 items-center justify-between border-b border-slate-100 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-500">
                  <Sparkles className="h-3.5 w-3.5 text-white" />
                </div>
                <span className="text-sm font-semibold text-slate-800">Casper</span>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-sm text-slate-500">
                    Ask Casper to refine or extend this architecture.
                  </p>
                  <div className="flex flex-col gap-2">
                    {SUGGESTED_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => sendMessage(p)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-600 transition-colors hover:border-orange-300 hover:bg-orange-50 hover:text-slate-900"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                        m.role === "user"
                          ? "bg-orange-500 text-white"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {m.content || (m.isStreaming ? "…" : "")}
                      {m.isStreaming && m.role === "assistant" && (
                        <Loader2 className="ml-1 inline h-3 w-3 animate-spin" />
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-slate-100 p-3">
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage(input);
                    }
                  }}
                  rows={1}
                  placeholder="Ask Casper to design or change…"
                  className="max-h-32 flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none transition-colors focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                />
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-600 transition-colors hover:bg-slate-300"
                    title="Stop"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendMessage(input)}
                    disabled={!input.trim()}
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                    title="Send"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
