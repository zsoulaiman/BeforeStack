"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, PanelRight, Plus, Sparkles } from "lucide-react";

const views = [
  ["conversation", "Conversation"],
  ["split", "Split view"],
  ["canvas", "Canvas"],
] as const;

const contextTabs = [
  ["inspector", "Inspector"],
  ["scope", "Scope"],
  ["pricing", "Pricing"],
] as const;

export type StudioView = typeof views[number][0];
export type ContextTab = typeof contextTabs[number][0];
export type StudioProvider = "gcp" | "aws" | "azure";

const providers: Record<StudioProvider, string> = {
  gcp: "Google Cloud",
  aws: "AWS",
  azure: "Microsoft Azure",
};

export type StudioProject = {
  id: number;
  name: string;
  provider?: StudioProvider;
  client_name?: string;
  purpose?: string;
  description?: string;
};

export type StudioComponent = {
  id: string;
  name: string;
  serviceKey?: string;
  provider?: StudioProvider | "external" | undefined;
  category?: string;
  configuration?: Record<string, unknown>;
};

type CatalogGroup = {
  category: string;
  services: readonly string[];
};

export const studioButton = "inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#dce0e6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#313741] transition-colors hover:bg-[#f3f5f7] disabled:pointer-events-none disabled:opacity-40";
export const studioPrimaryButton = studioButton + " !border-[#ac3b13] !bg-[#b74017] !text-white hover:!bg-[#9c3210]";
const activeButton = " !border-[#efb8a4] !bg-[#fdf0eb] !text-[#9c3210] hover:!bg-[#fbe6dd]";

export const formatStudioServiceName = (name: string) =>
  name.replace(/[_-]/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/\b(Sql|Aws|Api|Gke|Ec2)\b/g, (word) => word.toUpperCase());

type StudioProps = {
  project: StudioProject;
  projectHref: string;
  architectureName: string;
  view: StudioView;
  onViewChange: (view: StudioView) => void;
  contextTab: ContextTab;
  onContextChange: (tab: ContextTab) => void;
  assistant: ReactNode;
  canvas: ReactNode;
  catalog: Record<StudioProvider, readonly CatalogGroup[]>;
  components: StudioComponent[];
  connectionCount: number;
  selected: StudioComponent | undefined;
  hasPreview: boolean;
  onAdd: (provider: StudioProvider, service: string, category: string) => void;
  onConfigure: (id: string, configuration: Record<string, unknown>) => void;
  onAsk: (prompt?: string) => void;
  onReview: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onFit: () => void;
  onSave: () => void;
  onOpen: () => void;
  saveStatus: string;
  saving: boolean;
};

