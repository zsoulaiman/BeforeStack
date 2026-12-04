"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import MeetingNotesLink from "@/components/Integrations/MeetingNotesLink";
import { 
  Plug, 
  Plus, 
  Check,
  Settings,
  Trash2,
  Bot,
  Cloud,
  Database,
  Code
} from "lucide-react";

interface AgentIntegration {
  id: number;
  provider: string;
  name: string;
  status: string;
  last_sync_at: string | null;
  config: Record<string, any>;
  created_at: string;
}

const availableAgentIntegrations = [
  {
    provider: "google_workspace",
    name: "Google Workspace",
    description: "Access Google Meet notes, Drive documents, Gmail, and Calendar",
    icon: Cloud,
    color: "bg-blue-50 border-blue-200",
    category: "Cloud Platform",
    features: ["Meet Notes", "Drive Docs", "Gmail", "Calendar"],
  },
  {
    provider: "microsoft_azure",
    name: "Microsoft Azure",
    description: "Connect to Azure Copilot, OneDrive, Teams, and Outlook",
    icon: Bot,
    color: "bg-sky-50 border-sky-200",
    category: "Cloud Platform",
    features: ["Azure Copilot", "OneDrive", "Teams", "Outlook"],
  },
  {
    provider: "salesforce",
    name: "Salesforce Einstein",
    description: "Integrate with Salesforce CRM and Einstein AI",
    icon: Database,
    color: "bg-indigo-50 border-indigo-200",
    category: "CRM Platform",
    features: ["Einstein AI", "CRM Data", "Sales Cloud", "Service Cloud"],
  },
  {
    provider: "custom_agent",
    name: "Custom Agent",
    description: "Connect your own proprietary AI agent or platform",
    icon: Code,
    color: "bg-slate-50 border-slate-200",
    category: "Custom",
    features: ["Custom API", "Webhook Support", "OAuth 2.0"],
  },
];

