"use client";

import React, { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { 
  Shield, Zap, DollarSign, AlertTriangle, CheckCircle, 
  Lightbulb, ListChecks, Cpu, Database, Globe, Lock
} from "lucide-react";
import CollapsibleSection from "./CollapsibleSection";

interface FormattedMessageProps {
  content: string;
  isStreaming?: boolean;
}

interface ParsedSection {
  type: "text" | "requirements" | "recommendations" | "list" | "heading";
  title?: string;
  content: string;
  items?: string[];
  variant?: "default" | "success" | "warning" | "info";
  icon?: React.ReactNode;
}

type DianaJsonSection = {
  title?: string;
  items?: string[];
  icon?: string;
  variant?: "default" | "success" | "warning" | "info";
};

type DianaJsonPayload = {
  cost_estimate?: string;
  sections?: DianaJsonSection[];
};

function tryParseJsonPayload(raw: string): DianaJsonPayload | null {
  const trimmed = raw.trim();

  const extractJsonFromCodeFence = () => {
    const fence = /```json\s*([\s\S]*?)\s*```/i.exec(trimmed);
    return fence?.[1]?.trim() || null;
  };

  const jsonCandidate = extractJsonFromCodeFence() || (trimmed.startsWith('{') && trimmed.endsWith('}') ? trimmed : null);
  if (!jsonCandidate) return null;

  try {
    const parsed = JSON.parse(jsonCandidate);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!('sections' in parsed) && !('cost_estimate' in parsed)) return null;
    return parsed as DianaJsonPayload;
  } catch {
    return null;
  }
}

function iconFromKey(key?: string): React.ReactNode | undefined {
  const k = (key || '').toLowerCase();
  if (!k) return undefined;
  if (k.includes('security') || k.includes('lock') || k.includes('shield')) return <Shield className="w-4 h-4" />;
  if (k.includes('perf') || k.includes('scale') || k.includes('rocket') || k.includes('zap')) return <Zap className="w-4 h-4" />;
  if (k.includes('cost') || k.includes('price') || k.includes('dollar')) return <DollarSign className="w-4 h-4" />;
  if (k.includes('db') || k.includes('data') || k.includes('storage')) return <Database className="w-4 h-4" />;
  if (k.includes('network') || k.includes('api') || k.includes('globe')) return <Globe className="w-4 h-4" />;
  if (k.includes('warn') || k.includes('risk') || k.includes('alert')) return <AlertTriangle className="w-4 h-4" />;
  if (k.includes('compliance') || k.includes('govern')) return <Lock className="w-4 h-4" />;
  if (k.includes('idea') || k.includes('light')) return <Lightbulb className="w-4 h-4" />;
  return <ListChecks className="w-4 h-4" />;
}

