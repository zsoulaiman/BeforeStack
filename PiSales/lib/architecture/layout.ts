// Role-based layered layout for the architecture canvas, following
// arch-clause.md: one consistent left -> right flow by role
// (edge/network -> frontend -> backend/compute -> data) with cross-cutting
// security & observability lifted into their own labelled band so they don't
// thread a line to every node (DC.1, DC.2, DC.7, C2.3). Positions are fully
// computed in a grid (no hand placement, C2.5) with reserved whitespace (DC.15).

import { normalizeServiceKey, TEMPLATE_BY_KEY } from '@/lib/terraform/gcp-services';
import type { TfCategory } from '@/lib/terraform/types';

export type Band =
  | 'edge'
  | 'frontend'
  | 'compute'
  | 'data'
  | 'crosscut'
  // Landing-zone / governance archetype lanes:
  | 'connectivity'
  | 'network'
  | 'hierarchy'
  | 'automation';

export interface LayoutNodeLike {
  id: string;
  data?: { serviceKey?: string; label?: string; cluster?: string };
}

export interface LayoutEdgeLike {
  source: string;
  target: string;
}

export interface BandMeta {
  id: string;
  band: Band;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutResult<N, E> {
  /** service nodes with computed positions */
  nodes: N[];
  /** edges to render (cross-cutting edges removed per DC.7) */
  edges: E[];
  /** labelled band backgrounds, drawn behind the nodes */
  bands: BandMeta[];
}

// Geometry — keep NODE_W/NODE_H in sync with EnhancedServiceNode.
const NODE_W = 160;
const NODE_H = 140;
const COL_W = 280; // horizontal distance between band columns
const ROW_H = 180; // vertical distance between stacked nodes
const PAD = 48; // band box inner padding
const BAND_GAP_Y = 120; // gap between the main flow and the cross-cutting band
const SIDE = (COL_W - NODE_W) / 2; // node side margin inside a column

const MAIN_ORDER: Band[] = ['edge', 'frontend', 'compute', 'data'];

const BAND_LABEL: Record<Band, string> = {
  edge: 'Edge / Network',
  frontend: 'Frontend',
  compute: 'Backend / Compute',
  data: 'Data',
  crosscut: 'Security & Observability',
};

function bandForCategory(cat: TfCategory): Band {
  switch (cat) {
    case 'network':
    case 'dns':
    case 'integration':
      return 'edge';
    case 'compute':
      return 'compute';
    case 'data':
    case 'analytics':
    case 'messaging':
      return 'data';
    case 'security':
    case 'identity':
    case 'monitoring':
      return 'crosscut';
    default:
      return 'compute';
  }
}

const FRONTEND_RE = /front|web\b|webapp|\bui\b|client|spa|portal|dashboard|website/i;
const SEC_RE = /secur|\biam\b|kms|secret|firewall|armor/i;
const OBS_RE = /monitor|logging|observ|trace|operation|metric/i;
const EDGE_RE = /network|edge|cdn|dns|gateway|ingress|load.?balanc|vpc|nat|vpn/i;
const DATA_RE = /data|database|\bdb\b|storage|bucket|cache|queue|messag|analytic|warehouse/i;

/** Classify a node into a layout band. Authoritative signal = the terraform
 *  serviceKey -> category map; Diana's free-text `cluster`/`label` is only a
 *  fallback for keys we don't recognise. */
export function bandForNode(node: LayoutNodeLike): Band {
  const key = normalizeServiceKey(String(node.data?.serviceKey || ''));
  const cat = (TEMPLATE_BY_KEY[key]?.category as TfCategory | undefined) ?? 'other';
  const hint = `${node.data?.cluster || ''} ${node.data?.label || ''}`;

  let band = bandForCategory(cat);

  // Pull obvious frontends out of the generic compute band.
  if (band === 'compute' && FRONTEND_RE.test(hint)) band = 'frontend';

  // Unknown key: lean on Diana's cluster/label hint.
  if (cat === 'other') {
    if (SEC_RE.test(hint) || OBS_RE.test(hint)) band = 'crosscut';
    else if (EDGE_RE.test(hint)) band = 'edge';
    else if (DATA_RE.test(hint)) band = 'data';
    else if (FRONTEND_RE.test(hint)) band = 'frontend';
  }
  return band;
}

// --- data-platform sub-stages ------------------------------------------------
// A data platform is mostly "data" services, so collapsing them into the single
// `data` band produces one tall lane. Split that band into the canonical
// pipeline stages so the design reads left -> right:
//   Ingestion -> Storage/Lake -> Processing -> Warehouse/BI -> ML/AI.
export type DataStage = 'ingestion' | 'storage' | 'processing' | 'analytics' | 'ml';

const DATA_STAGE_ORDER: DataStage[] = ['ingestion', 'storage', 'processing', 'analytics', 'ml'];

const DATA_STAGE_LABEL: Record<DataStage, string> = {
  ingestion: 'Ingestion',
  storage: 'Storage / Lake',
  processing: 'Processing & Orchestration',
  analytics: 'Warehouse & BI',
  ml: 'ML / AI',
};

const STAGE_INGEST_RE = /ingest|source|\bcdc\b|datastream|pub.?sub|kafka|kinesis|event.?hub|eventarc|transfer|landing|capture|connector|salesforce|hubspot|\bsaas\b/i;
const STAGE_ML_RE = /\bml\b|\bai\b|vertex|sagemaker|\bmodel\b|train|inference|predict|feature.?store|notebook|automl|tensorflow|pytorch/i;
const STAGE_ANALYTICS_RE = /warehouse|bigquery|big.?query|redshift|synapse|athena|looker|\bbi\b|dashboard|report|data.?mart|serving|superset|power.?bi|quicksight/i;
const STAGE_PROCESS_RE = /process|transform|\betl\b|\belt\b|dataflow|dataproc|spark|beam|\bdbt\b|composer|airflow|orchestrat|\bglue\b|\bemr\b|databricks|workflow|pipeline/i;
const STAGE_STORAGE_RE = /storage|bucket|\blake\b|lakehouse|bronze|silver|gold|\braw\b|object|\bblob\b|\bgcs\b|\bs3\b|data.?store/i;

/** Sub-classify a `data`-band node into a data-platform pipeline stage. The
 *  serviceKey/label/cluster text is the primary signal; the terraform category
 *  is the fallback. */
export function dataStageForNode(node: LayoutNodeLike): DataStage {
  const key = normalizeServiceKey(String(node.data?.serviceKey || ''));
  const cat = (TEMPLATE_BY_KEY[key]?.category as TfCategory | undefined) ?? 'other';
  const hint = `${node.data?.cluster || ''} ${node.data?.label || ''} ${key}`.toLowerCase();

  if (STAGE_INGEST_RE.test(hint)) return 'ingestion';
  if (STAGE_ML_RE.test(hint)) return 'ml';
  if (STAGE_ANALYTICS_RE.test(hint)) return 'analytics';
  if (STAGE_PROCESS_RE.test(hint)) return 'processing';
  if (STAGE_STORAGE_RE.test(hint)) return 'storage';

  if (cat === 'messaging') return 'ingestion';
  if (cat === 'analytics') return 'analytics';
  return 'storage';
}

interface Column<N> {
  id: string;
  band: Band;
  label: string;
  sublabel?: string;
  nodes: N[];
  /** Optional semantic ordering within the column. When present the column is
   *  ordered by this rank (e.g. Org -> Folder -> Project) and is NOT reshuffled
   *  by the barycenter crossing-reduction sweeps. */
  rankOf?: (n: N) => number;
}

/** serviceKey + cluster + label, lower-cased — the text we classify against. */
function hintOf(node: LayoutNodeLike): string {
  const key = normalizeServiceKey(String(node.data?.serviceKey || ''));
  return `${node.data?.serviceKey || ''} ${key} ${node.data?.cluster || ''} ${node.data?.label || ''}`.toLowerCase();
}

/** Build a rank function from an ordered list of patterns (first match wins,
 *  unmatched nodes sort last). */
function makeRank<N extends LayoutNodeLike>(patterns: RegExp[]): (n: N) => number {
  return (n: N) => {
    const h = hintOf(n);
    for (let i = 0; i < patterns.length; i++) if (patterns[i]!.test(h)) return i;
    return patterns.length;
  };
}

// -----------------------------------------------------------------------------
// Shared positioning engine (order columns, place nodes in a grid, build the
// labelled band backgrounds, drop edges into the cross-cutting band). Used by
// every archetype so they all share identical geometry.
// -----------------------------------------------------------------------------
function finishLayout<N extends LayoutNodeLike, E extends LayoutEdgeLike>(
  columns: Column<N>[],
  crosscut: N[],
  crosscutMeta: { label: string; sublabel?: string } | null,
  edges: E[],
): LayoutResult<N, E> {
  const crosscutIds = new Set(crosscut.map((n) => n.id));

  const colIndexOfNode = new Map<string, number>();
  columns.forEach((c, ci) => c.nodes.forEach((n) => colIndexOfNode.set(n.id, ci)));

  // adjacency among main-flow nodes only (for crossing reduction)
  const neighbors = new Map<string, string[]>();
  columns.forEach((c) => c.nodes.forEach((n) => neighbors.set(n.id, [])));
  edges.forEach((e) => {
    if (colIndexOfNode.has(e.source) && colIndexOfNode.has(e.target)) {
      neighbors.get(e.source)!.push(e.target);
      neighbors.get(e.target)!.push(e.source);
    }
  });

  // order within each column: start stable (by rank, else label), then a few
  // barycenter sweeps to reduce edge crossings (light Sugiyama ordering).
  const rowOf = new Map<string, number>();
  const stable = (a: N, b: N) =>
    String(a.data?.label || a.id).localeCompare(String(b.data?.label || b.id));
  columns.forEach((c) => {
    if (c.rankOf) c.nodes.sort((a, b) => c.rankOf!(a) - c.rankOf!(b) || stable(a, b));
    else c.nodes.sort(stable);
    c.nodes.forEach((n, i) => rowOf.set(n.id, i));
  });

  const bary = (id: string): number => {
    const nb = neighbors.get(id) || [];
    if (nb.length === 0) return rowOf.get(id) ?? 0;
    let s = 0;
    for (const m of nb) s += rowOf.get(m) ?? 0;
    return s / nb.length;
  };

  for (let iter = 0; iter < 4; iter++) {
    const sweep = iter % 2 === 0 ? columns : [...columns].reverse();
    for (const c of sweep) {
      if (c.rankOf) continue; // keep semantic order (e.g. resource hierarchy)
      c.nodes.sort((a, b) => bary(a.id) - bary(b.id));
      c.nodes.forEach((n, i) => rowOf.set(n.id, i));
    }
  }

  // assign positions
  const maxRows = Math.max(1, ...columns.map((c) => c.nodes.length));
  const flowHeight = maxRows * ROW_H;
  const flowWidth = Math.max(1, columns.length) * COL_W;
  const positioned: N[] = [];

  columns.forEach((c, ci) => {
    const startRow = (maxRows - c.nodes.length) / 2; // center each column vertically
    c.nodes.forEach((n, ri) => {
      positioned.push({
        ...n,
        position: { x: ci * COL_W, y: (startRow + ri) * ROW_H },
      } as N);
    });
  });

  const bands: BandMeta[] = columns.map((c, ci) => ({
    id: c.id,
    band: c.band,
    label: c.label,
    ...(c.sublabel ? { sublabel: c.sublabel } : {}),
    x: ci * COL_W - SIDE,
    y: -PAD,
    width: COL_W,
    height: flowHeight + PAD,
  }));

  // cross-cutting band: a full-width row beneath the main flow; its edges are
  // dropped from the render so it doesn't connect to everything (DC.7).
  if (crosscut.length > 0) {
    crosscut.sort(stable);
    const ccY = flowHeight + BAND_GAP_Y;
    crosscut.forEach((n, i) => {
      positioned.push({ ...n, position: { x: i * COL_W, y: ccY } } as N);
    });
    bands.push({
      id: 'band-crosscut',
      band: 'crosscut',
      label: crosscutMeta?.label ?? BAND_LABEL.crosscut,
      sublabel: crosscutMeta?.sublabel ?? 'shared by all services',
      x: -SIDE,
      y: ccY - PAD,
      width: Math.max(flowWidth, crosscut.length * COL_W),
      height: NODE_H + PAD * 1.6,
    });
  }

  const renderedEdges = edges.filter((e) => !crosscutIds.has(e.source) && !crosscutIds.has(e.target));
  return { nodes: positioned, edges: renderedEdges, bands };
}

// =============================================================================
// Archetype detection
// =============================================================================
// Different architecture *kinds* need different groupings. A data platform reads
// as a left->right pipeline (handled by the role layout's data-stage split); a
// landing zone / governance design is NOT a request flow — it's a resource
// hierarchy + network topology + automation, with governance cross-cutting. We
// pick the layout per archetype so each one is laid out the way it's documented.
export type Archetype = 'role' | 'landingZone';

const DET_HIER_RE = /organi[sz]ation|\bfolder\b|business\s*unit|landing\s*zone|sandbox\s*folder|platform\s*folder/;
const DET_GOV_RE = /org\s*policy|vpc\s*service\s*control|privileged\s*access|\bpam\b|assured\s*workload|security\s*command|\bscc\b|guardrail/;
const DET_NET_RE = /hub\s*vpc|\bspoke\b|shared\s*vpc|network\s*connectivity\s*center|\bncc\b|interconnect/;

/** Classify the whole design. Landing-zone signals (org hierarchy + governance
 *  + hub/spoke networking) must clearly dominate before we leave the default
 *  role/data flow, so ordinary apps and data platforms are never misclassified. */
export function detectArchetype(nodes: LayoutNodeLike[]): Archetype {
  let hier = 0;
  let gov = 0;
  let net = 0;
  for (const n of nodes) {
    const h = hintOf(n);
    if (DET_HIER_RE.test(h)) hier++;
    if (DET_GOV_RE.test(h)) gov++;
    if (DET_NET_RE.test(h)) net++;
  }
  // Require at least one governance/hierarchy signal (apps & data platforms have
  // none) plus a meaningful total so a stray VPC can't trigger it.
  if (hier + gov >= 1 && hier + gov + net >= 3) return 'landingZone';
  return 'role';
}

// =============================================================================
// Landing-zone / governance layout
// =============================================================================
type LzLane = 'connectivity' | 'network' | 'hierarchy' | 'automation' | 'governance';

const LZ_LANE_ORDER: Exclude<LzLane, 'governance'>[] = ['connectivity', 'network', 'hierarchy', 'automation'];

const LZ_LANE_LABEL: Record<LzLane, string> = {
  connectivity: 'Connectivity',
  network: 'Network Topology',
  hierarchy: 'Resource Hierarchy',
  automation: 'Automation & IaC',
  governance: 'Governance & Security',
};

// Order matters: governance (security/identity) and connectivity are matched
// before the broad network bucket so e.g. "VPC Service Controls" and "Cloud
// Router" don't fall into the generic VPC lane.
const LZ_GOV_RE = /org\s*policy|policy\s*service|vpc\s*service\s*control|service\s*controls|privileged\s*access|\bpam\b|\biam\b|cloud\s*armor|\bkms\b|key\s*management|secret\s*manager|\bsso\b|identity|workspace|assured\s*workload|security\s*command|\bscc\b|guardrail|\bcmek\b|certificate\s*authorit|\baudit\b|access\s*context/;
const LZ_CONN_RE = /interconnect|\bvpn\b|cloud\s*router|network\s*connectivity\s*center|\bncc\b|on-?prem|\bdns\b|\bcdn\b|hybrid|peering\s*gateway/;
const LZ_NET_RE = /\bvpc\b|subnet|\bnat\b|\bhub\b|\bspoke\b|load.?balanc|firewall|private\s*service|service\s*network|peering/;
const LZ_AUTO_RE = /cloud\s*build|terraform|artifact\s*registry|\bci\/?cd\b|pipeline|gitops|cloud\s*deploy|\biac\b|source\s*repo|\bargo\b|module/;
const LZ_HIER_RE = /organi[sz]ation|\bfolder\b|\bproject\b|business\s*unit|\bbu-?[a-z]\b|sandbox|landing\s*zone/;

function lzLaneForNode(node: LayoutNodeLike): LzLane {
  const h = hintOf(node);
  if (LZ_GOV_RE.test(h)) return 'governance';
  if (LZ_CONN_RE.test(h)) return 'connectivity';
  if (LZ_NET_RE.test(h)) return 'network';
  if (LZ_AUTO_RE.test(h)) return 'automation';
  if (LZ_HIER_RE.test(h)) return 'hierarchy';
  return 'hierarchy';
}

const LZ_RANK: Record<Exclude<LzLane, 'governance'>, (n: LayoutNodeLike) => number> = {
  connectivity: makeRank([/on-?prem/, /interconnect/, /\bvpn\b/, /cloud\s*router/, /connectivity\s*center|\bncc\b/, /\bdns\b/]),
  network: makeRank([/\bhub\b/, /\bspoke\b|prod\s*vpc|dev|test/, /\bvpc\b/, /\bnat\b/, /load.?balanc/, /firewall/]),
  hierarchy: makeRank([/organi[sz]ation/, /\bfolder\b/, /\bproject\b/]),
  automation: makeRank([/cloud\s*build|source\s*repo/, /terraform|\biac\b|module/, /artifact/, /cloud\s*deploy|deploy/]),
};

function layoutLandingZone<N extends LayoutNodeLike, E extends LayoutEdgeLike>(
  nodes: N[],
  edges: E[],
): LayoutResult<N, E> {
  const laneOf = new Map<string, LzLane>();
  nodes.forEach((n) => laneOf.set(n.id, lzLaneForNode(n)));

  const crosscut = nodes.filter((n) => laneOf.get(n.id) === 'governance');

  const columns: Column<N>[] = [];
  for (const lane of LZ_LANE_ORDER) {
    const laneNodes = nodes.filter((n) => laneOf.get(n.id) === lane);
    if (laneNodes.length === 0) continue;
    columns.push({
      id: `lz-${lane}`,
      band: lane as Band,
      label: LZ_LANE_LABEL[lane],
      nodes: laneNodes,
      rankOf: LZ_RANK[lane],
    });
  }

  return finishLayout(columns, crosscut, { label: LZ_LANE_LABEL.governance, sublabel: 'org-wide guardrails' }, edges);
}

// =============================================================================
// Role / data-flow layout (edge -> frontend -> compute -> data, + crosscut)
// =============================================================================
function layoutByRole<N extends LayoutNodeLike, E extends LayoutEdgeLike>(
  nodes: N[],
  edges: E[],
): LayoutResult<N, E> {
  // 1. classify every node
  const bandOf = new Map<string, Band>();
  nodes.forEach((n) => bandOf.set(n.id, bandForNode(n)));

  const crosscut = nodes.filter((n) => bandOf.get(n.id) === 'crosscut');

  // 2. group main-flow nodes into ordered columns. The `data` band is split
  //    into data-platform stages when the design is genuinely data-heavy, so a
  //    data platform reads as a left->right pipeline instead of one tall lane.
  const columns: Column<N>[] = [];
  for (const b of MAIN_ORDER) {
    const bandNodes = nodes.filter((n) => bandOf.get(n.id) === b);
    if (bandNodes.length === 0) continue;
    if (b !== 'data') {
      columns.push({ id: `band-${b}`, band: b, label: BAND_LABEL[b], nodes: bandNodes });
      continue;
    }
    const stageOf = new Map<string, DataStage>();
    bandNodes.forEach((n) => stageOf.set(n.id, dataStageForNode(n)));
    const present = DATA_STAGE_ORDER.filter((s) => bandNodes.some((n) => stageOf.get(n.id) === s));
    // Only expand a real data platform; keep one "Data" lane for small designs.
    if (bandNodes.length >= 4 && present.length >= 2) {
      for (const s of present) {
        columns.push({
          id: `band-data-${s}`,
          band: 'data',
          label: DATA_STAGE_LABEL[s],
          nodes: bandNodes.filter((n) => stageOf.get(n.id) === s),
        });
      }
    } else {
      columns.push({ id: 'band-data', band: 'data', label: BAND_LABEL.data, nodes: bandNodes });
    }
  }

  return finishLayout(columns, crosscut, null, edges);
}

/** Lay an architecture out. Picks the grouping that matches the architecture
 *  kind: a landing zone / governance design is laid out as connectivity ->
 *  network -> resource hierarchy -> automation with a governance crosscut;
 *  everything else uses the role / data-flow bands. Generic over the concrete
 *  node/edge type so the canvas can pass its GCPNode/GCPEdge through. */
export function layoutArchitecture<N extends LayoutNodeLike, E extends LayoutEdgeLike>(
  nodes: N[],
  edges: E[],
): LayoutResult<N, E> {
  if (nodes.length === 0) return { nodes: [], edges: [], bands: [] };
  if (detectArchetype(nodes) === 'landingZone') return layoutLandingZone(nodes, edges);
  return layoutByRole(nodes, edges);
}
