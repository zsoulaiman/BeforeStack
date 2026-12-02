import { useState, useCallback, useRef, useEffect } from 'react';
import dagre from 'dagre';
import type { GCPNode, GCPEdge } from '@/components/ArchitectureCanvas';

// Action types from Diana
interface ThinkingAction {
  type: 'thinking';
  message: string;
}

interface ClusterAction {
  type: 'cluster';
  name: string;
  message: string;
}

interface ServiceAction {
  type: 'service';
  key: string;
  label: string;
  cluster?: string;
  message: string;
  provider?: string;
  iconPath?: string;
  spec?: string;
}

interface ConnectionAction {
  type: 'connection';
  from: string;
  to: string;
  label?: string;
  message: string;
}

interface CompleteAction {
  type: 'complete';
  message: string;
}

interface RemoveConnectionAction {
  type: 'remove_connection';
  from: string;
  to: string;
  message: string;
}

interface RemoveServiceAction {
  type: 'remove_service';
  key: string;
  message: string;
}

type ArchitectureAction = ThinkingAction | ClusterAction | ServiceAction | ConnectionAction | CompleteAction | RemoveConnectionAction | RemoveServiceAction;

// Documentation / decision artifacts produced for the enterprise designer panels
export interface DiagramArtifact {
  id: string;
  title: string;
  type: string;
  code: string;
  timestamp: number;
}

export interface ApiSpecArtifact {
  id: string;
  title: string;
  format: string;
  version: string;
  spec: string;
  timestamp: number;
}

export interface K8sArtifact {
  id: string;
  name: string;
  resourceType: string;
  namespace?: string;
  manifest: string;
  timestamp: number;
}

export interface NoteArtifact {
  id: string;
  title: string;
  type: string;
  content: string;
  context?: string;
  decision?: string;
  consequences?: string[];
  timestamp: number;
}

export interface AppliedPattern {
  id: string;
  patternName: string;
  category: string;
  description: string;
  appliedAt: number;
}

// Known service base keys for icon mapping
const KNOWN_SERVICE_KEYS = [
  // GCP
  'cloud_cdn', 'cloud_load_balancing', 'compute_engine', 'cloud_run', 'gke',
  'cloud_sql', 'cloud_spanner', 'alloydb', 'bigquery', 'cloud_storage',
  'memorystore', 'pubsub', 'cloud_functions', 'cloud_armor',
  'cloud_monitoring', 'cloud_logging', 'cloud_trace', 'secret_manager',
  'cloud_kms', 'vertex_ai', 'dataflow', 'dataproc', 'cloud_composer',
  'firestore', 'bigtable', 'api_gateway', 'apigee', 'cloud_build',
  'artifact_registry', 'cloud_nat', 'cloud_vpn', 'cloud_interconnect',
  // AWS
  'cloudfront', 'elb', 'alb', 'nlb', 'ec2', 'lambda', 'ecs', 'fargate', 'eks',
  'app_runner', 'rds', 'aurora', 'dynamodb', 's3', 'elasticache', 'redis',
  'sqs', 'sns', 'kinesis', 'eventbridge', 'waf', 'shield',
  'cloudwatch', 'cloudtrail', 'secrets_manager', 'kms', 'cognito',
  'route53', 'sagemaker', 'glue', 'athena', 'redshift', 'step_functions',
  'amplify', 'appsync',
  // Azure
  'azure_cdn', 'azure_front_door', 'azure_lb', 'azure_app_gateway',
  'azure_vm', 'azure_functions', 'azure_app_service', 'azure_container_apps',
  'aks', 'azure_sql', 'cosmos_db', 'azure_mysql', 'azure_postgresql',
  'blob_storage', 'azure_files', 'azure_cache', 'azure_service_bus',
  'azure_event_hub', 'azure_event_grid', 'azure_api_management',
  'azure_waf', 'azure_firewall', 'azure_monitor', 'azure_log_analytics',
  'azure_key_vault', 'azure_ad', 'azure_ml', 'azure_synapse',
  'azure_databricks', 'azure_data_factory',
];

// Extract base service key from a unique key (e.g., "ec2_web" -> "ec2", "compute_engine_worker" -> "compute_engine")
function extractBaseServiceKey(uniqueKey: string): string {
  const lowerKey = uniqueKey.toLowerCase();
  
  // Sort by length descending to match longer keys first (e.g., "cloud_load_balancing" before "cloud")
  const sortedKeys = [...KNOWN_SERVICE_KEYS].sort((a, b) => b.length - a.length);
  
  for (const baseKey of sortedKeys) {
    if (lowerKey === baseKey || lowerKey.startsWith(`${baseKey}_`)) {
      return baseKey;
    }
  }
  
  // If no match found, return the original key
  return uniqueKey;
}

