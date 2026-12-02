"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Code,
  Download,
  Copy,
  Check,
  X,
  Layers,
  GitBranch,
  Box,
  FileCode,
  Server,
  ChevronDown,
} from 'lucide-react';
import type { DiagramArtifact, ApiSpecArtifact, K8sArtifact } from '@/hooks/useArchitectureBuilder';

interface DocumentationPanelProps {
  diagrams: DiagramArtifact[];
  apiSpecs: ApiSpecArtifact[];
  k8sManifests: K8sArtifact[];
  onGenerateDiagram: (type: string) => void;
  onGenerateApiSpec: () => void;
  onGenerateK8s: (resourceType: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const DIAGRAM_TYPES = [
  { id: 'component', name: 'Component Diagram', icon: Box },
  { id: 'sequence', name: 'Sequence Diagram', icon: GitBranch },
  { id: 'c4', name: 'C4 Diagram', icon: Layers },
  { id: 'mermaid', name: 'Mermaid Flowchart', icon: FileCode },
];

const K8S_RESOURCES = [
  { id: 'deployment', name: 'Deployment' },
  { id: 'service', name: 'Service' },
  { id: 'ingress', name: 'Ingress' },
  { id: 'configmap', name: 'ConfigMap' },
  { id: 'hpa', name: 'HPA (Autoscaler)' },
  { id: 'full', name: 'Full Stack' },
];

export default function DocumentationPanel({
  diagrams,
  apiSpecs,
  k8sManifests,
  onGenerateDiagram,
  onGenerateApiSpec,
  onGenerateK8s,
  isOpen,
  onClose,
}: DocumentationPanelProps) {
  const [activeTab, setActiveTab] = useState<'diagrams' | 'api' | 'k8s'>('diagrams');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const downloadFile = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 50 }}
      className="fixed bottom-0 left-0 right-0 h-96 bg-white shadow-2xl z-40 border-t flex flex-col"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-slate-50">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-slate-600" />
            <h2 className="font-semibold text-slate-800">Documentation</h2>
          </div>
          