export default function EnterpriseIntegrationsPage() {
  const { user } = useAuth();
  const [connectedIntegrations, setConnectedIntegrations] = useState<AgentIntegration[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const getTenantId = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('currentTenantId') || 'default';
    }
    return 'default';
  };

  const fetchIntegrations = async () => {
    if (!user?.email) return;
    
    try {
      const response = await fetch(`/api/integrations?user_email=${encodeURIComponent(user.email)}&tenant_id=${getTenantId()}`);
      if (response.ok) {
        const data = await response.json();
        setConnectedIntegrations(data.integrations || []);
      }
    } catch (err) {
      console.error('Failed to fetch integrations:', err);
    }
  };

  useEffect(() => {
    fetchIntegrations();
  }, [user?.email]);

  const handleConnect = async (provider: string) => {
    if (!user?.email) return;
    
    try {
      // Call backend API to initiate OAuth flow
      const response = await fetch('/api/integrations/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          user_email: user.email,
          tenant_id: getTenantId(),
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.auth_url) {
          // Redirect to OAuth provider
          window.location.href = data.auth_url;
        }
      } else {
        alert('Failed to initiate connection. Please try again.');
      }
    } catch (err) {
      console.error('Connection error:', err);
      alert('Failed to connect. Please try again.');
    }
  };

  const handleDisconnect = async (integrationId: number) => {
    if (!confirm('Are you sure you want to disconnect this integration?')) return;
    
    try {
      const response = await fetch(`/api/integrations/${integrationId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_email: user?.email,
          tenant_id: getTenantId(),
        }),
      });
      
      if (response.ok) {
        setConnectedIntegrations(prev => prev.filter(i => i.id !== integrationId));
      } else {
        alert('Failed to disconnect. Please try again.');
      }
    } catch (err) {
      console.error('Disconnect error:', err);
      alert('Failed to disconnect. Please try again.');
    }
  };

  const isConnected = (provider: string) => {
    return connectedIntegrations.some(i => i.provider === provider && i.status === 'active');
  };

  const categories = ["All", ...Array.from(new Set(availableAgentIntegrations.map(i => i.category)))];

  const filteredIntegrations = selectedCategory === "All" 
    ? availableAgentIntegrations 
    : availableAgentIntegrations.filter(i => i.category === selectedCategory);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center">
            <Plug className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            Agent Integrations
          </h1>
        </div>
        <p className="text-slate-600 text-sm ml-13">
          Connect to cloud platforms to access meeting notes, documents, emails, and knowledge sources
        </p>
      </div>

      <MeetingNotesLink href="/enterprise-platform/integrations/meeting-notes" />

      {/* Connected Integrations */}
      {connectedIntegrations.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Active Integrations</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {connectedIntegrations.map((integration) => {
              const config = availableAgentIntegrations.find(i => i.provider === integration.provider);
              const Icon = config?.icon || Plug;
              
              return (
                <div
                  key={integration.id}
                  className="bg-white rounded-lg border border-slate-200 p-4 hover:border-orange-300 transition-colors"
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center">
                        <Icon className="w-5 h-5 text-slate-600" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900">{integration.name}</h3>
                        <p className="text-xs text-slate-500">
                          {integration.last_sync_at 
                            ? `Last used ${new Date(integration.last_sync_at).toLocaleDateString()}`
                            : 'Never used'}
                        </p>
                      </div>
                    </div>
                    <span className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs rounded border border-green-200">
                      <Check className="w-3 h-3" />
                      Active
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <button className="flex-1 flex items-center justify-center gap-2 px-3 py-2 text-sm text-slate-600 hover:text-orange-600 hover:bg-orange-50 rounded-lg border border-slate-200 transition-colors">
                      <Settings className="w-4 h-4" />
                      Configure
                    </button>
                    <button 
                      onClick={() => handleDisconnect(integration.id)}
                      className="px-3 py-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg border border-slate-200 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Category Filter */}
      <div className="mb-6">
        <div className="flex items-center gap-2 flex-wrap">
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                selectedCategory === category
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Available Integrations */}
      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Available Integrations</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredIntegrations.map((integration) => {
            const connected = isConnected(integration.provider);
            const Icon = integration.icon;
            
            return (
              <div
                key={integration.provider}
                className={`bg-white rounded-lg border p-5 transition-all hover:border-orange-300 ${
                  connected ? 'border-green-200 bg-green-50' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center shadow-sm border border-slate-200">
                    <Icon className="w-6 h-6 text-slate-700" />
                  </div>
                  {connected && (
                    <span className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs rounded border border-green-200">
                      <Check className="w-3 h-3" />
                      Connected
                    </span>
                  )}
                </div>
                
                <div className="mb-3">
                  <h3 className="font-semibold text-slate-900 mb-1">{integration.name}</h3>
                  <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded mb-2">
                    {integration.category}
                  </span>
                  <p className="text-sm text-slate-600 mb-2">{integration.description}</p>
                  {integration.features && (
                    <div className="flex flex-wrap gap-1">
                      {integration.features.map((feature) => (
                        <span key={feature} className="text-xs px-2 py-0.5 bg-orange-50 text-orange-700 rounded">
                          {feature}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                
                <button
                  onClick={() => handleConnect(integration.provider)}
                  disabled={connected}
                  className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                    connected
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-orange-500 text-white hover:bg-orange-600'
                  }`}
                >
                  {connected ? (
                    <>
                      <Check className="w-4 h-4" />
                      Connected
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Connect
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Integration Info */}
      <div className="mt-8 bg-gradient-to-r from-orange-50 to-amber-50 rounded-lg border border-orange-200 p-6">
        <h3 className="font-semibold text-orange-900 mb-2 flex items-center gap-2">
          <Code className="w-5 h-5" />
          Need a Custom Integration?
        </h3>
        <p className="text-orange-800 text-sm mb-4">
          Connect Casper to your proprietary platforms or custom APIs. Our flexible integration framework supports REST APIs, OAuth 2.0, and webhook connections.
        </p>
        <button 
          onClick={() => handleConnect('custom_agent')}
          className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm font-medium"
        >
          Setup Custom Integration
        </button>
      </div>

      {/* Documentation Link */}
      <div className="mt-6 bg-white rounded-lg border border-slate-200 p-6">
        <h3 className="font-semibold text-slate-900 mb-2">Integration Documentation</h3>
        <p className="text-slate-600 text-sm mb-4">
          Learn how to configure and optimize your AI agent integrations for maximum performance.
        </p>
        <a 
          href="#" 
          className="inline-flex items-center gap-2 text-orange-600 hover:text-orange-700 font-medium text-sm"
        >
          View Documentation →
        </a>
      </div>
    </div>
  );
}