// Clusters whose connections represent governance/observability rather than
// data-flow. These used to be dropped entirely (leaving IAM/DNS/monitoring
// nodes orphaned); now they are kept and rendered as dashed grey edges.
const GOVERNANCE_PATTERNS = ['security', 'operations', 'monitoring', 'observability', 'logging', 'waf', 'identity', 'iam'];

const DATA_FLOW_EDGE_STYLE = { stroke: '#4285F4', strokeWidth: 2 };
const GOVERNANCE_EDGE_STYLE = { stroke: '#9AA0A6', strokeWidth: 1.5, strokeDasharray: '6 4' };

// Build a styled edge. Governance edges are dashed/grey and not animated so the
// canvas visually separates governance/observability links from data flow.
function buildEdge(
  id: string,
  source: string,
  target: string,
  opts: { label?: string; message?: string; governance?: boolean } = {}
): GCPEdge {
  const governance = !!opts.governance;
  return {
    id,
    source,
    target,
    type: 'custom',
    animated: !governance,
    style: governance ? GOVERNANCE_EDGE_STYLE : DATA_FLOW_EDGE_STYLE,
    markerEnd: {
      type: 'arrowclosed' as const,
      color: governance ? '#9AA0A6' : '#4285F4',
    },
    data: {
      label: opts.label || '',
      message: opts.message || opts.label || `Connection from ${source} to ${target}`,
      ...(governance ? { governance: true } : {}),
    },
  } as GCPEdge;
}

// Classify a node into an architectural tier (1=edge/ingress … 7=observability)
// and flag governance/observability nodes. Used by the orphan-reconciliation
// safety net so every service ends up connected to a logical neighbor.
function classifyNodeTier(node: GCPNode): { tier: number; governance: boolean } {
  const cluster = String(node.data?.cluster || '').toLowerCase();
  const key = String(node.data?.serviceKey || node.id || '').toLowerCase();
  const hay = `${cluster} ${key}`;
  if (/(iam|identity|kms|secret|security|armor|cognito|key_vault|azure_ad|shield)/.test(hay)) return { tier: 6, governance: true };
  if (/(monitor|logging|log_analytics|trace|observability|cloudwatch|cloudtrail|operations)/.test(hay)) return { tier: 7, governance: true };
  if (/(cdn|load_balanc|\blb\b|front_door|app_gateway|dns|route53|api_gateway|apigee|api_management|vpc|vpn|interconnect|nat|firewall|waf)/.test(hay)) return { tier: 1, governance: false };
  if (/(compute_engine|gke|aks|eks|cloud_run|app_runner|functions|lambda|\bec2\b|ecs|fargate|\bvm\b|app_service|container_apps|amplify)/.test(hay)) return { tier: 2, governance: false };
  if (/(sql|spanner|alloydb|firestore|bigtable|datastore|\brds\b|aurora|dynamodb|cosmos|mysql|postgres|storage|\bs3\b|blob|persistent_disk|filestore|files|memorystore|elasticache|redis|cache)/.test(hay)) return { tier: 3, governance: false };
  if (/(bigquery|dataflow|dataproc|composer|vertex|sagemaker|glue|athena|redshift|synapse|databricks|data_factory|\bml\b|kinesis|firehose)/.test(hay)) return { tier: 4, governance: false };
  if (/(pubsub|pub_sub|sqs|sns|eventbridge|event_hub|event_grid|service_bus|step_functions|appsync)/.test(hay)) return { tier: 5, governance: false };
  return { tier: 3, governance: false };
}

