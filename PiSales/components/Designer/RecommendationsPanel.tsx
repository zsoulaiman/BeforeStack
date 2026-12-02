"use client";

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, 
  X, 
  Loader2, 
  CheckCircle, 
  Play, 
  RotateCcw,
  Shield,
  Zap,
  DollarSign,
  TrendingUp,
  Send,
  Bot
} from 'lucide-react';
import { useAuth } from '@/app/context/AuthContext';

interface Recommendation {
  id: string;
  category: 'performance' | 'security' | 'cost' | 'reliability';
  severity: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  action: string;
  action_type: 'add' | 'remove' | 'replace' | 'update';
  services_to_add?: string[];
  services_to_remove?: string[];
  services_to_replace?: Record<string, string>;
  connections_to_add?: { from: string; to: string }[];
  connections_to_remove?: { from: string; to: string }[];
}

interface RecommendationsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  shapes: any[];
  connections: any[];
  onShapesUpdate: (shapes: any[]) => void;
  onConnectionsUpdate: (connections: any[]) => void;
  architectureId?: string | number;
  architectureName?: string;
}

// Use empty string to make requests relative (through nginx proxy)
const BACKEND_URL = typeof window !== 'undefined' && window.location.port === '3000'
  ? 'http://localhost:8000'
  : '';