          {/* Tabs */}
          <div className="flex gap-1 bg-slate-200 rounded-lg p-1">
            <button
              onClick={() => setActiveTab('diagrams')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'diagrams'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Diagrams ({diagrams.length})
            </button>
            <button
              onClick={() => setActiveTab('api')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'api'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              API Specs ({apiSpecs.length})
            </button>
            <button
              onClick={() => setActiveTab('k8s')}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'k8s'
                  ? 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              K8s ({k8sManifests.length})
            </button>
          </div>
        </div>
        
        <button
          onClick={onClose}
          className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors"
        >
          <X className="w-5 h-5 text-slate-500" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden flex">
        {/* Generate Buttons Sidebar */}
        <div className="w-48 border-r bg-slate-50 p-3 flex flex-col gap-2">
          <p className="text-xs font-semibold text-slate-500 uppercase mb-1">Generate New</p>
          
          {activeTab === 'diagrams' && (
            <>
              {DIAGRAM_TYPES.map((type) => (
                <button
                  key={type.id}
                  onClick={() => onGenerateDiagram(type.id)}
                  className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-200 rounded-lg transition-colors text-left"
                >
                  <type.icon className="w-4 h-4" />
                  {type.name}
                </button>
              ))}
            </>
          )}
          
          {activeTab === 'api' && (
            <button
              onClick={onGenerateApiSpec}
              className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-200 rounded-lg transition-colors text-left"
            >
              <Code className="w-4 h-4" />
              OpenAPI Spec
            </button>
          )}
          
          {activeTab === 'k8s' && (
            <>
              {K8S_RESOURCES.map((resource) => (
                <button
                  key={resource.id}
                  onClick={() => onGenerateK8s(resource.id)}
                  className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-200 rounded-lg transition-colors text-left"
                >
                  <Server className="w-4 h-4" />
                  {resource.name}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait">
            {activeTab === 'diagrams' && (
              <motion.div
                key="diagrams"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                {diagrams.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <Layers className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No diagrams generated yet</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Ask Diana to generate a diagram or use the buttons on the left
                    </p>
                  </div>
                ) : (
                  diagrams.map((diagram) => (
                    <div key={diagram.id} className="border rounded-lg overflow-hidden">
                      <button
                        onClick={() => setExpandedItem(expandedItem === diagram.id ? null : diagram.id)}
                        className="w-full flex items-center justify-between p-3 hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-purple-100 rounded-lg">
                            <FileCode className="w-4 h-4 text-purple-600" />
                          </div>
                          <div className="text-left">
                            <h3 className="font-medium text-slate-800">{diagram.title}</h3>
                            <p className="text-xs text-slate-500">
                              {diagram.type} • {new Date(diagram.timestamp).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(diagram.code, diagram.id);
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                            title="Copy code"
                          >
                            {copiedId === diagram.id ? (
                              <Check className="w-4 h-4 text-green-500" />
                            ) : (
                              <Copy className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFile(diagram.code, `${diagram.title.replace(/\s+/g, '-')}.${diagram.type === 'mermaid' ? 'md' : 'puml'}`, 'text/plain');
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                            title="Download"
                          >
                            <Download className="w-4 h-4 text-slate-400" />
                          </button>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${expandedItem === diagram.id ? 'rotate-180' : ''}`} />
                        </div>
                      </button>
                      
                      {expandedItem === diagram.id && (
                        <div className="border-t bg-slate-900 p-4">
                          <pre className="text-sm text-green-400 font-mono overflow-x-auto">
                            {diagram.code}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </motion.div>
            )}

            {activeTab === 'api' && (
              <motion.div
                key="api"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                {apiSpecs.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <Code className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No API specs generated yet</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Ask Diana to generate an OpenAPI spec for your services
                    </p>
                  </div>
                ) : (
                  apiSpecs.map((spec) => (
                    <div key={spec.id} className="border rounded-lg overflow-hidden">
                      <button
                        onClick={() => setExpandedItem(expandedItem === spec.id ? null : spec.id)}
                        className="w-full flex items-center justify-between p-3 hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-blue-100 rounded-lg">
                            <Code className="w-4 h-4 text-blue-600" />
                          </div>
                          <div className="text-left">
                            <h3 className="font-medium text-slate-800">{spec.title}</h3>
                            <p className="text-xs text-slate-500">
                              {spec.format} v{spec.version} • {new Date(spec.timestamp).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(spec.spec, spec.id);
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                          >
                            {copiedId === spec.id ? (
                              <Check className="w-4 h-4 text-green-500" />
                            ) : (
                              <Copy className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFile(spec.spec, `${spec.title.replace(/\s+/g, '-')}.yaml`, 'text/yaml');
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                          >
                            <Download className="w-4 h-4 text-slate-400" />
                          </button>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${expandedItem === spec.id ? 'rotate-180' : ''}`} />
                        </div>
                      </button>
                      
                      {expandedItem === spec.id && (
                        <div className="border-t bg-slate-900 p-4">
                          <pre className="text-sm text-green-400 font-mono overflow-x-auto whitespace-pre-wrap">
                            {spec.spec}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </motion.div>
            )}

            {activeTab === 'k8s' && (
              <motion.div
                key="k8s"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-3"
              >
                {k8sManifests.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <Server className="w-12 h-12 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No K8s manifests generated yet</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Ask Diana to generate Kubernetes manifests for your architecture
                    </p>
                  </div>
                ) : (
                  k8sManifests.map((manifest) => (
                    <div key={manifest.id} className="border rounded-lg overflow-hidden">
                      <button
                        onClick={() => setExpandedItem(expandedItem === manifest.id ? null : manifest.id)}
                        className="w-full flex items-center justify-between p-3 hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-cyan-100 rounded-lg">
                            <Server className="w-4 h-4 text-cyan-600" />
                          </div>
                          <div className="text-left">
                            <h3 className="font-medium text-slate-800">{manifest.name}</h3>
                            <p className="text-xs text-slate-500">
                              {manifest.resourceType} {manifest.namespace && `• ${manifest.namespace}`} • {new Date(manifest.timestamp).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              copyToClipboard(manifest.manifest, manifest.id);
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                          >
                            {copiedId === manifest.id ? (
                              <Check className="w-4 h-4 text-green-500" />
                            ) : (
                              <Copy className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadFile(manifest.manifest, `${manifest.name}-${manifest.resourceType}.yaml`, 'text/yaml');
                            }}
                            className="p-1.5 hover:bg-slate-200 rounded transition-colors"
                          >
                            <Download className="w-4 h-4 text-slate-400" />
                          </button>
                          <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${expandedItem === manifest.id ? 'rotate-180' : ''}`} />
                        </div>
                      </button>
                      
                      {expandedItem === manifest.id && (
                        <div className="border-t bg-slate-900 p-4">
                          <pre className="text-sm text-green-400 font-mono overflow-x-auto whitespace-pre-wrap">
                            {manifest.manifest}
                          </pre>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
