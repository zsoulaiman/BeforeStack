import { Node, Edge, MarkerType } from '@xyflow/react';

// Layout Constants - Compact spacing for better canvas utilization
const ITEM_WIDTH = 120;
const ITEM_HEIGHT = 120;

// ============================================================================
// TIERED-PHASE LAYOUT (Diana shapes/connections)
// Organizes a Diana-generated architecture into clean left->right columns, one
// per architectural phase, with a bold header label per column, generous
// spacing, crossing-reduced ordering, and slotted orthogonal edge handles.
// Operates on Diana's native shape ({ id, x, y, width, height, type:'cloud-icon',
// cloudIcon:{ name, category } }) and connection ({ id, from, to, ... }) formats.
// ============================================================================

export const PHASE_HEADER_TYPE = 'phase-header';

// Ordered architectural phases (left -> right).
const PHASE_TIERS: Array<{ key: string; label: string }> = [
  { key: 'edge', label: 'INGRESS / EDGE' },
  { key: 'compute', label: 'COMPUTE & NETWORK' },
  { key: 'data', label: 'DATA' },
  { key: 'integration', label: 'INTEGRATION' },
  { key: 'security', label: 'SECURITY & IDENTITY' },
  { key: 'observability', label: 'OBSERVABILITY' },
];

const PHASE_INDEX: Record<string, number> = PHASE_TIERS.reduce((acc, t, i) => {
  acc[t.key] = i;
  return acc;
}, {} as Record<string, number>);

// Explicit service-key -> tier overrides (most reliable signal).
const TIER_BY_KEY: Record<string, string> = {};
const registerKeys = (tier: string, keys: string[]) => keys.forEach((k) => (TIER_BY_KEY[k] = tier));
registerKeys('edge', [
  'internet', 'user', 'users', 'load_balancer', 'cloud_load_balancing', 'cloud_cdn', 'cdn',
  'cloud_armor', 'api_gateway', 'apigee', 'cloud_dns', 'dns', 'global_load_balancer',
]);
registerKeys('compute', [
  'cloud_run', 'gke', 'kubernetes_engine', 'app_engine', 'cloud_functions', 'functions',
  'compute_engine', 'gce', 'vpc', 'cloud_nat', 'cloud_vpn', 'cloud_router', 'cloud_interconnect',
  'cloud_service_mesh', 'service_mesh',
]);
registerKeys('data', [
  'cloud_sql', 'alloydb', 'spanner', 'firestore', 'datastore', 'bigtable', 'cloud_storage',
  'storage', 'memorystore', 'redis', 'bigquery', 'dataflow', 'dataproc', 'filestore', 'looker',
]);
registerKeys('integration', [
  'pub_sub', 'pubsub', 'cloud_tasks', 'eventarc', 'workflows', 'cloud_scheduler', 'cloud_composer',
  'integration_connectors', 'api_hub',
]);
registerKeys('security', [
  'iam', 'cloud_iam', 'secret_manager', 'cloud_kms', 'kms', 'security_command_center', 'scc',
  'certificate_manager', 'cloud_identity', 'beyondcorp', 'identity_platform',
]);
registerKeys('observability', [
  'cloud_logging', 'logging', 'cloud_monitoring', 'monitoring', 'cloud_trace', 'trace',
  'error_reporting', 'cloud_profiler', 'cloud_debugger', 'cloud_operations',
]);

const TIER_BY_CATEGORY: Record<string, string> = {
  networking: 'edge',
  serverless: 'compute',
  containers: 'compute',
  compute: 'compute',
  api: 'compute',
  databases: 'data',
  database: 'data',
  storage: 'data',
  analytics: 'data',
  'ai/ml': 'data',
  messaging: 'integration',
  integration: 'integration',
  security: 'security',
  identity: 'security',
  operations: 'observability',
  monitoring: 'observability',
};

function serviceKeyFromShape(shape: any): string {
  const raw = String(shape?.cloudIcon?.name || shape?.text || '').trim().toLowerCase();
  return raw.replace(/[\s-]+/g, '_');
}