export default function RecommendationsPanel({
  isOpen,
  onClose,
  shapes,
  connections,
  onShapesUpdate,
  onConnectionsUpdate,
  architectureId
}: RecommendationsPanelProps) {
  const { user } = useAuth();
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [inferredPurpose, setInferredPurpose] = useState<string>("");
  const [appliedRecs, setAppliedRecs] = useState<Set<string>>(new Set());
  const [applyingRec, setApplyingRec] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  
  // Description dialog
  const [showDescriptionDialog, setShowDescriptionDialog] = useState(false);
  const [projectDescription, setProjectDescription] = useState("");

  // Store original state for revert
  const [originalShapes, setOriginalShapes] = useState<any[]>([]);
  const [originalConnections, setOriginalConnections] = useState<any[]>([]);

  // Reset state when panel closes
  useEffect(() => {
    if (!isOpen) {
      setAnalysisComplete(false);
      setRecommendations([]);
      setInferredPurpose("");
      setAppliedRecs(new Set());
      setHasChanges(false);
    }
  }, [isOpen]);

  // Analyze architecture with Diana
  const handleAnalyzeArchitecture = async (description?: string) => {
    if (!user?.email) {
      console.log('Missing user email');
      return;
    }
    
    // Store original state for potential revert
    setOriginalShapes(JSON.parse(JSON.stringify(shapes)));
    setOriginalConnections(JSON.parse(JSON.stringify(connections)));
    
    setIsAnalyzing(true);
    setAnalysisComplete(false);
    
    try {
      // Extract service names for the analysis
      const serviceNames = shapes
        .filter(s => s.type === 'cloud-icon' && s.cloudIcon)
        .map(s => s.cloudIcon?.name || s.text || 'Unknown');
      
      const serviceCategories = [...new Set(
        shapes
          .filter(s => s.type === 'cloud-icon' && s.cloudIcon?.category)
          .map(s => s.cloudIcon?.category)
      )];

      // If no description provided, ask for one
      if (!description && !projectDescription) {
        setShowDescriptionDialog(true);
        setIsAnalyzing(false);
        return;
      }

      const descToUse = description || projectDescription;

      // Call the backend analysis endpoint
      const requestBody: { 
        user_email: string; 
        architecture_id: string; 
        project_description?: string;
        canvas_data?: any;
      } = {
        user_email: user.email,
        architecture_id: architectureId ? String(architectureId) : 'canvas-temp',
        project_description: descToUse,
        canvas_data: {
          shapes: shapes,
          connections: connections,
          service_names: serviceNames,
          service_categories: serviceCategories
        }
      };
      
      console.log('Analyzing architecture:', requestBody);
      
      const res = await fetch(`${BACKEND_URL}/api/architecture/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      const data = await res.json();
      console.log('Analysis response:', data);
      
      if (!data.success) {
        console.error('Analysis failed:', data.message);
        alert(`Analysis failed: ${data.message}`);
        setIsAnalyzing(false);
        return;
      }
      
      if (data.needs_description) {
        setShowDescriptionDialog(true);
        setIsAnalyzing(false);
        return;
      }
      
      setInferredPurpose(data.inferred_purpose || "");
      setRecommendations(data.recommendations || []);
      setAnalysisComplete(true);
    } catch (err) {
      console.error('Failed to analyze architecture:', err);
      alert('Failed to connect to Diana. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Apply a recommendation
  const handleApplyRecommendation = async (rec: Recommendation) => {
    if (!user?.email) return;
    
    setApplyingRec(rec.id);
    
    try {
      // Build request body
      const requestBody: {
        user_email: string;
        architecture_id: string;
        recommendation_id: string;
        action_type: string;
        services_to_add?: string[];
        services_to_remove?: string[];
        services_to_replace?: Record<string, string>;
        connections_to_add?: { from: string; to: string }[];
        connections_to_remove?: { from: string; to: string }[];
        canvas_data?: any;
      } = {
        user_email: user.email,
        architecture_id: architectureId ? String(architectureId) : 'canvas-temp',
        recommendation_id: rec.id,
        action_type: rec.action_type || 'add',
        canvas_data: {
          shapes: shapes,
          connections: connections
        }
      };
      
      // Add services
      if (rec.services_to_add && rec.services_to_add.length > 0) {
        requestBody.services_to_add = rec.services_to_add;
      }
      // Remove services
      if (rec.services_to_remove && rec.services_to_remove.length > 0) {
        requestBody.services_to_remove = rec.services_to_remove;
      }
      // Replace services
      if (rec.services_to_replace && Object.keys(rec.services_to_replace).length > 0) {
        requestBody.services_to_replace = rec.services_to_replace;
      }
      // Add connections
      if (rec.connections_to_add && rec.connections_to_add.length > 0) {
        requestBody.connections_to_add = rec.connections_to_add;
      }
      // Remove connections
      if (rec.connections_to_remove && rec.connections_to_remove.length > 0) {
        requestBody.connections_to_remove = rec.connections_to_remove;
      }
      
      console.log('Applying recommendation:', requestBody);
      
      const res = await fetch(`${BACKEND_URL}/api/architecture/apply-recommendation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      const data = await res.json();
      console.log('Apply response:', data);
      
      if (data.success) {
        // Update shapes and connections with new data
        if (data.updated_shapes) {
          onShapesUpdate(data.updated_shapes);
        }
        if (data.updated_connections) {
          onConnectionsUpdate(data.updated_connections);
        }
        setHasChanges(true);
        setAppliedRecs(prev => new Set([...prev, rec.id]));
      } else {
        alert(`Failed to apply: ${data.message}`);
      }
    } catch (err) {
      console.error('Failed to apply recommendation:', err);
      alert('Failed to apply recommendation');
    } finally {
      setApplyingRec(null);
    }
  };

  // Revert all changes
  const handleRevert = () => {
    onShapesUpdate(JSON.parse(JSON.stringify(originalShapes)));
    onConnectionsUpdate(JSON.parse(JSON.stringify(originalConnections)));
    setHasChanges(false);
    setAppliedRecs(new Set());
  };

  // Submit description and analyze
  const handleSubmitDescription = () => {
    setShowDescriptionDialog(false);
    handleAnalyzeArchitecture(projectDescription);
  };

  // Helper functions
  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'performance': return <Zap className="w-4 h-4" />;
      case 'security': return <Shield className="w-4 h-4" />;
      case 'cost': return <DollarSign className="w-4 h-4" />;
      case 'reliability': return <TrendingUp className="w-4 h-4" />;
      default: return <Sparkles className="w-4 h-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'performance': return 'text-purple-600 bg-purple-100';
      case 'security': return 'text-red-600 bg-red-100';
      case 'cost': return 'text-green-600 bg-green-100';
      case 'reliability': return 'text-blue-600 bg-blue-100';
      default: return 'text-slate-600 bg-slate-100';
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high': return 'text-red-600 bg-red-50 border-red-200';
      case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'low': return 'text-green-600 bg-green-50 border-green-200';
      default: return 'text-slate-600 bg-slate-50 border-slate-200';
    }
  };

  const serviceCount = shapes.filter(s => s.type === 'cloud-icon').length;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, x: 350 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ x: 350, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed top-16 bottom-4 right-20 z-40 flex w-80 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl"
          >
            {/* Header */}
            <div className="border-b border-slate-200 bg-gradient-to-r from-amber-500 to-orange-500 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bot className="w-5 h-5 text-white" />
                  <h3 className="text-sm font-bold text-white">Diana Recommendations</h3>
                </div>
                <button
                  onClick={onClose}
                  className="rounded-xl p-2 text-white transition-colors hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {hasChanges && (
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={handleRevert}
                    className="flex-1 px-3 py-1.5 bg-white/20 text-white rounded-lg text-xs font-medium hover:bg-white/30 flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Revert
                  </button>
                  <span className="text-xs text-white/80">Changes applied</span>
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto">
              {/* Architecture Info */}
              <div className="p-3 bg-slate-50 border-b border-slate-200">
                <div className="text-xs text-slate-500 mb-1">Current Canvas</div>
                <div className="text-sm font-medium text-slate-700">
                  {serviceCount} services • {connections.length} connections
                </div>
              </div>

              {/* Analyze Button */}
              {!analysisComplete && (
                <div className="p-4">
                  <button
                    onClick={() => handleAnalyzeArchitecture()}
                    disabled={isAnalyzing || serviceCount === 0}
                    className={`w-full py-3 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 ${
                      isAnalyzing || serviceCount === 0
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600'
                    }`}
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Diana is analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Analyze with Diana
                      </>
                    )}
                  </button>
                  {serviceCount === 0 && (
                    <p className="text-xs text-slate-500 text-center mt-2">
                      Add some services to the canvas first
                    </p>
                  )}
                </div>
              )}

              {/* Recommendations List */}
              {analysisComplete && (
                <div className="divide-y divide-slate-100">
                  {/* Inferred Purpose */}
                  {inferredPurpose && (
                    <div className="p-3 bg-blue-50 border-b border-blue-100">
                      <p className="text-xs text-blue-600 font-medium">Detected Purpose:</p>
                      <p className="text-sm text-blue-800">{inferredPurpose}</p>
                    </div>
                  )}
                  
                  {/* Re-analyze button */}
                  <div className="p-3 bg-slate-50">
                    <button
                      onClick={() => {
                        setAnalysisComplete(false);
                        setRecommendations([]);
                        handleAnalyzeArchitecture(projectDescription);
                      }}
                      disabled={isAnalyzing}
                      className="w-full py-2 text-sm text-slate-600 hover:text-slate-800 flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-3 h-3" />
                      Re-analyze
                    </button>
                  </div>

                  {recommendations.length === 0 ? (
                    <div className="p-6 text-center">
                      <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
                      <p className="text-sm text-slate-700 font-medium">Your architecture looks great!</p>
                      <p className="text-xs text-slate-500 mt-1">Diana found no issues to address.</p>
                    </div>
                  ) : (
                    recommendations.map((rec) => {
                      const isApplied = appliedRecs.has(rec.id);
                      const isApplying = applyingRec === rec.id;
                      
                      // Action type styling
                      const actionTypeStyles = {
                        add: { bg: 'bg-green-100', text: 'text-green-700', label: 'Add' },
                        remove: { bg: 'bg-red-100', text: 'text-red-700', label: 'Remove' },
                        replace: { bg: 'bg-purple-100', text: 'text-purple-700', label: 'Replace' },
                        update: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Update' },
                      };
                      const actionType = rec.action_type || 'add';
                      const actionStyle = actionTypeStyles[actionType as keyof typeof actionTypeStyles] || actionTypeStyles.add;
                      
                      return (
                        <div key={rec.id} className={`p-3 ${isApplied ? 'bg-green-50' : 'hover:bg-slate-50'} transition-colors`}>
                          <div className="flex items-start gap-2">
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${getCategoryColor(rec.category)}`}>
                              {getCategoryIcon(rec.category)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                                <h4 className="font-medium text-slate-900 text-sm">{rec.title}</h4>
                              </div>
                              <div className="flex items-center gap-1 mb-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${actionStyle.bg} ${actionStyle.text}`}>
                                  {actionStyle.label}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium capitalize border ${getSeverityColor(rec.severity)}`}>
                                  {rec.severity}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mb-2 line-clamp-2">{rec.description}</p>
                              
                              {/* Services to Add */}
                              {rec.services_to_add && rec.services_to_add.length > 0 && (
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {rec.services_to_add.map(svc => (
                                    <span key={svc} className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px]">
                                      + {svc.replace(/_/g, ' ')}
                                    </span>
                                  ))}
                                </div>
                              )}
                              
                              {/* Services to Remove */}
                              {rec.services_to_remove && rec.services_to_remove.length > 0 && (
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {rec.services_to_remove.map(svc => (
                                    <span key={svc} className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px]">
                                      − {svc.replace(/_/g, ' ')}
                                    </span>
                                  ))}
                                </div>
                              )}
                              
                              {/* Services to Replace */}
                              {rec.services_to_replace && Object.keys(rec.services_to_replace).length > 0 && (
                                <div className="flex flex-wrap gap-1 mb-2">
                                  {Object.entries(rec.services_to_replace).map(([oldSvc, newSvc]) => (
                                    <span key={oldSvc} className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-[10px]">
                                      {oldSvc.replace(/_/g, ' ')} → {newSvc.replace(/_/g, ' ')}
                                    </span>
                                  ))}
                                </div>
                              )}
                              
                              <button
                                onClick={() => handleApplyRecommendation(rec)}
                                disabled={isApplied || isApplying}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                                  isApplied
                                    ? 'bg-green-100 text-green-700 cursor-default'
                                    : isApplying
                                    ? 'bg-slate-200 text-slate-400 cursor-wait'
                                    : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                                }`}
                              >
                                {isApplied ? (
                                  <>
                                    <CheckCircle className="w-3 h-3" />
                                    Applied
                                  </>
                                ) : isApplying ? (
                                  <>
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                    Applying...
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3 h-3" />
                                    Apply
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Description Dialog */}
      <AnimatePresence>
        {showDescriptionDialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
            onClick={() => setShowDescriptionDialog(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden"
              onClick={e => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Diana needs more context</h3>
                    <p className="text-sm text-slate-500">Help me understand your project better</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowDescriptionDialog(false)}
                  className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              
              <div className="p-6">
                <p className="text-sm text-slate-600 mb-4">
                  To provide accurate recommendations, please describe what this architecture is for. 
                  For example: "E-commerce platform with real-time inventory" or "ML pipeline for image classification"
                </p>
                
                <textarea
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                  placeholder="Describe your project and its requirements..."
                  className="w-full h-32 px-4 py-3 border border-slate-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                />
              </div>
              
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
                <button
                  onClick={() => setShowDescriptionDialog(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitDescription}
                  disabled={!projectDescription.trim()}
                  className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg hover:from-amber-600 hover:to-orange-600 flex items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  Analyze
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