// Deterministic safety net: link every orphan node (degree 0) to its most
// logical neighbor so the architecture is never disconnected. Only ADDS edges.
function computeOrphanReconciliation(nodes: GCPNode[], edges: GCPEdge[]): GCPEdge[] {
  if (nodes.length < 2) return [];

  const degree = new Map<string, number>();
  nodes.forEach((n) => degree.set(n.id, 0));
  edges.forEach((e) => {
    if (degree.has(e.source)) degree.set(e.source, (degree.get(e.source) || 0) + 1);
    if (degree.has(e.target)) degree.set(e.target, (degree.get(e.target) || 0) + 1);
  });

  const existing = new Set(edges.map((e) => e.id));
  const linked = (a: string, b: string) => existing.has(`${a}-${b}`) || existing.has(`${b}-${a}`);

  const info = nodes.map((n) => ({ node: n, ...classifyNodeTier(n) }));
  const byDegreeDesc = <T extends { node: GCPNode }>(arr: T[]) =>
    [...arr].sort((a, b) => (degree.get(b.node.id) || 0) - (degree.get(a.node.id) || 0));

  const computeNodes = info.filter((i) => i.tier === 2);
  const hub = (byDegreeDesc(computeNodes)[0] || byDegreeDesc(info)[0]).node;

  const repByTier = new Map<number, GCPNode>();
  for (let t = 1; t <= 7; t++) {
    const inTier = info.filter((i) => i.tier === t);
    if (inTier.length) repByTier.set(t, byDegreeDesc(inTier)[0].node);
  }

  const additions: GCPEdge[] = [];
  const addEdge = (from: string, to: string, governance: boolean, label: string) => {
    if (from === to || linked(from, to) || existing.has(`${from}-${to}`)) return;
    existing.add(`${from}-${to}`);
    additions.push(buildEdge(`${from}-${to}`, from, to, { governance, label }));
  };

  for (const item of info) {
    if ((degree.get(item.node.id) || 0) > 0) continue;
    if (item.node.id === hub.id) continue;

    if (item.governance) {
      addEdge(item.node.id, hub.id, true, item.tier === 7 ? 'monitors' : 'secures');
    } else {
      let target: GCPNode | null = null;
      for (let t = item.tier - 1; t >= 1; t--) {
        if (repByTier.has(t)) { target = repByTier.get(t)!; break; }
      }
      if (!target) {
        for (let t = item.tier + 1; t <= 7; t++) {
          if (repByTier.has(t)) { target = repByTier.get(t)!; break; }
        }
      }
      if (!target) target = hub;
      addEdge(target.id, item.node.id, false, '');
    }
    degree.set(item.node.id, 1);
  }

  return additions;
}