/** Resolve the architectural phase tier for a Diana service shape. */
export function tierForShape(shape: any): string {
  const key = serviceKeyFromShape(shape);
  const directTier = key ? TIER_BY_KEY[key] : undefined;
  if (directTier) return directTier;

  // Partial key match (e.g. "cloud_sql_postgres" -> cloud_sql).
  for (const k of Object.keys(TIER_BY_KEY)) {
    if (key && (key.includes(k) || k.includes(key))) {
      const partialTier = TIER_BY_KEY[k];
      if (partialTier) return partialTier;
    }
  }

  const category = String(shape?.cloudIcon?.category || '').trim().toLowerCase();
  const categoryTier = category ? TIER_BY_CATEGORY[category] : undefined;
  if (categoryTier) return categoryTier;

  return 'compute';
}

function connEndpoints(c: any): { from: string; to: string } {
  return {
    from: String(c?.from ?? c?.source ?? ''),
    to: String(c?.to ?? c?.target ?? ''),
  };
}

/**
 * Lay out a Diana architecture into tiered phase columns.
 * - Service shapes (type 'cloud-icon') are bucketed into ordered phase columns.
 * - Within-column order is refined with barycenter sweeps to reduce crossings.
 * - A bold header label shape is emitted per non-empty column.
 * - Edge handles are (re)assigned via assignEdgeAnchors to match final geometry
 *   and fan out across ports; edges are normalized to rounded-orthogonal routing.
 * Returns Diana-format shapes (services + phase headers) and connections.
 */
