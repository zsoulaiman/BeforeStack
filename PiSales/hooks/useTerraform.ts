'use client';

// Drives the Terraform view: the architecture (nodes/edges) is the source of
// truth, so Terraform auto-generates and stays in sync. Manual IDE edits are
// allowed, flagged "dirty", and auto-saved to localStorage (keyed by the design
// signature) so they survive reloads and are restored automatically. When the
// architecture changes while dirty we surface an "out of date" state instead of
// silently clobbering edits; the user reconciles via Regenerate (diff first).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateTerraform } from '@/lib/terraform/generate';
import type {
  GenerateOptions,
  TerraformFile,
  TfArchEdge,
  TfArchNode,
} from '@/lib/terraform/types';

/** Infracost cost result attached to an AI generation (or not_configured). */
export interface AiCost {
  mode: string;
  ok?: boolean;
  currency?: string;
  monthly_cost?: number | null;
  reason?: string;
  error?: string;
}

/** Checkov/Trivy security result attached to an AI generation. */
export interface AiSecurity {
  mode: string;
  ok?: boolean;
  passed?: number;
  failed?: number;
  findings?: Array<{ id?: string; name?: string; tool?: string; severity?: string; resource?: string }>;
  reason?: string;
  error?: string;
}

const OPTS_STORAGE_KEY = 'diana.terraform.options.v1';

const DEFAULT_OPTIONS: GenerateOptions = {
  projectId: '',
  region: 'us-central1',
  zone: 'us-central1-a',
  environment: 'dev',
  namePrefix: 'app',
  domain: '',
  stateBucket: '',
};