export function useArchitectureBuilder() {
  const [nodes, setNodes] = useState<GCPNode[]>([]);
  const [edges, setEdges] = useState<GCPEdge[]>([]);
  const [clusters, setClusters] = useState<string[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [isBuilding, setIsBuilding] = useState(false);
  
  // Track processed actions to avoid duplicates
  const processedActionsRef = useRef<Set<string>>(new Set());

  const nodeClusterRef = useRef<Map<string, string>>(new Map());

  // Mirror latest nodes/edges into refs so the orphan-reconciliation safety net
  // can read the freshest state from inside async callbacks (e.g. stream.end).
  const nodesStateRef = useRef<GCPNode[]>([]);
  const edgesStateRef = useRef<GCPEdge[]>([]);
  useEffect(() => {
    nodesStateRef.current = nodes;
    edgesStateRef.current = edges;
  }, [nodes, edges]);

  // Track last parsed text length to avoid re-parsing same content
  const lastParsedLengthRef = useRef<number>(0);
  
  // Track cluster positions for layout
  const clusterPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  
  // Auto-layout using dagre
  const calculateNodePosition = useCallback((
    nodeId: string,
    existingNodes: GCPNode[]
  ): { x: number; y: number } => {
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));
    
    const nodeWidth = 140;
    const nodeHeight = 100;
    
    dagreGraph.setGraph({
      rankdir: 'LR',
      nodesep: 80,
      ranksep: 120,
      marginx: 50,
      marginy: 50,
    });
    
    // Add all existing nodes to graph
    existingNodes.forEach((node) => {
      dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
    });
    
    // Add the new node
    dagreGraph.setNode(nodeId, { width: nodeWidth, height: nodeHeight });
    
    // Add edges to help with layout
    edges.forEach((edge) => {
      if (dagreGraph.hasNode(edge.source) && dagreGraph.hasNode(edge.target)) {
        dagreGraph.setEdge(edge.source, edge.target);
      }
    });
    
    // Run layout
    dagre.layout(dagreGraph);
    
    // Get position for new node
    const nodeWithPosition = dagreGraph.node(nodeId);
    
    if (!nodeWithPosition) {
      // Fallback position if layout fails
      return { x: 100, y: 100 };
    }
    
    return {
      x: nodeWithPosition.x - nodeWidth / 2,
      y: nodeWithPosition.y - nodeHeight / 2,
    };
  }, [edges]);
  
  // Add an action to the architecture
  const addAction = useCallback((action: ArchitectureAction) => {
    console.log('🔵 addAction CALLED with:', action.type, action);
    
    // Create a simpler unique key based on action type and key/name
    let actionKey: string = action.type;
    if (action.type === 'service' && 'key' in action) {
      actionKey = `service-${action.key}`;
      console.log('🔑 Service key:', action.key);
    } else if (action.type === 'cluster' && 'name' in action) {
      actionKey = `cluster-${action.name}`;
      console.log('📦 Cluster name:', action.name);
    } else if (action.type === 'connection' && 'from' in action && 'to' in action) {
      actionKey = `connection-${action.from}-${action.to}`;
      console.log('🔗 Connection:', action.from, '->', action.to);
    }
    
    console.log('🆔 Action key:', actionKey);
    console.log('📋 Already processed:', Array.from(processedActionsRef.current));
    
    if (processedActionsRef.current.has(actionKey)) {
      console.log('⏭️ Skipping duplicate action:', actionKey);
      return;
    }
    
    console.log('✅ NEW ACTION - Adding to processed set');
    processedActionsRef.current.add(actionKey);
    setIsBuilding(true);
    
    console.log('🎬 Processing action:', action);
    
    switch (action.type) {
      case 'thinking':
        setMessages((prev) => [...prev, `💭 ${action.message}`]);
        break;
        
      case 'cluster':
        setClusters((prev) => {
          if (prev.includes(action.name)) {
            return prev;
          }
          // Store cluster position for layout
          const clusterIndex = prev.length;
          clusterPositionsRef.current.set(action.name, {
            x: 100 + (clusterIndex * 300),
            y: 100
          });
          return [...prev, action.name];
        });
        setMessages((prev) => [...prev, `📦 ${action.message}`]);
        break;
        
      case 'service':
        setNodes((prevNodes) => {
          // Use action.key as the node ID - Diana now generates unique keys like "ec2_web", "ec2_worker"
          // Only check for exact ID match, allowing duplicate service TYPES with different keys
          if (prevNodes.some(n => n.id === action.key)) {
            console.log('⚠️ Node with exact ID already exists:', action.key);
            return prevNodes;
          }
          
          // Extract base service type from the key for icon mapping
          // e.g., "ec2_web" -> "ec2", "compute_engine_worker" -> "compute_engine"
          const baseServiceKey = extractBaseServiceKey(action.key);
          
          // Calculate position using dagre
          const position = calculateNodePosition(action.key, prevNodes);
          console.log(`➕ Adding node: ${action.key} (base: ${baseServiceKey}) at position`, position);
          
          const newNode: GCPNode = {
            id: action.key,
            type: 'gcpService',
            data: {
              serviceKey: baseServiceKey, // Use base key for icon mapping
              label: action.label,
              ...(action.cluster ? { cluster: action.cluster } : {}),
              ...(action.provider ? { provider: action.provider } : {}),
              ...(action.spec ? { spec: action.spec } : {}),
              ...(action.iconPath ? { iconPath: action.iconPath } : {}),
            },
            position,
          };
          
          console.log('✅ Created node:', newNode);
          return [...prevNodes, newNode];
        });
        setMessages((prev) => [...prev, `🔧 ${action.message}`]);
        break;
        
      case 'connection':
        setEdges((prevEdges) => {
          const edgeId = `${action.from}-${action.to}`;
          
          // Check if edge already exists
          if (prevEdges.some(e => e.id === edgeId)) {
            console.log('Edge already exists:', edgeId);
            return prevEdges;
          }
          
          const newEdge: GCPEdge = {
            id: edgeId,
            source: action.from,
            target: action.to,
            ...(action.label ? { label: action.label } : {}),
            animated: true,
            type: 'smoothstep',
            style: { stroke: '#4285F4', strokeWidth: 2 },
            markerEnd: {
              type: 'arrowclosed',
              color: '#4285F4',
            },
          };
          
          return [...prevEdges, newEdge];
        });
        setMessages((prev) => [...prev, `🔗 ${action.message}`]);
        break;
        
      case 'complete':
        setMessages((prev) => [...prev, `✅ ${action.message}`]);
        setIsBuilding(false);
        break;
    }
  }, [calculateNodePosition]);
  
  // Parse streaming text for action tags
  const parseActions = useCallback((text: string): ArchitectureAction[] => {
    const actionRegex = /<action>(.*?)<\/action>/gs;
    const matches = text.matchAll(actionRegex);
    const actions: ArchitectureAction[] = [];
    
    console.log('🔍 Parsing text for actions, text length:', text.length);
    
    for (const match of matches) {
      try {
        const actionJson = match[1]?.trim();
        if (!actionJson) continue;
        console.log('📝 Found action JSON:', actionJson);
        const action = JSON.parse(actionJson) as ArchitectureAction;
        console.log('✅ Parsed action:', action);
        actions.push(action);
      } catch (error) {
        console.error('❌ Failed to parse action:', match[1], error);
      }
    }
    
    console.log(`📊 Total actions found: ${actions.length}`);
    return actions;
  }, []);
  
  // Process complete response text (called once after streaming)
  const processStreamChunk = useCallback((text: string) => {
    console.log('🔄 processStreamChunk called with text length:', text.length);
    
    // Don't clear - just process new actions (duplicates are handled by processedActionsRef)
    console.log('📥 Processing actions, already processed:', processedActionsRef.current.size);
    
    // First, let's see if there are any action tags at all
    const hasActionTags = text.includes('<action>');
    const hasClosingTags = text.includes('</action>');
    console.log('🔍 Has <action> tags:', hasActionTags, 'Has </action> tags:', hasClosingTags);
    
    // Try to find all matches first
    const allMatches = text.match(/<action>[\s\S]*?<\/action>/g);
    console.log('🔍 All matches found:', allMatches?.length || 0);
    if (allMatches && allMatches.length > 0) {
      console.log('🔍 First match:', allMatches[0].substring(0, 200));
    }
    
    // Parse all action tags
    const actionRegex = /<action>([\s\S]*?)<\/action>/g;
    let match;
    let actionCount = 0;
    
    while ((match = actionRegex.exec(text)) !== null) {
      try {
        const actionJson = match[1]?.trim();
        if (!actionJson) continue;
        console.log('🔍 Parsing JSON:', actionJson.substring(0, 100));
        const action = JSON.parse(actionJson);
        actionCount++;
        
        console.log(`📌 Action ${actionCount}:`, action.type, action);
        
        // Handle CLEAR action - explicitly clears canvas for new architecture
        if (action.type === 'clear') {
          console.log('🧹 CLEAR action received - clearing canvas for new architecture');
          setNodes([]);
          setEdges([]);
          setClusters([]);
          nodeClusterRef.current = new Map();
          processedActionsRef.current = new Set(['clear-done']);
          setIsBuilding(true);
          continue;
        }
        
        // When Diana starts a new architecture (thinking action), clear the canvas
        // Only clear once per thinking action (track it like other actions)
        if (action.type === 'thinking') {
          const thinkingKey = `thinking-${action.message?.substring(0, 30) || 'default'}`;
          if (!processedActionsRef.current.has(thinkingKey)) {
            processedActionsRef.current.add(thinkingKey);
            console.log('🧠 Thinking action - continuing build');
            setIsBuilding(true);
          }
          continue; // Don't process thinking as a node
        }
        
        // Process based on type
        if (action.type === 'service' && action.key) {
          const serviceKey = `service-${action.key}`;
          if (!processedActionsRef.current.has(serviceKey)) {
            processedActionsRef.current.add(serviceKey);
            console.log(`✅ Adding service: ${action.key}`);
            
            // Add node
            setNodes(prev => {
              if (prev.some(n => n.id === action.key)) {
                if (action.spec) {
                  return prev.map(n => {
                    if (n.id !== action.key) return n;
                    const currentSpec = (n.data as any)?.spec;
                    if (currentSpec) return n;
                    return {
                      ...n,
                      data: {
                        ...(n.data as any),
                        spec: action.spec,
                      },
                    };
                  });
                }
                console.log(`⚠️ Node ${action.key} already exists`);
                return prev;
              }

              nodeClusterRef.current.set(action.key, String(action.cluster || ''));

              const newNode: GCPNode = {
                id: action.key,
                type: 'gcpService',
                data: {
                  serviceKey: action.key,
                  label: action.label || action.key,
                  cluster: action.cluster,
                  provider: action.provider,
                  iconPath: action.iconPath,
                  ...(action.spec ? { spec: action.spec } : {}),
                },
                position: { x: 100 + (prev.length * 200), y: 100 + (prev.length * 50) },
              };
              console.log(`➕ Created node:`, newNode);
              return [...prev, newNode];
            });
          }
        } else if (action.type === 'connection' && action.from && action.to) {
          // Check if this is a REMOVE action (Diana sometimes uses remove: true flag)
          if (action.remove === true) {
            const removeKey = `remove-connection-${action.from}-${action.to}`;
            if (!processedActionsRef.current.has(removeKey)) {
              processedActionsRef.current.add(removeKey);
              console.log(`🗑️ Removing connection (via remove flag): ${action.from} -> ${action.to}`);
              setEdges(prev => {
                const edgeId = `${action.from}-${action.to}`;
                const filtered = prev.filter(e => e.id !== edgeId);
                console.log(`➖ Removed edge ${edgeId}, remaining: ${filtered.length}`);
                return filtered;
              });
            }
          } else {
            // ADD connection
            const connKey = `connection-${action.from}-${action.to}`;
            if (!processedActionsRef.current.has(connKey)) {
              processedActionsRef.current.add(connKey);
              console.log(`✅ Adding connection: ${action.from} -> ${action.to}`);

              // Governance/observability links (security, identity, monitoring,
              // logging, DNS…) are KEPT but rendered as dashed grey edges so they
              // read as governance rather than data-flow. Previously these were
              // dropped entirely, which left IAM/monitoring/DNS nodes orphaned.
              const fromCluster = String(nodeClusterRef.current.get(action.from) || '').trim().toLowerCase();
              const toCluster = String(nodeClusterRef.current.get(action.to) || '').trim().toLowerCase();
              const isGovernance = GOVERNANCE_PATTERNS.some(pattern =>
                fromCluster.includes(pattern) || toCluster.includes(pattern)
              );

              // Use setTimeout to ensure nodes are rendered before adding edges
              setTimeout(() => {
                setEdges(prev => {
                  const edgeId = `${action.from}-${action.to}`;
                  if (prev.some(e => e.id === edgeId)) {
                    return prev;
                  }
                  const newEdge = buildEdge(edgeId, action.from, action.to, {
                    label: action.label,
                    message: action.message,
                    governance: isGovernance,
                  });
                  console.log(`➕ Created edge:`, newEdge);
                  return [...prev, newEdge];
                });
              }, 100); // Small delay to ensure nodes are rendered first
            }
          }
        } else if (action.type === 'cluster' && action.name) {
          setClusters(prev => {
            if (prev.includes(action.name)) return prev;
            return [...prev, action.name];
          });
        } else if (action.type === 'remove_connection' && action.from && action.to) {
          const removeKey = `remove-connection-${action.from}-${action.to}`;
          if (!processedActionsRef.current.has(removeKey)) {
            processedActionsRef.current.add(removeKey);
            console.log(`🗑️ Removing connection: ${action.from} -> ${action.to}`);
            setEdges(prev => {
              const edgeId = `${action.from}-${action.to}`;
              const filtered = prev.filter(e => e.id !== edgeId);
              console.log(`➖ Removed edge ${edgeId}, remaining: ${filtered.length}`);
              return filtered;
            });
          }
        } else if ((action.type === 'remove_service' || action.type === 'remove') && action.key) {
          const removeKey = `remove-service-${action.key}`;
          if (!processedActionsRef.current.has(removeKey)) {
            processedActionsRef.current.add(removeKey);
            console.log(`🗑️ Removing service: ${action.key}`);

            nodeClusterRef.current.delete(action.key);

            // Remove the node
            setNodes(prev => {
              const filtered = prev.filter(n => n.id !== action.key);
              console.log(`➖ Removed node ${action.key}, remaining: ${filtered.length}`);
              return filtered;
            });
            // Also remove any edges connected to this node
            setEdges(prev => {
              const filtered = prev.filter(e => e.source !== action.key && e.target !== action.key);
              return filtered;
            });
          }
        } else if (action.type === 'status') {
          // Status messages for refactoring - just log, don't affect state
          console.log(`📋 Status: ${action.message || 'Processing...'}`);
          if (action.message) {
            setMessages(prev => [...prev, `📋 ${String(action.message)}`]);
          }
        } else if (action.type === 'complete') {
          const completeKey = 'complete-done';
          if (!processedActionsRef.current.has(completeKey)) {
            processedActionsRef.current.add(completeKey);
            console.log('✅ COMPLETE action received - ending build');
            setIsBuilding(false);
            if (action.message) {
              setMessages(prev => [...prev, `✅ ${String(action.message)}`]);
            }
          }
        }
      } catch (e) {
        console.error('❌ Failed to parse action:', match[1], e);
      }
    }
    
    console.log(`📊 Processed ${actionCount} actions total`);
  }, []);
  
  // Reset the builder
  const reset = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setClusters([]);
    setMessages([]);
    setIsBuilding(false);
    processedActionsRef.current.clear();
    lastParsedLengthRef.current = 0;
    console.log('🔄 Architecture builder reset');
  }, []);
  
  // Re-layout all nodes (useful after adding multiple nodes)
  const relayout = useCallback(() => {
    if (nodes.length === 0) return;
    
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));
    
    const nodeWidth = 140;
    const nodeHeight = 100;
    
    dagreGraph.setGraph({
      rankdir: 'LR',
      nodesep: 80,
      ranksep: 120,
      marginx: 50,
      marginy: 50,
    });
    
    // Add all nodes
    nodes.forEach((node) => {
      dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
    });
    
    // Add all edges
    edges.forEach((edge) => {
      dagreGraph.setEdge(edge.source, edge.target);
    });
    
    // Run layout
    dagre.layout(dagreGraph);
    
    // Update node positions
    setNodes((prevNodes) =>
      prevNodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);
        if (!nodeWithPosition) return node;
        
        return {
          ...node,
          position: {
            x: nodeWithPosition.x - nodeWidth / 2,
            y: nodeWithPosition.y - nodeHeight / 2,
          },
        };
      })
    );
  }, [nodes, edges]);
  
  // Load a saved architecture.
  // Normalizes every historical persistence shape into renderable nodes:
  // - backend chat-stream saves used type "service" + data.key
  // - designer DB rows are converted with type "custom" + data.cloudIcon
  // Anything not registered as "gcpService" renders as a default plain
  // rectangle in React Flow, which corrupted restored canvases.
  const loadArchitecture = useCallback((savedNodes: GCPNode[], savedEdges: GCPEdge[]) => {
    const normalizedNodes = (savedNodes || []).map((node: any) => {
      const data = node?.data || {};
      const cloudIcon = data.cloudIcon || null;
      const serviceKey = data.serviceKey || data.key || cloudIcon?.name || node?.id || '';
      return {
        ...node,
        type: 'gcpService',
        position: node?.position || { x: 100, y: 100 },
        data: {
          ...data,
          serviceKey,
          label: data.label || node?.text || serviceKey,
          ...(cloudIcon?.path && !data.iconPath ? { iconPath: cloudIcon.path } : {}),
          ...(cloudIcon?.provider && !data.provider ? { provider: cloudIcon.provider } : {}),
        },
      } as GCPNode;
    });

    const nodeIds = new Set(normalizedNodes.map((n) => n.id));
    const normalizedEdges = (savedEdges || [])
      .map((edge: any) => ({
        ...edge,
        id: edge?.id || `${edge?.source || edge?.from}-${edge?.target || edge?.to}`,
        source: edge?.source || edge?.from || '',
        target: edge?.target || edge?.to || '',
      }))
      .filter((e: any) => nodeIds.has(e.source) && nodeIds.has(e.target)) as GCPEdge[];

    setNodes(normalizedNodes);
    setEdges(normalizedEdges);
    setIsBuilding(false);
  }, []);

  // Deterministic safety net: after a generation completes, link any orphan
  // service (degree 0) to its most logical neighbor so the canvas is never
  // disconnected. Idempotent and additive — never removes existing edges.
  const reconcileOrphans = useCallback((): number => {
    const currentNodes = nodesStateRef.current;
    let added = 0;
    setEdges((prevEdges) => {
      const additions = computeOrphanReconciliation(currentNodes, prevEdges);
      added = additions.length;
      if (additions.length === 0) return prevEdges;
      console.log(`🩹 reconcileOrphans: adding ${additions.length} edge(s) to connect orphan services`);
      return [...prevEdges, ...additions];
    });
    return added;
  }, []);

  return {
    // State
    nodes,
    edges,
    clusters,
    messages,
    isBuilding,
    
    // Actions
    addAction,
    processStreamChunk,
    reset,
    relayout,
    loadArchitecture,
    reconcileOrphans,
    
    // Utilities
    parseActions,
  };
}

export type { ArchitectureAction };