export function layoutTieredPhases(
  shapes: any[],
  connections: any[]
): { shapes: any[]; connections: any[] } {
  const allShapes = Array.isArray(shapes) ? shapes : [];
  const conns = Array.isArray(connections) ? connections : [];

  // Separate service icons from any other shapes; drop stale phase headers
  // (they are regenerated every layout pass).
  const serviceShapes = allShapes.filter((s) => s?.type === 'cloud-icon' && s?.cloudIcon);
  const passthrough = allShapes.filter(
    (s) => s?.type !== 'cloud-icon' && s?.type !== PHASE_HEADER_TYPE && !s?.isPhaseHeader
  );

  if (serviceShapes.length === 0) {
    return { shapes: allShapes, connections: conns };
  }

  const NODE_W = 150;
  const NODE_H = 120;
  const COL_GAP = 340; // center-to-center horizontal distance between columns
  const ROW_GAP = 168; // center-to-center vertical distance within a column
  const START_X = 140;
  const START_Y = 220;
  const HEADER_OFFSET = 92; // header sits this far above the topmost node row

  // 1. Bucket services into tiers.
  const byTier = new Map<number, any[]>();
  for (const s of serviceShapes) {
    const tierKey = tierForShape(s);
    const tierIdx = PHASE_INDEX[tierKey] ?? PHASE_INDEX['compute'] ?? 0;
    if (!byTier.has(tierIdx)) byTier.set(tierIdx, []);
    byTier.get(tierIdx)!.push(s);
  }

  const usedTiers = Array.from(byTier.keys()).sort((a, b) => a - b);

  // Map tierIdx -> column position (skips empty tiers so there are no gaps).
  const colByTier = new Map<number, number>();
  usedTiers.forEach((t, i) => colByTier.set(t, i));

  // 2. Within-column ordering via barycenter sweeps to reduce edge crossings.
  const order = new Map<string, number>(); // shape id -> row index within its column
  byTier.forEach((nodes) => nodes.forEach((n, i) => order.set(String(n.id), i)));

  // Adjacency among service nodes only.
  const neighbors = new Map<string, string[]>();
  serviceShapes.forEach((s) => neighbors.set(String(s.id), []));
  conns.forEach((c) => {
    const { from, to } = connEndpoints(c);
    if (neighbors.has(from) && neighbors.has(to)) {
      neighbors.get(from)!.push(to);
      neighbors.get(to)!.push(from);
    }
  });

  const sweep = (tiersAsc: number[]) => {
    for (const t of tiersAsc) {
      const nodes = byTier.get(t) || [];
      const bary = new Map<string, number>();
      for (const n of nodes) {
        const id = String(n.id);
        const ns = neighbors.get(id) || [];
        if (ns.length === 0) {
          bary.set(id, order.get(id) ?? 0);
          continue;
        }
        const avg = ns.reduce((sum, nb) => sum + (order.get(nb) ?? 0), 0) / ns.length;
        bary.set(id, avg);
      }
      nodes.sort((a, b) => (bary.get(String(a.id))! - bary.get(String(b.id))!));
      nodes.forEach((n, i) => order.set(String(n.id), i));
    }
  };

  const ascending = [...usedTiers];
  const descending = [...usedTiers].reverse();
  for (let pass = 0; pass < 3; pass++) {
    sweep(ascending);
    sweep(descending);
  }

  // 3. Position nodes. Vertically center each column around a shared midline.
  const maxRows = Math.max(...usedTiers.map((t) => (byTier.get(t) || []).length), 1);
  const centerY = START_Y + ((maxRows - 1) * ROW_GAP) / 2;

  const positionedServices: any[] = [];
  const headerShapes: any[] = [];

  for (const t of usedTiers) {
    const col = colByTier.get(t)!;
    const x = START_X + col * COL_GAP;
    const nodes = byTier.get(t) || [];
    const k = nodes.length;
    const colStartY = centerY - ((k - 1) * ROW_GAP) / 2;

    nodes.forEach((n, i) => {
      positionedServices.push({
        ...n,
        x,
        y: colStartY + i * ROW_GAP,
        width: NODE_W,
        height: NODE_H,
        _changeType: n._changeType || 'added',
      });
    });

    const phaseTier = PHASE_TIERS[t]!;
    headerShapes.push({
      id: `phase-header-${phaseTier.key}`,
      type: PHASE_HEADER_TYPE,
      isPhaseHeader: true,
      x,
      y: Math.min(colStartY, START_Y) - HEADER_OFFSET,
      width: NODE_W,
      height: 34,
      text: phaseTier.label,
    });
  }

  // 4. Recompute edge handles for the final geometry + slot fan-out.
  const tmpNodes = positionedServices.map((s) => ({
    id: String(s.id),
    type: 'designerService',
    position: { x: s.x, y: s.y },
    width: s.width,
    height: s.height,
    data: { width: s.width, height: s.height },
  })) as unknown as Node[];

  const tmpEdges = conns
    .map((c) => {
      const { from, to } = connEndpoints(c);
      return { id: String(c.id), source: from, target: to } as Edge;
    })
    .filter((e) => e.source && e.target);

  const anchored = assignEdgeAnchors(tmpNodes, tmpEdges);
  const handleById = new Map<string, { sourceHandle?: string; targetHandle?: string }>();
  anchored.forEach((e) =>
    handleById.set(String(e.id), {
      sourceHandle: (e as any).sourceHandle,
      targetHandle: (e as any).targetHandle,
    })
  );

  const layoutedConns = conns.map((c) => {
    const h = handleById.get(String(c.id));
    return {
      ...c,
      ...(h?.sourceHandle ? { sourceHandle: h.sourceHandle } : {}),
      ...(h?.targetHandle ? { targetHandle: h.targetHandle } : {}),
      // Rounded-orthogonal routing for a clean reference-architecture look,
      // while preserving Diana's semantic color/label/dash via style/label.
      rfType: 'custom',
      type: 'custom',
    };
  });

  return {
    shapes: [...passthrough, ...positionedServices, ...headerShapes],
    connections: layoutedConns,
  };
}

type Rect = { x: number; y: number; width: number; height: number };

function getNodeDims(node: Node): { width: number; height: number } {
  const w =
    (typeof (node as any)?.measured?.width === 'number' && (node as any).measured.width > 0
      ? (node as any).measured.width
      : undefined) ??
    (typeof node.width === 'number' && node.width > 0 ? node.width : undefined) ??
    (typeof (node as any)?.style?.width === 'number' ? (node as any).style.width : undefined) ??
    (typeof (node as any)?.data?.width === 'number' ? (node as any).data.width : undefined) ??
    ITEM_WIDTH;
  const h =
    (typeof (node as any)?.measured?.height === 'number' && (node as any).measured.height > 0
      ? (node as any).measured.height
      : undefined) ??
    (typeof node.height === 'number' && node.height > 0 ? node.height : undefined) ??
    (typeof (node as any)?.style?.height === 'number' ? (node as any).style.height : undefined) ??
    (typeof (node as any)?.data?.height === 'number' ? (node as any).data.height : undefined) ??
    ITEM_HEIGHT;
  return { width: w, height: h };
}