function loadOptions(): GenerateOptions {
  if (typeof window === 'undefined') return { ...DEFAULT_OPTIONS };
  try {
    const raw = window.localStorage.getItem(OPTS_STORAGE_KEY);
    if (raw) return { ...DEFAULT_OPTIONS, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_OPTIONS };
}

const EDITS_STORAGE_PREFIX = 'diana.terraform.edits.v1';

function hashSig(sig: string): string {
  let h = 5381;
  for (let i = 0; i < sig.length; i++) h = ((h << 5) + h) ^ sig.charCodeAt(i);
  return (h >>> 0).toString(36);
}

function editsKey(sig: string): string {
  return `${EDITS_STORAGE_PREFIX}:${hashSig(sig)}`;
}

function loadEdits(sig: string): TerraformFile[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(editsKey(sig));
    if (raw) {
      const parsed = JSON.parse(raw) as { files?: TerraformFile[] };
      if (Array.isArray(parsed?.files) && parsed.files.length) return parsed.files;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function saveEdits(sig: string, files: TerraformFile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(editsKey(sig), JSON.stringify({ sig, files, ts: Date.now() }));
  } catch {
    /* ignore */
  }
}

function clearEdits(sig: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(editsKey(sig));
  } catch {
    /* ignore */
  }
}

/** Stable signature of the design + options so we only regenerate on change. */
function signature(nodes: TfArchNode[], edges: TfArchEdge[], opts: GenerateOptions): string {
  const n = nodes
    .map((x) => `${x.id}:${x.data?.serviceKey || ''}:${x.data?.label || ''}:${x.data?.cluster || ''}`)
    .sort()
    .join('|');
  const e = edges
    .map((x) => `${x.source}>${x.target}:${x.label || ''}`)
    .sort()
    .join('|');
  return `${JSON.stringify(opts)}#${n}#${e}`;
}

export interface UseTerraformResult {
  /** current (possibly hand-edited) files shown in the IDE */
  files: TerraformFile[];
  /** freshly generated files from the current architecture (for diffing) */
  freshFiles: TerraformFile[];
  warnings: string[];
  stats: { services: number; mapped: number; unmapped: number };
  options: GenerateOptions;
  setOptions: (next: Partial<GenerateOptions>) => void;
  /** true when the user has manually edited the generated output */
  dirty: boolean;
  /** true when the architecture changed while edits were pending */
  outOfDate: boolean;
  /** auto-save status of manual edits */
  saveState: 'idle' | 'saving' | 'saved';
  activeFileName: string;
  setActiveFileName: (name: string) => void;
  /** apply a manual edit to one file (marks dirty, auto-saves) */
  updateFileContent: (name: string, content: string) => void;
  /** force-persist pending edits immediately (e.g. Ctrl+S) */
  flushSave: () => void;
  /** overwrite the IDE buffer from the architecture (source of truth) */
  regenerate: () => void;
  /** true while Diana (AI) is generating Terraform */
  aiBusy: boolean;
  /** source of the current buffer when AI-generated, else null */
  aiSource: 'diana' | 'deterministic' | null;
  /** warnings from the last AI generation */
  aiWarnings: string[];
  /** error from the last AI generation, if any */
  aiError: string | null;
  /** Infracost cost result from the last AI generation (or null) */
  aiCost: AiCost | null;
  /** Checkov/Trivy security result from the last AI generation (or null) */
  aiSecurity: AiSecurity | null;
  /** generate broad, multi-cloud, best-practice Terraform via Diana (on-demand);
   *  pass { stage: true } to stage the result for a confirm-diff instead of applying */
  aiGenerate: (opts?: { stage?: boolean }) => Promise<void>;
  /** files Diana generated but not yet applied (pending a confirm-diff) */
  aiPendingFiles: TerraformFile[] | null;
  /** apply the staged Diana output, replacing the current buffer */
  applyAiPending: () => void;
  /** discard the staged Diana output, keeping current edits */
  discardAiPending: () => void;
}

export function useTerraform(
  nodes: TfArchNode[],
  edges: TfArchEdge[],
  enabled = true,
): UseTerraformResult {
  const [options, setOptionsState] = useState<GenerateOptions>(loadOptions);
  const [files, setFiles] = useState<TerraformFile[]>([]);
  const [dirty, setDirty] = useState(false);
  const [outOfDate, setOutOfDate] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [activeFileName, setActiveFileName] = useState('main.tf');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSource, setAiSource] = useState<'diana' | 'deterministic' | null>(null);
  const [aiWarnings, setAiWarnings] = useState<string[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCost, setAiCost] = useState<AiCost | null>(null);
  const [aiSecurity, setAiSecurity] = useState<AiSecurity | null>(null);
  const [aiPending, setAiPending] = useState<
    { files: TerraformFile[]; source: 'diana' | 'deterministic'; warnings: string[] } | null
  >(null);

  const sig = useMemo(() => signature(nodes, edges, options), [nodes, edges, options]);

  // Always-fresh generation from the current architecture (source of truth).
  const fresh = useMemo(
    () => generateTerraform(nodes, edges, options),
    [nodes, edges, options],
  );

  const lastAppliedSig = useRef<string>('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sigRef = useRef<string>('');
  const filesRef = useRef<TerraformFile[]>([]);

  useEffect(() => {
    sigRef.current = sig;
  }, [sig]);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Sync the IDE buffer when the design/options change (debounced). If the user
  // has unsaved manual edits, don't overwrite — flag out-of-date instead.
  useEffect(() => {
    if (!enabled) return;
    if (sig === lastAppliedSig.current) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      // Restore any auto-saved manual edits for this exact design signature.
      const savedEdits = loadEdits(sig);
      if (savedEdits) {
        setFiles(savedEdits);
        setDirty(true);
        setOutOfDate(false);
        setSaveState('saved');
        lastAppliedSig.current = sig;
        return;
      }
      if (dirty) {
        setOutOfDate(true);
        return;
      }
      setFiles(fresh.files);
      lastAppliedSig.current = sig;
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [sig, fresh, dirty, enabled]);

  // Keep the active file valid as files appear/disappear.
  useEffect(() => {
    if (files.length === 0) return;
    if (!files.some((f) => f.name === activeFileName)) {
      const preferred = files.find((f) => f.name.endsWith('.tf')) || files[0];
      if (preferred) setActiveFileName(preferred.name);
    }
  }, [files, activeFileName]);

  // Any design/options change invalidates an AI-generated buffer; the instant
  // local preview takes over until the user runs Diana again.
  useEffect(() => {
    setAiSource(null);
    setAiWarnings([]);
    setAiError(null);
    setAiPending(null);
  }, [sig]);

  const setOptions = useCallback((next: Partial<GenerateOptions>) => {
    setOptionsState((prev) => {
      const merged = { ...prev, ...next };
      try {
        window.localStorage.setItem(OPTS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
      return merged;
    });
  }, []);

  const updateFileContent = useCallback((name: string, content: string) => {
    setDirty(true);
    setSaveState('saving');
    setFiles((prev) => prev.map((f) => (f.name === name ? { ...f, content } : f)));
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(() => {
      saveEdits(sigRef.current, filesRef.current);
      setSaveState('saved');
    }, 500);
  }, []);

  const flushSave = useCallback(() => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    saveEdits(sigRef.current, filesRef.current);
    setSaveState('saved');
  }, []);

  const regenerate = useCallback(() => {
    if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
    clearEdits(sig);
    setFiles(fresh.files);
    setDirty(false);
    setOutOfDate(false);
    setSaveState('idle');
    lastAppliedSig.current = sig;
  }, [fresh, sig]);

  // On-demand: ask Diana (backend LLM) for broad, multi-cloud, best-practice
  // Terraform covering ANY service. Falls back to the instant local generator
  // on error so the IDE never ends up empty.
  const applyAiResult = useCallback(
    (aiFiles: TerraformFile[], source: 'diana' | 'deterministic', aiWarn: string[]) => {
      if (saveDebounceRef.current) clearTimeout(saveDebounceRef.current);
      clearEdits(sig);
      setFiles(aiFiles);
      setDirty(false);
      setOutOfDate(false);
      setSaveState('idle');
      lastAppliedSig.current = sig;
      setAiSource(source);
      setAiWarnings(aiWarn);
    },
    [sig],
  );

  const aiGenerate = useCallback(
    async (genOpts?: { stage?: boolean }) => {
      if (!nodes || nodes.length === 0) return;
      setAiBusy(true);
      setAiError(null);
      try {
        const res = await fetch('/api/architecture/terraform', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nodes, edges, options }),
        });
        if (!res.ok) {
          const msg = await res.text().catch(() => '');
          throw new Error(`Diana generation failed (${res.status})${msg ? `: ${msg.slice(0, 160)}` : ''}`);
        }
        const data = await res.json();
        const rawFiles: unknown[] = Array.isArray(data?.files) ? (data.files as unknown[]) : [];
        const aiFiles: TerraformFile[] = rawFiles
          .filter((f): f is { name: string; content: string; language?: string } => {
            const x = f as { name?: unknown; content?: unknown };
            return typeof x?.name === 'string' && typeof x?.content === 'string';
          })
          .map((f) => ({
            name: f.name,
            content: f.content,
            language:
              f.language === 'yaml' || f.language === 'go' || f.language === 'markdown'
                ? (f.language as TerraformFile['language'])
                : f.name.endsWith('.md')
                  ? 'markdown'
                  : f.name.endsWith('.yml') || f.name.endsWith('.yaml')
                    ? 'yaml'
                    : 'hcl',
          }));
        if (aiFiles.length === 0) throw new Error('Diana returned no files');
        const source: 'diana' | 'deterministic' =
          data?.source === 'deterministic' ? 'deterministic' : 'diana';
        const aiWarn: string[] = Array.isArray(data?.warnings) ? data.warnings.map(String) : [];
        setAiCost((data?.cost as AiCost) ?? null);
        setAiSecurity((data?.security as AiSecurity) ?? null);
        if (genOpts?.stage) {
          setAiPending({ files: aiFiles, source, warnings: aiWarn });
        } else {
          applyAiResult(aiFiles, source, aiWarn);
        }
      } catch (e) {
        setAiError(e instanceof Error ? e.message : 'Diana generation failed');
      } finally {
        setAiBusy(false);
      }
    },
    [nodes, edges, options, applyAiResult],
  );

  const applyAiPending = useCallback(() => {
    if (!aiPending) return;
    applyAiResult(aiPending.files, aiPending.source, aiPending.warnings);
    setAiPending(null);
  }, [aiPending, applyAiResult]);

  const discardAiPending = useCallback(() => setAiPending(null), []);

  return {
    files,
    freshFiles: fresh.files,
    warnings: fresh.warnings,
    stats: fresh.stats,
    options,
    setOptions,
    dirty,
    outOfDate,
    saveState,
    activeFileName,
    setActiveFileName,
    updateFileContent,
    flushSave,
    regenerate,
    aiBusy,
    aiSource,
    aiWarnings,
    aiError,
    aiCost,
    aiSecurity,
    aiGenerate,
    aiPendingFiles: aiPending?.files ?? null,
    applyAiPending,
    discardAiPending,
  };
}
