"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useRouter } from "next/navigation";
import MeetingNotesLink from "@/components/Integrations/MeetingNotesLink";
import { 
  Link2, 
  Plus, 
  Check,
  ExternalLink,
  RefreshCw,
  Settings,
  Trash2
} from "lucide-react";

interface Integration {
  id: number;
  provider: string;
  name: string;
  status: string;
  last_sync_at: string | null;
  created_at: string;
}

const availableIntegrations = [
  {
    provider: "google_drive",
    name: "Google Drive",
    description: "Sync documents from Google Drive",
    icon: "/icons/google-drive.svg",
    color: "bg-blue-50 border-blue-200",
  },
  {
    provider: "onedrive",
    name: "OneDrive",
    description: "Sync documents from Microsoft OneDrive",
    icon: "/icons/onedrive.svg",
    color: "bg-sky-50 border-sky-200",
  },
  {
    provider: "sharepoint",
    name: "SharePoint",
    description: "Connect to SharePoint document libraries",
    icon: "/icons/sharepoint.svg",
    color: "bg-teal-50 border-teal-200",
  },
  {
    provider: "dropbox",
    name: "Dropbox",
    description: "Sync files from Dropbox",
    icon: "/icons/dropbox.svg",
    color: "bg-blue-50 border-blue-200",
  },
  {
    provider: "confluence",
    name: "Confluence",
    description: "Import content from Confluence",
    icon: "/icons/confluence.svg",
    color: "bg-blue-50 border-blue-200",
  },
  {
    provider: "notion",
    name: "Notion",
    description: "Sync pages from Notion",
    icon: "/icons/notion.svg",
    color: "bg-slate-50 border-slate-200",
  },
];

export default function IntegrationsPage() {
  const { user, subscription } = useAuth();
  const router = useRouter();
  const [connectedIntegrations, setConnectedIntegrations] = useState<Integration[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);

  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) {
        setTenantSubscriptionTier(null);
        return;
      }
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');

  // No subscription redirect — all features accessible for all users

  const getTenantId = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('currentTenantId') || 'default';
    }
    return 'default';
  };

  const fetchIntegrations = async () => {
    if (!user?.email) return;
    setIsLoading(true);
    
    try {
      const tenantId = getTenantId();
      const res = await fetch(`/api/integrations?user_email=${encodeURIComponent(user.email)}&tenant_id=${encodeURIComponent(tenantId)}`);
      if (res.ok) {
        const data = await res.json();
        setConnectedIntegrations(data.integrations || []);
      }
    } catch (err) {
      console.error('Failed to fetch integrations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchIntegrations();
  }, [user?.email]);

  const handleConnect = async (provider: string) => {
    if (!user?.email) return;
    const tenantId = getTenantId();
    const integration = availableIntegrations.find(i => i.provider === provider);
    
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          provider,
          name: integration?.name || provider,
          user_email: user.email,
          config: {},
        }),
      });
      if (res.ok) {
        await fetchIntegrations();
      }
    } catch (err) {
      console.error('Failed to connect integration:', err);
    }
  };

  const handleDisconnect = async (integrationId: number) => {
    try {
      const tenantId = getTenantId();
      await fetch(`/api/integrations/${integrationId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId, user_email: user?.email }),
      });
      await fetchIntegrations();
    } catch (err) {
      console.error('Failed to disconnect integration:', err);
    }
  };

  const isConnected = (provider: string) => {
    return connectedIntegrations.some(i => i.provider === provider && i.status === 'active');
  };

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Link2 className="w-7 h-7 text-amber-600" />
          Integrations
        </h1>
        <p className="text-slate-500 mt-1">
          Connect external services to sync documents and data
        </p>
      </div>

      <MeetingNotesLink href="/platform/integrations/meeting-notes" />

      {/* Connected Integrations */}
      {connectedIntegrations.length > 0 && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">Connected</h2>
          <div className="space-y-3">
            {connectedIntegrations.map((integration) => (
              <div
                key={integration.id}
                className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
                    <Link2 className="w-6 h-6 text-slate-600" />
                  </div>
                  <div>
                    <h3 className="font-medium text-slate-900">{integration.name}</h3>
                    <p className="text-sm text-slate-500">
                      {integration.last_sync_at 
                        ? `Last synced ${new Date(integration.last_sync_at).toLocaleDateString()}`
                        : 'Never synced'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="Sync">
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg" title="Settings">
                    <Settings className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDisconnect(integration.id)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                    title="Disconnect"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available Integrations */}
      <div>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Available Integrations</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {availableIntegrations.map((integration) => {
            const connected = isConnected(integration.provider);
            
            return (
              <div
                key={integration.provider}
                className={`bg-white rounded-xl border p-5 ${integration.color} transition-all hover:shadow-md`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                    <Link2 className="w-6 h-6 text-slate-600" />
                  </div>
                  {connected && (
                    <span className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full">
                      <Check className="w-3 h-3" />
                      Connected
                    </span>
                  )}
                </div>
                
                <h3 className="font-semibold text-slate-900 mb-1">{integration.name}</h3>
                <p className="text-sm text-slate-500 mb-4">{integration.description}</p>
                
                <button
                  onClick={() => handleConnect(integration.provider)}
                  disabled={connected}
                  className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                    connected
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-amber-600 text-white hover:bg-amber-700'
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

      {/* Coming Soon */}
      <div className="mt-8 bg-gradient-to-r from-amber-50 to-orange-50 rounded-xl border border-amber-200 p-6">
        <h3 className="font-semibold text-amber-900 mb-2">More Integrations Coming Soon</h3>
        <p className="text-amber-700 text-sm">
          We're working on integrations with Salesforce, HubSpot, Jira, and more. 
          <a href="#" className="underline ml-1">Request an integration</a>
        </p>
      </div>
    </div>
  );
}