function getNodeAbsoluteRect(nodeId: string, nodeById: Map<string, Node>, seen = new Set<string>()): Rect | null {
  const node = nodeById.get(nodeId);
  if (!node) return null;
  if (seen.has(nodeId)) return null;
  seen.add(nodeId);

  const { width, height } = getNodeDims(node);
  const pos = node.position ?? { x: 0, y: 0 };

  const parentId = (node as any).parentId as string | undefined;
  if (!parentId) {
    return { x: pos.x, y: pos.y, width, height };
  }

  const parentRect = getNodeAbsoluteRect(parentId, nodeById, seen);
  if (!parentRect) {
    return { x: pos.x, y: pos.y, width, height };
  }

  return { x: parentRect.x + pos.x, y: parentRect.y + pos.y, width, height };
}

type HandleSide = 'top' | 'bottom' | 'left' | 'right';

function slotFromRatio(ratio: number): 0 | 1 | 2 {
  if (ratio < 1 / 3) return 0;
  if (ratio > 2 / 3) return 2;
  return 1;
}

function pickSlot(from: Rect, to: Rect, side: HandleSide): 0 | 1 | 2 {
  const toCx = to.x + to.width / 2;
  const toCy = to.y + to.height / 2;

  if (side === 'left' || side === 'right') {
    const ratio = (toCy - from.y) / Math.max(1, from.height);
    return slotFromRatio(ratio);
  }

  const ratio = (toCx - from.x) / Math.max(1, from.width);
  return slotFromRatio(ratio);
}

function allocateSlot(
  usedSlots: Map<string, Set<0 | 1 | 2>>,
  key: string,
  ideal: 0 | 1 | 2
): 0 | 1 | 2 {
  const used = usedSlots.get(key) ?? new Set<0 | 1 | 2>();

  // Always prefer middle first (slot 1)
  if (!used.has(1)) {
    used.add(1);
    usedSlots.set(key, used);
    return 1;
  }

  // Then try an "ideal" slot if available
  if (!used.has(ideal)) {
    used.add(ideal);
    usedSlots.set(key, used);
    return ideal;
  }

  // Finally, try the remaining outer slots
  const order: Array<0 | 2> = [0, 2];
  for (const s of order) {
    if (!used.has(s)) {
      used.add(s);
      usedSlots.set(key, used);
      return s;
    }
  }

  // Worst case, reuse middle
  return 1;
}

function isPortBasedNode(node: Node | undefined): boolean {
  const t = String((node as any)?.type ?? '');
  return t === 'gcpService' || t === 'aiAgent' || t === 'aiCluster';
}

function portPrefix(side: HandleSide): 'n' | 'e' | 's' | 'w' {
  if (side === 'top') return 'n';
  if (side === 'right') return 'e';
  if (side === 'bottom') return 's';
  return 'w';
}

function designerHandleId(side: HandleSide, kind: 'source' | 'target', slot: 0 | 1 | 2): string {
  if (slot === 1) return `${side}-${kind}`;
  return `${side}-${kind}-${slot}`;
}

function portHandleId(nodeId: string, side: HandleSide, slot: 0 | 1 | 2): string {
  return `${nodeId}-${portPrefix(side)}${slot}`;
}

function chooseHandleSides(source: Rect, target: Rect): { sourceHandle: HandleSide; targetHandle: HandleSide } {
  const sourceCx = source.x + source.width / 2;
  const sourceCy = source.y + source.height / 2;
  const targetCx = target.x + target.width / 2;
  const targetCy = target.y + target.height / 2;

  const dx = targetCx - sourceCx;
  const dy = targetCy - sourceCy;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) return { sourceHandle: 'right', targetHandle: 'left' };
    return { sourceHandle: 'left', targetHandle: 'right' };
  }

  if (dy >= 0) return { sourceHandle: 'bottom', targetHandle: 'top' };
  return { sourceHandle: 'top', targetHandle: 'bottom' };
}