export default function IntelligentStudio({
  project, projectHref, architectureName, view, onViewChange, contextTab, onContextChange,
  assistant, canvas, catalog, components, connectionCount, selected, hasPreview, onAdd, onConfigure,
  onAsk, onReview, onUndo, canUndo, onFit, onSave, onOpen, saveStatus, saving,
}: StudioProps) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [provider, setProvider] = useState<StudioProvider>(project.provider || "gcp");
  const [query, setQuery] = useState("");
  const displayedServices = new Set<string>();
  const matchingGroups = catalogOpen ? catalog[provider]
    .map(({ category, services }) => ({
      category,
      services: services.filter((service) => {
        const label = formatStudioServiceName(service).toLowerCase();
        if (displayedServices.has(label) || !label.includes(query.trim().toLowerCase())) return false;
        displayedServices.add(label);
        return true;
      }),
    }))
    .filter(({ services }) => services.length > 0) : [];

  return (
    <main className="isolate flex h-dvh flex-col overflow-hidden bg-white text-[#20252d]">
      <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-[#dde1e6] bg-white px-3 py-2.5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link href={projectHref} aria-label="Back to project dashboard" className={studioButton + " h-8 w-8 px-0"}>
            <ArrowLeft size={15} />
          </Link>
          <div className="min-w-0">
            <h1 className="text-[17px] font-semibold leading-tight tracking-tight">Intelligent Studio</h1>
            <p className="truncate text-[11px] leading-5 text-[#596375]">{[project.name, architectureName, project.provider && providers[project.provider]].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <div role="group" aria-label="Studio view" className="col-span-2 row-start-2 mx-auto inline-flex rounded-lg border border-[#dfe3e9] bg-[#f4f6f8] p-0.5 lg:col-span-1 lg:row-start-auto">
          {views.map(([key, label]) => (
            <button type="button" key={key} aria-pressed={view === key} onClick={() => onViewChange(key)} className={"rounded-md px-2.5 py-1.5 text-xs sm:px-3.5 " + (view === key ? "bg-white font-medium text-[#a43610] shadow-sm" : "text-[#3e4550] hover:text-[#a43610]")}>
              {label}
            </button>
          ))}
        </div>
        <div className="col-start-2 row-start-1 flex justify-end gap-1.5 lg:col-start-3">
          <button type="button" className={studioButton + " px-2 lg:hidden"} aria-expanded={contextOpen} aria-controls="studio-project-context" aria-label="Project context" onClick={() => setContextOpen(!contextOpen)}>
            <PanelRight size={15} />
          </button>
          <button type="button" className={studioPrimaryButton} onClick={() => onAsk()}>
            <Sparkles size={14} aria-hidden /> Ask Casper
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <section aria-label="Casper conversation" data-studio-view={view} className={
          view === "canvas" ? "hidden" : view === "conversation" ? "min-h-0 min-w-0 flex-1"
            : "h-[38%] w-full min-h-0 min-w-0 border-b border-[#dde1e6] md:h-full md:w-[clamp(17rem,24vw,22rem)] md:shrink-0 md:border-r md:border-b-0"
        }>
          {assistant}
        </section>

        <section aria-label="Architecture canvas" className={
          view === "conversation" ? "hidden" : "absolute inset-x-0 bottom-0 flex h-full min-h-0 min-w-0 flex-col md:static md:flex-1 " + (view === "split" ? "max-md:h-[62%]" : "")
        }>
          <div className="relative z-10 flex min-h-12 shrink-0 flex-wrap items-center gap-1.5 border-b border-[#e1e5eb] bg-white px-2.5 py-2">
            <button type="button" className={studioButton} aria-expanded={catalogOpen} aria-controls="studio-component-catalog" onClick={() => setCatalogOpen(!catalogOpen)}><Plus size={14} aria-hidden /> Components</button>
            <button type="button" className={studioButton} onClick={onUndo} disabled={!canUndo || hasPreview}>Undo</button>
            <button type="button" className={studioButton} onClick={onFit} disabled={!components.length && !hasPreview}>Fit view</button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <span role="status" className="rounded bg-[#eef0f3] px-1.5 py-1 text-[10px] text-[#596375]">{saveStatus}</span>
              <button type="button" className={studioButton} onClick={onOpen}>Open</button>
              <button type="button" className={studioButton} onClick={onSave} disabled={saving || hasPreview || !components.length}>{saving ? "Saving…" : "Save"}</button>
              <button type="button" className={studioButton} onClick={onReview} disabled={!components.length || hasPreview}>Review design</button>
            </div>
            {catalogOpen && (
              <div id="studio-component-catalog" className="absolute top-full left-2 z-20 flex max-h-[45dvh] w-[min(18.5rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-lg border border-[#dce0e6] bg-white p-2.5 shadow-lg" onKeyDown={(event) => {
                if (event.key === "Escape") setCatalogOpen(false);
              }}>
                <div role="group" aria-label="Cloud provider" className="mb-2 flex gap-1">
                  {(["gcp", "aws", "azure"] as const).map((key) => (
                    <button type="button" key={key} aria-pressed={provider === key} onClick={() => setProvider(key)} className={studioButton + (provider === key ? activeButton : "")}>{key === "gcp" ? "Google Cloud" : providers[key]}</button>
                  ))}
                </div>
                <input autoFocus aria-label="Search components" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search components…" className="mb-2 w-full rounded-md border border-[#dce0e6] bg-[#f7f8fa] px-2.5 py-1.5 text-sm" />
                <div className="min-h-0 overflow-y-auto">
                  {matchingGroups.map(({ category, services }) => (
                      <div key={category} className="border-b border-[#e9ebef] py-1 last:border-b-0">
                        <p className="px-2 pt-1.5 pb-0.5 text-[11px] font-semibold text-[#596375]">{category}</p>
                        {services.map((service) => (
                          <button key={service} type="button" onClick={() => {
                            onAdd(provider, service, category);
                            setCatalogOpen(false);
                            setQuery("");
                          }} className="block w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#fdf0eb]">{formatStudioServiceName(service)}</button>
                        ))}
                      </div>
                  ))}
                  {!matchingGroups.length && (
                    <p className="px-2 py-3 text-xs text-[#596375]">No matching components.</p>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="studio-canvas relative min-h-0 flex-1">
            {canvas}
            {!components.length && !hasPreview && (
              <div className="pointer-events-none absolute inset-0 z-[5] grid place-items-center p-4">
                <div className="pointer-events-auto max-w-[20rem] rounded-lg border border-[#dce0e6] bg-white/95 p-4 text-center shadow-sm sm:p-5">
                  <h2 className="text-sm font-semibold">Start your architecture</h2>
                  <p className="mt-1 mb-3 text-xs leading-relaxed text-[#596375]">Add a cloud component or describe what you want to build to Casper.</p>
                  <button type="button" className={studioButton} onClick={() => setCatalogOpen(true)}><Plus size={14} aria-hidden /> Add a component</button>
                </div>
              </div>
            )}
          </div>
          <footer className="flex shrink-0 justify-between gap-2 border-t border-[#e1e5eb] bg-white px-2.5 py-2 text-[10px] text-[#596375]">
            <span>{components.length} {components.length === 1 ? "component" : "components"} · {connectionCount} {connectionCount === 1 ? "connection" : "connections"}</span>
            <span className="hidden sm:inline">{hasPreview ? "Preview · awaiting approval" : "Select a component to inspect it"}</span>
          </footer>
        </section>

        <aside id="studio-project-context" aria-label="Project context" className={
          "z-20 min-h-0 w-[min(17rem,100%)] shrink-0 flex-col border-l border-[#dde1e6] bg-white lg:relative lg:inset-auto lg:flex lg:shadow-none " +
          (contextOpen ? "absolute inset-y-0 right-0 flex shadow-xl" : "hidden")
        }>
          <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-[#e1e5eb] px-3.5">
            <h2 className="text-xs font-semibold">Project context</h2>
            <span className="rounded bg-[#eef0f3] px-1.5 py-1 text-[10px] text-[#596375]">Shared</span>
          </header>
          <div role="group" aria-label="Context view" className="flex shrink-0 gap-1 border-b border-[#e1e5eb] p-2.5">
            {contextTabs.map(([key, label]) => (
              <button type="button" key={key} aria-pressed={contextTab === key} onClick={() => onContextChange(key)} className={studioButton + " min-h-7 px-2 py-1 text-[11px]" + (contextTab === key ? activeButton : "")}>{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            {contextTab === "inspector" && (selected ? (
              <Inspector key={selected.id} component={selected} onConfigure={onConfigure} onAsk={onAsk} />
            ) : (
              <>
                <h3 className="text-sm font-semibold">Component inspector</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#596375]">Select a component on the canvas to see its configuration and ask Casper about it.</p>
              </>
            ))}
            {contextTab === "scope" && (
              <>
                <h3 className="text-sm font-semibold">Project scope</h3>
                <dl className="mt-2 text-xs">
                  <ContextFact label="Project" value={project.name} />
                  {project.client_name && <ContextFact label="Client" value={project.client_name} />}
                  <ContextFact label="Cloud provider" value={project.provider ? providers[project.provider] : "Not specified"} />
                  {project.purpose && <ContextFact label="Purpose" value={project.purpose} />}
                  <ContextFact label="Requirements" value={project.description || "No requirements recorded in the project description."} />
                </dl>
                <p className="mt-3 rounded-md border border-[#e1e5eb] bg-[#f5f6f8] p-2.5 text-xs leading-relaxed">The conversation and canvas use this project as context.</p>
              </>
            )}
            {contextTab === "pricing" && <Pricing components={components} onAsk={onAsk} />}
          </div>
        </aside>
      </div>
    </main>
  );
}

function ContextFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-[#e9ebef] py-2">
      <dt className="font-semibold">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed text-[#4c5667]">{value}</dd>
    </div>
  );
}

const friendlyFields: Record<string, string> = {
  region: "Region",
  cpu: "CPU",
  memory: "Memory",
  minInstances: "Min instances",
  maxInstances: "Max instances",
  concurrency: "Concurrency",
};

function Inspector({ component, onConfigure, onAsk }: { component: StudioComponent; onConfigure: StudioProps["onConfigure"]; onAsk: StudioProps["onAsk"] }) {
  const configuration = component.configuration ?? {};
  const fieldKeys = component.serviceKey?.toLowerCase().replace(/[- ]/g, "_") === "cloud_run" ? Object.keys(friendlyFields) : ["region"];
  const fields = [...new Set([...fieldKeys, ...Object.keys(configuration).filter((key) => ["string", "number", "boolean"].includes(typeof configuration[key]) && !/cost|link|price/i.test(key))])];
  return (
    <>
      <h3 className="break-words text-sm font-semibold">{component.name}</h3>
      <p className="mt-0.5 text-xs text-[#596375]">{component.provider ? (component.provider === "external" ? "External" : providers[component.provider]) : "Selected component"}{component.category && " · " + component.category}</p>
      {component.serviceKey && (
        <div className="mt-3 space-y-3">
          {fields.map((key) => {
            const value = configuration[key];
            return (
              <label className="block text-[11px] text-[#596375]" key={key}>
                <span className="mb-1 block">{friendlyFields[key] || key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ")}</span>
                {typeof value === "boolean" ? (
                  <input type="checkbox" checked={value} onChange={(event) => onConfigure(component.id, { ...configuration, [key]: event.target.checked })} />
                ) : (
                  <input
                    key={String(value ?? "")}
                    defaultValue={typeof value === "string" || typeof value === "number" ? value : ""}
                    placeholder="Not set"
                    inputMode={typeof value === "number" ? "decimal" : "text"}
                    onBlur={(event) => {
                      const input = event.target.value.trim();
                      const updated = { ...configuration };
                      if (!input) delete updated[key];
                      else if (typeof value !== "number") updated[key] = input;
                      else if (Number.isFinite(Number(input))) updated[key] = Number(input);
                      else { event.target.value = String(value); return; }
                      if (updated[key] !== value) onConfigure(component.id, updated);
                    }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    className="w-full rounded-md border border-[#dce0e6] bg-[#f8f9fa] px-2 py-1.5 text-xs text-[#20252d]"
                  />
                )}
              </label>
            );
          })}
        </div>
      )}
      <button type="button" onClick={() => onAsk("Explain how " + component.name + " fits into this architecture and which settings I should confirm.")} className={studioButton + " mt-4 max-w-full whitespace-normal text-left"}><Sparkles size={13} className="shrink-0" aria-hidden /> Ask Casper about {component.name}</button>
    </>
  );
}

const pricingDrivers: Record<string, string> = {
  cloud_run: "CPU, memory, requests, and execution time",
  cloud_sql: "Instance size, high availability, storage, and backups",
  compute_engine: "Instance type, runtime, disks, and network traffic",
  cloud_storage: "Storage class, volume, operations, and data transfer",
  cloud_load_balancing: "Forwarding rules and processed traffic",
  load_balancing: "Forwarding rules and processed traffic",
  memorystore: "Cache capacity, tier, and region",
};

function Pricing({ components, onAsk }: { components: StudioComponent[]; onAsk: StudioProps["onAsk"] }) {
  const services = [...new Map(components.filter((component) => component.serviceKey).map((component) => [component.serviceKey, component])).values()];
  return (
    <>
      <h3 className="text-sm font-semibold">Pricing context</h3>
      <p className="mt-0.5 text-xs text-[#596375]">Cost drivers for this architecture</p>
      <dl className="mt-2 text-xs">
        {services.map((service) => (
          <ContextFact key={service.serviceKey} label={service.name} value={pricingDrivers[service.serviceKey?.toLowerCase().replace(/[- ]/g, "_") || ""] || "Region, service tier, and expected usage"} />
        ))}
      </dl>
      <p className="mt-3 rounded-md border border-[#e1e5eb] bg-[#f5f6f8] p-2.5 text-xs leading-relaxed">
        {services.length ? "Estimate pending. Confirm usage and current provider prices before quoting a monthly total." : "Add cloud services to see their cost drivers."}
      </p>
      {services.length > 0 && <button type="button" className={studioButton + " mt-3"} onClick={() => onAsk("Identify the cost drivers for this architecture and the usage inputs I need before estimating a monthly cost.")}><Sparkles size={13} aria-hidden /> Ask Casper about cost</button>}
    </>
  );
}