const sectionPatterns = [
  { pattern: /^#+\s*(?:Technical\s*)?Requirements?/i, type: "requirements" as const, variant: "info" as const, icon: <ListChecks className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Security|Authentication)/i, type: "requirements" as const, variant: "warning" as const, icon: <Shield className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Performance|Scaling|Scalability)/i, type: "requirements" as const, variant: "success" as const, icon: <Zap className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Cost|Pricing|Budget)/i, type: "requirements" as const, variant: "info" as const, icon: <DollarSign className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Database|Storage|Data)/i, type: "requirements" as const, variant: "default" as const, icon: <Database className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Network|Connectivity|API)/i, type: "requirements" as const, variant: "default" as const, icon: <Globe className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Recommendations?|Suggestions?)/i, type: "recommendations" as const, variant: "success" as const, icon: <Lightbulb className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Warnings?|Concerns?|Issues?)/i, type: "recommendations" as const, variant: "warning" as const, icon: <AlertTriangle className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Compliance|Governance)/i, type: "requirements" as const, variant: "warning" as const, icon: <Lock className="w-4 h-4" /> },
  { pattern: /^#+\s*(?:Compute|Processing)/i, type: "requirements" as const, variant: "default" as const, icon: <Cpu className="w-4 h-4" /> },
];

function parseContent(content: string): ParsedSection[] {
  const sections: ParsedSection[] = [];
  const lines = content.split("\n");
  let currentSection: ParsedSection | null = null;
  let buffer: string[] = [];

  const flushBuffer = () => {
    if (buffer.length > 0) {
      const text = buffer.join("\n").trim();
      if (text) {
        if (currentSection) {
          currentSection.content = text;
          // Extract list items if present
          const listItems = text.split("\n").filter(l => /^[-*•]\s/.test(l.trim()));
          if (listItems.length > 0) {
            currentSection.items = listItems.map(l => l.replace(/^[-*•]\s*/, "").trim());
          }
          sections.push(currentSection);
          currentSection = null;
        } else {
          sections.push({ type: "text", content: text });
        }
      }
      buffer = [];
    }
  };

  for (const line of lines) {
    // Check if line is a heading that matches our patterns
    let matched = false;
    for (const { pattern, type, variant, icon } of sectionPatterns) {
      if (pattern.test(line)) {
        flushBuffer();
        const title = line.replace(/^#+\s*/, "").trim();
        currentSection = { type, title, content: "", variant, icon };
        matched = true;
        break;
      }
    }

    // Check for generic headings
    if (!matched && /^#{1,3}\s+/.test(line)) {
      flushBuffer();
      const title = line.replace(/^#+\s*/, "").trim();
      currentSection = { type: "heading", title, content: "" };
      matched = true;
    }

    if (!matched) {
      buffer.push(line);
    }
  }

  flushBuffer();

  return sections;
}

function stripActionTags(text: string): string {
  // Remove <action>...</action> tags and their content
  return text.replace(/<action[^>]*>[\s\S]*?<\/action>/gi, '').trim();
}

function Markdown({ content, inline }: { content: string; inline?: boolean }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => (inline ? <span>{children}</span> : <p className="leading-relaxed">{children}</p>),
        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
        em: ({ children }) => <em className="italic">{children}</em>,
        code: ({ children }) => (
          <code className="px-1.5 py-0.5 rounded-md text-xs font-mono bg-white/10 text-orange-200">{children}</code>
        ),
        pre: ({ children }) => (
          <pre className="p-3 rounded-lg bg-black/30 border border-white/10 text-slate-300 overflow-auto text-xs leading-relaxed">{children}</pre>
        ),
        h1: ({ children }) => <h2 className="font-bold mt-4 mb-2 text-xl text-white">{children}</h2>,
        h2: ({ children }) => <h3 className="font-bold mt-4 mb-2 text-lg text-white">{children}</h3>,
        h3: ({ children }) => <h4 className="font-semibold mt-3 mb-1 text-orange-200">{children}</h4>,
        ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-slate-300">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-slate-300">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        table: ({ children }) => (
          <div className="w-full overflow-x-auto my-2 rounded-lg border border-white/10">
            <table className="w-full border-collapse text-left text-xs">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-white/5 text-orange-200">{children}</thead>,
        th: ({ children }) => <th className="border-b border-white/10 px-3 py-2 font-semibold">{children}</th>,
        td: ({ children }) => <td className="border-b border-white/5 px-3 py-2 align-top text-slate-300">{children}</td>,
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

export default function FormattedMessage({ content, isStreaming }: FormattedMessageProps) {
  // Strip action tags first
  const cleanContent = useMemo(() => stripActionTags(content), [content]);
  const json = useMemo(() => tryParseJsonPayload(cleanContent), [cleanContent]);
  const sections = useMemo(() => parseContent(cleanContent), [cleanContent]);

  if (json?.sections && Array.isArray(json.sections) && json.sections.length > 0) {
    return (
      <div className="text-sm space-y-2">
        {json.cost_estimate && (
          <div className="rounded-lg border border-orange-500/20 bg-orange-500/5 px-3 py-2 text-orange-200">
            <div className="text-xs font-medium text-orange-400">Estimated cost</div>
            <div className="text-sm font-semibold">{json.cost_estimate}</div>
          </div>
        )}
        {json.sections.map((s, idx) => {
          const items = Array.isArray(s.items)
            ? s.items.filter((it): it is string => typeof it === 'string' && it.trim().length > 0)
            : [];
          const variant = s.variant || "default";
          const badge = items.length > 0 ? items.length : null;
          const icon = iconFromKey(s.icon || s.title);
          return (
            <CollapsibleSection
              key={idx}
              title={s.title || `Section ${idx + 1}`}
              {...(icon ? { icon } : {})}
              variant={variant}
              {...(badge !== null ? { badge } : {})}
              defaultOpen={idx === 0}
            >
              {items.length > 0 ? (
                <ul className="space-y-1.5">
                  {items.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-orange-500 mt-0.5 flex-shrink-0" />
                      <span className="min-w-0 flex-1 text-slate-300">
                        <Markdown content={item} inline={!item.includes('\n') && !item.includes('|')} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-slate-500">No items.</span>
              )}
            </CollapsibleSection>
          );
        })}
      </div>
    );
  }

  // If streaming or simple message, render with markdown
  if (isStreaming || (sections.length === 1 && sections[0]?.type === "text")) {
    return (
      <div className="text-sm leading-relaxed space-y-1">
        <Markdown content={cleanContent} />
        {isStreaming && (
          <span className="inline-block w-1.5 h-4 bg-gradient-to-b from-orange-400 to-red-500 animate-pulse ml-0.5 rounded-sm" />
        )}
      </div>
    );
  }

  // Check if we have collapsible sections
  const hasCollapsibleSections = sections.some(s => s.type === "requirements" || s.type === "recommendations");

  if (!hasCollapsibleSections) {
    return (
      <div className="text-sm leading-relaxed space-y-2">
        <Markdown content={cleanContent} />
      </div>
    );
  }

  return (
    <div className="text-sm space-y-2">
      {sections.map((section, idx) => {
        if (section.type === "text") {
          return (
            <div key={idx} className="leading-relaxed">
              <Markdown content={section.content} />
            </div>
          );
        }

        if (section.type === "heading") {
          return (
            <div key={idx} className="mt-3">
              <h4 className="font-semibold mb-1">{section.title}</h4>
              {section.content && (
                <div className="leading-relaxed">
                  <Markdown content={section.content} />
                </div>
              )}
            </div>
          );
        }

        if (section.type === "requirements" || section.type === "recommendations") {
          const itemCount = section.items?.length || 0;
          const badge = itemCount > 0 ? itemCount : null;
          const icon = section.icon;
          const variant = section.variant ?? 'default';
          return (
            <CollapsibleSection
              key={idx}
              title={section.title || "Details"}
              {...(icon ? { icon } : {})}
              variant={variant}
              {...(badge !== null ? { badge } : {})}
              defaultOpen={idx === 0}
            >
              {section.items && section.items.length > 0 ? (
                <ul className="space-y-1.5">
                  {section.items.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle className="w-3.5 h-3.5 text-orange-500 mt-0.5 flex-shrink-0" />
                      <span className="min-w-0 flex-1 text-slate-300">
                        <Markdown content={item} inline={!item.includes('\n') && !item.includes('|')} />
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="whitespace-pre-wrap">
                  <Markdown content={section.content} />
                </div>
              )}
            </CollapsibleSection>
          );
        }

        return null;
      })}
    </div>
  );
}