export function assignEdgeAnchors<T extends Node, U extends Edge>(nodes: T[], edges: U[]): U[] {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];
  const nodeById = new Map<string, Node>(safeNodes.map((n) => [n.id, n] as const));

  const usedSlots = new Map<string, Set<0 | 1 | 2>>();

  return safeEdges.map((edge) => {
    const sourceId = String(edge.source);
    const targetId = String(edge.target);
    const sourceNode = nodeById.get(sourceId);
    const targetNode = nodeById.get(targetId);

    const sourceRect = getNodeAbsoluteRect(sourceId, nodeById);
    const targetRect = getNodeAbsoluteRect(targetId, nodeById);
    const handles = sourceRect && targetRect ? chooseHandleSides(sourceRect, targetRect) : null;

    const idealSourceSlot = handles && sourceRect && targetRect ? pickSlot(sourceRect, targetRect, handles.sourceHandle) : 1;
    const idealTargetSlot = handles && sourceRect && targetRect ? pickSlot(targetRect, sourceRect, handles.targetHandle) : 1;

    const sourceSlot = handles
      ? allocateSlot(usedSlots, `${sourceId}:${handles.sourceHandle}:out`, idealSourceSlot)
      : 1;
    const targetSlot = handles
      ? allocateSlot(usedSlots, `${targetId}:${handles.targetHandle}:in`, idealTargetSlot)
      : 1;

    const sourceHandleId = (() => {
      if (!handles) return undefined;
      if (isPortBasedNode(sourceNode)) return portHandleId(sourceId, handles.sourceHandle, sourceSlot);
      return designerHandleId(handles.sourceHandle, 'source', sourceSlot);
    })();

    const targetHandleId = (() => {
      if (!handles) return undefined;
      if (isPortBasedNode(targetNode)) return portHandleId(targetId, handles.targetHandle, targetSlot);
      return designerHandleId(handles.targetHandle, 'target', targetSlot);
    })();

    return {
      ...edge,
      ...(sourceHandleId ? { sourceHandle: sourceHandleId } : {}),
      ...(targetHandleId ? { targetHandle: targetHandleId } : {}),
    };
  }) as U[];
}

/**
 * Calculates a DAG-based hierarchical layout for nodes based on edge connections.
 * Nodes are placed in layers based on their dependencies (topological sort).
 * This creates a proper left-to-right or top-to-bottom flow.
 */
