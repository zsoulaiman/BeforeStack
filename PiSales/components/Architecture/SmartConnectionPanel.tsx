"use client";

import { useState, useEffect } from 'react';
import { Zap, Database, Server, Cloud, ArrowRight, HardDrive, Shield, BarChart3 } from 'lucide-react';
import { useReactFlow } from '@xyflow/react';

interface ConnectionSuggestion {
  from: string;
  to: string;
  toLabel: string;
  reason: string;
  confidence: number;
  icon: React.ElementType;
}

interface SmartConnectionPanelProps {
  selectedNodeId: string | null;
}

export function SmartConnectionPanel({ selectedNodeId }: SmartConnectionPanelProps) {
  const [suggestions, setSuggestions] = useState<ConnectionSuggestion[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const { getNodes, getEdges, addEdges } = useReactFlow();

  useEffect(() => {
    if (!selectedNodeId) {
      setSuggestions([]);
      return;
    }

    // Generate smart suggestions
    const nodes = getNodes();
    const edges = getEdges();
    const selectedNode = nodes.find(n => n.id === selectedNodeId);
    
    if (!selectedNode) return;

    const newSuggestions = generateSuggestions(selectedNode, nodes, edges);
    setSuggestions(newSuggestions);
    setIsVisible(true);
  }, [selectedNodeId, getNodes, getEdges]);

  const handleApplySuggestion = (suggestion: ConnectionSuggestion) => {
    const newEdge = {
      id: `${suggestion.from}-${suggestion.to}-${Date.now()}`,
      source: suggestion.from,
      target: suggestion.to,
      type: 'custom',
      data: { label: suggestion.reason },
      animated: false,
      style: { stroke: '#3B82F6', strokeWidth: 2.5 },
    };
    
    addEdges([newEdge]);
    
    // Remove applied suggestion
    setSuggestions(prev => prev.filter(s => s.to !== suggestion.to));
  };

  if (!selectedNodeId || suggestions.length === 0 || !isVisible) return null;

  return (
    <div className="absolute top-4 right-4 bg-white rounded-xl shadow-2xl border border-gray-200 p-4 w-80 z-50 animate-in slide-in-from-right duration-300">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-lg flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">Smart Connections</h3>
            <p className="text-xs text-gray-500">AI-powered suggestions</p>
          </div>
        </div>
        <button 
          onClick={() => setIsVisible(false)}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          ×
        </button>
      </div>
      
      <div className="space-y-2">
        {suggestions.map((suggestion, idx) => (
          <button
            key={idx}
            onClick={() => handleApplySuggestion(suggestion)}
            className="w-full flex items-center justify-between p-3 bg-gradient-to-r from-blue-50 to-indigo-50 hover:from-blue-100 hover:to-indigo-100 rounded-lg transition-all group border border-blue-100 hover:border-blue-300 hover:shadow-md"
          >
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                <suggestion.icon className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-left">
                <div className="text-sm font-medium text-gray-900">
                  {suggestion.toLabel}
                </div>
                <div className="text-xs text-gray-600">{suggestion.reason}</div>
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <div className="flex flex-col items-end">
                <span className="text-xs font-bold text-blue-600">
                  {suggestion.confidence}%
                </span>
                <span className="text-[10px] text-gray-400">match</span>
              </div>
              <ArrowRight className="w-4 h-4 text-blue-600 group-hover:translate-x-1 transition-transform" />
            </div>
          </button>
        ))}
      </div>
      
      <div className="mt-3 pt-3 border-t border-gray-100">
        <p className="text-[10px] text-gray-400 text-center">
          Click a suggestion to create connection
        </p>
      </div>
    </div>
  );
}

function generateSuggestions(selectedNode: any, allNodes: any[], existingEdges: any[]): ConnectionSuggestion[] {
  const suggestions: ConnectionSuggestion[] = [];
  const serviceKey = selectedNode.data?.serviceKey?.toLowerCase() || '';
  
  // Already connected nodes
  const connectedNodeIds = new Set(
    existingEdges
      .filter(e => e.source === selectedNode.id || e.target === selectedNode.id)
      .map(e => e.source === selectedNode.id ? e.target : e.source)
  );

  // Smart suggestion logic based on service types
  allNodes.forEach(node => {
    if (node.id === selectedNode.id || connectedNodeIds.has(node.id)) return;
    
    const targetKey = node.data?.serviceKey?.toLowerCase() || '';
    const targetCluster = node.data?.cluster?.toLowerCase() || '';
    const targetLabel = node.data?.label || 'Service';
    
    // Compute Engine connections
    if (serviceKey.includes('compute') || serviceKey.includes('gce')) {
      if (targetKey.includes('sql') || targetKey.includes('database') || targetCluster.includes('database')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Store application data',
          confidence: 95,
          icon: Database,
        });
      }
      if (targetKey.includes('storage') || targetKey.includes('gcs')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Store files and media',
          confidence: 90,
          icon: HardDrive,
        });
      }
      if (targetKey.includes('memorystore') || targetKey.includes('redis')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Cache frequently accessed data',
          confidence: 85,
          icon: Server,
        });
      }
    }
    
    // GKE connections
    if (serviceKey.includes('gke') || serviceKey.includes('kubernetes')) {
      if (targetKey.includes('sql') || targetKey.includes('database')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Persist container data',
          confidence: 95,
          icon: Database,
        });
      }
      if (targetKey.includes('artifact') || targetKey.includes('registry')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Pull container images',
          confidence: 90,
          icon: Cloud,
        });
      }
    }
    
    // Load Balancer connections
    if (serviceKey.includes('load_balancing') || serviceKey.includes('load_balancer')) {
      if (targetKey.includes('compute') || targetKey.includes('gke') || targetKey.includes('run')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Distribute traffic',
          confidence: 95,
          icon: Server,
        });
      }
    }
    
    // Cloud Run connections
    if (serviceKey.includes('run') || serviceKey.includes('functions')) {
      if (targetKey.includes('sql') || targetKey.includes('firestore')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Store serverless data',
          confidence: 90,
          icon: Database,
        });
      }
      if (targetKey.includes('pubsub')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Publish events',
          confidence: 85,
          icon: Cloud,
        });
      }
    }
    
    // BigQuery connections
    if (serviceKey.includes('bigquery')) {
      if (targetKey.includes('storage') || targetKey.includes('gcs')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Load data from storage',
          confidence: 90,
          icon: HardDrive,
        });
      }
      if (targetKey.includes('looker') || targetKey.includes('datastudio')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Visualize analytics',
          confidence: 95,
          icon: BarChart3,
        });
      }
    }
    
    // Security connections
    if (targetKey.includes('armor') || targetKey.includes('iam') || targetKey.includes('kms')) {
      if (!serviceKey.includes('armor') && !serviceKey.includes('iam') && !serviceKey.includes('kms')) {
        suggestions.push({
          from: selectedNode.id,
          to: node.id,
          toLabel: targetLabel,
          reason: 'Secure with access control',
          confidence: 75,
          icon: Shield,
        });
      }
    }
  });

  return suggestions.sort((a, b) => b.confidence - a.confidence).slice(0, 4);
}
