"use client";

import { useState, useEffect } from 'react';
import { X, Sparkles, Save, Loader2, DollarSign, MessageSquare, ChevronDown, ChevronUp, Link2 } from 'lucide-react';
import Image from 'next/image';

interface CostResult {
  totalCost: string;
  shareableLink: string;
}

interface DianaRecommendation {
  id: string;
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  type: 'cost' | 'performance' | 'security' | 'reliability';
}

interface ServiceConfigPanelProps {
  isOpen: boolean;
  serviceId: string;
  serviceKey: string;
  serviceName: string;
  provider?: string;
  iconPath?: string;
  initialConfig?: Record<string, any>;
  onClose: () => void;
  onSave: (serviceId: string, config: Record<string, any>, cost?: CostResult) => void;
}

// Diana API base URL (same-origin in production; local backend in dev)
const DIANA_API_URL =
  typeof window !== 'undefined' && window.location.port === '3000'
    ? 'http://localhost:8000'
    : '';

export default function ServiceConfigPanel({
  isOpen,
  serviceId,
  serviceName,
  iconPath,
  initialConfig = {},
  onClose,
  onSave,
}: ServiceConfigPanelProps) {
  const [config, setConfig] = useState<Record<string, any>>(initialConfig);
  const [recommendations, setRecommendations] = useState<DianaRecommendation[]>([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [showDianaChat, setShowDianaChat] = useState(false);
  const [dianaInput, setDianaInput] = useState('');
  const [dianaMessages, setDianaMessages] = useState<{ role: 'user' | 'diana'; content: string }[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [savedCalculatorLink, setSavedCalculatorLink] = useState<string>(initialConfig?.calculatorLink || '');
  const [manualCost, setManualCost] = useState<string>(
    initialConfig?.cost !== undefined && initialConfig?.cost !== null ? String(initialConfig.cost) : ''
  );

  // Reset local state whenever the selected service changes
  useEffect(() => {
    setConfig(initialConfig);
    setRecommendations([]);
    setDianaMessages([]);
    setSavedCalculatorLink(initialConfig?.calculatorLink || '');
    setManualCost(
      initialConfig?.cost !== undefined && initialConfig?.cost !== null ? String(initialConfig.cost) : ''
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, isOpen]);

  // Load Diana recommendations when the panel opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const load = async () => {
      setIsLoadingRecommendations(true);
      const recs: DianaRecommendation[] = [
        {
          id: '1',
          title: 'Use Committed Use Discounts',
          description: `For ${serviceName}, 1-year or 3-year committed use discounts can save up to 57% on steady-state workloads.`,
          impact: 'high',
          type: 'cost',
        },
        {
          id: '2',
          title: 'Right-size Resources',
          description: 'Match capacity to observed usage to avoid over-provisioning and reduce monthly spend.',
          impact: 'medium',
          type: 'cost',
        },
        {
          id: '3',
          title: 'Enable Auto-scaling',
          description: 'Automatically adjust capacity with demand to balance performance and cost.',
          impact: 'medium',
          type: 'performance',
        },
      ];
      await new Promise((resolve) => setTimeout(resolve, 400));
      if (!cancelled) {
        setRecommendations(recs);
        setIsLoadingRecommendations(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, serviceName]);

  const handleSave = async () => {
    setIsSaving(true);
    const finalConfig: Record<string, any> = {
      ...config,
      calculatorLink: savedCalculatorLink,
      totalCost: manualCost ? `$${manualCost}` : undefined,
      cost: manualCost ? Number.parseFloat(manualCost) : undefined,
    };
    const cost: CostResult | undefined = manualCost
      ? { totalCost: `$${manualCost}`, shareableLink: savedCalculatorLink }
      : undefined;
    onSave(serviceId, finalConfig, cost);
    setIsSaving(false);
    onClose();
  };

  const askDiana = async () => {
    if (!dianaInput.trim()) return;
    const userMessage = dianaInput.trim();
    setDianaMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
    setDianaInput('');
    setIsLoadingRecommendations(true);
    try {
      const response = await fetch(`${DIANA_API_URL}/diana/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `I'm configuring ${serviceName} on Google Cloud. ${userMessage}`,
          conversation_id: `config-${serviceId}`,
        }),
      });
      let dianaResponse = '';
      if (response.ok && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value);
          for (const line of chunk.split('\n')) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                if (data.content) dianaResponse += data.content;
              } catch {
                /* ignore malformed SSE lines */
              }
            }
          }
        }
      }
      setDianaMessages((prev) => [
        ...prev,
        {
          role: 'diana',
          content:
            dianaResponse ||
            `For ${serviceName}, review the pricing tiers and pick a configuration that matches your expected usage. Consider committed use discounts for predictable workloads.`,
        },
      ]);
    } catch {
      setDianaMessages((prev) => [
        ...prev,
        {
          role: 'diana',
          content: `For ${serviceName}, consider your usage patterns and select appropriate sizing.`,
        },
      ]);
    }
    setIsLoadingRecommendations(false);
  };

  if (!isOpen) return null;

  return (
    <div className="h-full flex flex-col bg-white border-l border-gray-200 shadow-xl">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {iconPath && (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center shadow-sm">
                <Image
                  src={iconPath}
                  alt={serviceName}
                  width={24}
                  height={24}
                  className="object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/logo-cloud/gcp_svg/cloud_generic.svg';
                  }}
                />
              </div>
            )}
            <div>
              <h2 className="text-lg font-semibold text-gray-900">{serviceName}</h2>
              <p className="text-xs text-gray-500">Configure cost & recommendations</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Monthly Cost */}
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-4 border border-green-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">Monthly Cost</label>
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-green-600" />
            <input
              type="text"
              value={manualCost}
              onChange={(e) => setManualCost(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0.00"
              className="flex-1 px-4 py-3 bg-white border border-green-300 rounded-xl text-lg font-semibold text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-green-500"
            />
            <span className="text-sm text-gray-500 font-medium">/mo</span>
          </div>
        </div>

        {/* Reference Link */}
        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">Reference Link</label>
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <input
              type="text"
              value={savedCalculatorLink}
              onChange={(e) => setSavedCalculatorLink(e.target.value)}
              placeholder="Paste a reference link..."
              className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Diana Recommendations */}
        <div className="bg-amber-50 rounded-xl border border-amber-200">
          <button
            onClick={() => setShowDianaChat(!showDianaChat)}
            className="w-full flex items-center justify-between p-4"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span className="font-medium text-gray-900">Diana Recommendations</span>
            </div>
            {showDianaChat ? (
              <ChevronUp className="w-5 h-5 text-gray-400" />
            ) : (
              <ChevronDown className="w-5 h-5 text-gray-400" />
            )}
          </button>

          {showDianaChat && (
            <div className="px-4 pb-4 space-y-3">
              {isLoadingRecommendations ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 text-amber-500 animate-spin" />
                </div>
              ) : recommendations.length > 0 ? (
                <div className="space-y-2">
                  {recommendations.map((rec) => (
                    <div key={rec.id} className="p-3 bg-white rounded-lg border border-amber-100">
                      <div className="font-medium text-amber-700 text-sm">{rec.title}</div>
                      <p className="text-xs text-gray-600 mt-1">{rec.description}</p>
                    </div>
                  ))}
                </div>
              ) : null}

              {dianaMessages.length > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {dianaMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`text-sm p-3 rounded-lg ${
                        msg.role === 'user'
                          ? 'bg-blue-100 text-blue-800 ml-4'
                          : 'bg-white text-gray-700 border border-amber-200'
                      }`}
                    >
                      {msg.content}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={dianaInput}
                  onChange={(e) => setDianaInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && askDiana()}
                  placeholder="Ask Diana about sizing..."
                  className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
                <button
                  onClick={askDiana}
                  disabled={isLoadingRecommendations || !dianaInput.trim()}
                  className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex-shrink-0 border-t border-gray-200 px-4 py-4 bg-white">
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-3 px-4 border border-gray-300 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
          >
            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
}