export function calculateHierarchicalLayout<T extends Node, U extends Edge>(
  nodes: T[],
  edges: U[]
): { nodes: T[]; edges: U[] } {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];

  if (safeNodes.length === 0) {
    return { nodes: [], edges: [] };
  }

  // Skip cluster nodes for layout calculation
  const serviceNodes = safeNodes.filter(n => n.type !== 'aiCluster');
  const clusterNodes = safeNodes.filter(n => n.type === 'aiCluster');

  if (serviceNodes.length === 0) {
    return { nodes: safeNodes, edges: safeEdges };
  }

  // Fallback to Grid Layout if there are no connections (prevents vertical strip)
  if (safeEdges.length === 0) {
    const gridNodes: T[] = [];
    // Calculate optimal grid dimensions
    const count = serviceNodes.length;
    const cols = Math.ceil(Math.sqrt(count * 1.5)); // Slightly wider aspect ratio
    
    serviceNodes.forEach((node, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      
      gridNodes.push({
        ...node,
        position: { 
          x: START_X + col * (ITEM_WIDTH + 80), 
          y: START_Y + row * (ITEM_HEIGHT + 80) 
        },
        width: ITEM_WIDTH,
        height: ITEM_HEIGHT,
        data: {
          ...node.data,
          width: ITEM_WIDTH,
          height: ITEM_HEIGHT,
        }
      } as T);
    });
    
    // Add cluster nodes back
    clusterNodes.forEach(n => gridNodes.push(n));
    
    return { nodes: gridNodes, edges: safeEdges };
  }

  // Build adjacency lists for the graph
  const nodeIds = new Set(serviceNodes.map(n => n.id));
  const outgoing = new Map<string, string[]>(); // node -> nodes it connects TO
  const incoming = new Map<string, string[]>(); // node -> nodes that connect TO it
  
  serviceNodes.forEach(n => {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
  });

  safeEdges.forEach(e => {
    const src = String(e.source);
    const tgt = String(e.target);
    if (nodeIds.has(src) && nodeIds.has(tgt)) {
      outgoing.get(src)?.push(tgt);
      incoming.get(tgt)?.push(src);
    }
  });

  // Assign layers using longest path from sources (nodes with no incoming edges)
  const layers = new Map<string, number>();
  
  // Find source nodes (no incoming edges)
  const sources = serviceNodes.filter(n => (incoming.get(n.id)?.length || 0) === 0);
  
  // BFS to assign layers based on longest path
  function assignLayers() {
    // Initialize all nodes to layer 0
    serviceNodes.forEach(n => layers.set(n.id, 0));
    
    // For each node, layer = max(layer of all predecessors) + 1
    // We need to process in topological order
    const visited = new Set<string>();
    const queue: string[] = [];
    
    // Start with sources
    sources.forEach(n => {
      queue.push(n.id);
      layers.set(n.id, 0);
    });
    
    // If no sources found (cycle or disconnected), start with first node
    if (queue.length === 0 && serviceNodes.length > 0) {
      serviceNodes.forEach((n, i) => {
        layers.set(n.id, 0);
        if (i === 0) queue.push(n.id);
      });
    }

    while (queue.length > 0) {
      const nodeId = queue.shift()!;
      if (visited.has(nodeId)) continue;
      visited.add(nodeId);
      
      const currentLayer = layers.get(nodeId) || 0;
      const targets = outgoing.get(nodeId) || [];
      
      targets.forEach(targetId => {
        const existingLayer = layers.get(targetId) || 0;
        const newLayer = currentLayer + 1;
        if (newLayer > existingLayer) {
          layers.set(targetId, newLayer);
        }
        if (!visited.has(targetId)) {
          queue.push(targetId);
        }
      });
    }
    
    // Handle any unvisited nodes (disconnected components)
    serviceNodes.forEach(n => {
      if (!visited.has(n.id)) {
        layers.set(n.id, 0);
      }
    });
  }

  assignLayers();

  // Group nodes by layer
  const layerGroups = new Map<number, T[]>();
  serviceNodes.forEach(n => {
    const layer = layers.get(n.id) || 0;
    if (!layerGroups.has(layer)) {
      layerGroups.set(layer, []);
    }
    layerGroups.get(layer)!.push(n);
  });

  // Sort layers
  const sortedLayers = Array.from(layerGroups.keys()).sort((a, b) => a - b);
  
  // Layout parameters for flow-based layout - WIDE SPACING
  const LAYER_GAP = 350; // Horizontal gap between layers (left-to-right flow)
  const NODE_GAP = 200;  // Vertical gap between nodes in same layer
  const START_X = 150;
  const START_Y = 150;

  // Position nodes layer by layer (left to right)
  const layoutedNodes: T[] = [];
  
  sortedLayers.forEach((layerNum, layerIndex) => {
    const nodesInLayer = layerGroups.get(layerNum) || [];
    const layerX = START_X + (layerIndex * LAYER_GAP);
    
    // Center nodes vertically in this layer
    const startY = START_Y;
    
    nodesInLayer.forEach((node, nodeIndex) => {
      const nodeY = startY + (nodeIndex * NODE_GAP);
      
      layoutedNodes.push({
        ...node,
        position: { x: layerX, y: nodeY },
        width: ITEM_WIDTH,
        height: ITEM_HEIGHT,
        data: {
          ...node.data,
          width: ITEM_WIDTH,
          height: ITEM_HEIGHT,
        }
      } as T);
    });
  });

  // Add back any cluster nodes (positioned separately)
  clusterNodes.forEach(n => {
    layoutedNodes.push(n);
  });

  // Professional blue color for edges (like Picture 1)
  const EDGE_COLOR = '#4A90D9';

  // Update edges with orthogonal routing (smoothstep) for professional look
  const anchoredEdges = assignEdgeAnchors(layoutedNodes, safeEdges);
  const layoutedEdges = anchoredEdges.map((edge) => {
    // Use smoothstep for orthogonal routing (professional look like Picture 1)
    return {
      ...edge,
      type: 'smoothstep',
      animated: false,
      style: { 
        ...(edge as any).style, 
        strokeWidth: 2, 
        stroke: EDGE_COLOR,
        strokeDasharray: '6 4', // Dashed line like Picture 1
      },
      markerEnd: { 
        type: MarkerType.ArrowClosed, 
        color: EDGE_COLOR,
        width: 20,
        height: 20,
      },
      pathOptions: {
        borderRadius: 8, // Rounded corners on orthogonal bends
      },
    };
  }) as U[];

  return { nodes: layoutedNodes, edges: layoutedEdges };
}
