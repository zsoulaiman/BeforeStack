"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Cloud,
  Server,
  Database,
  Globe,
  Shield,
  HardDrive,
  Network,
  RefreshCw,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Clock,
  Cpu,
  MemoryStick,
  ArrowLeft,
  GitCompare,
  Plus,
  Eye,
  Calendar,
  Settings,
  Upload,
  FileKey
} from "lucide-react";
import Link from "next/link";

const API_BASE_URL = '';

type CloudProvider = 'gcp' | 'aws' | 'azure';

interface CloudService {
  id: string;
  name: string;
  type: string;
  region: string;
  status: string;
  monthlyCost: number;
  resources?: { cpu?: string; memory?: string; storage?: string; machineType?: string; storageClass?: string; tier?: string; databaseVersion?: string; nodeCount?: string; kubernetesVersion?: string; runtime?: string; type?: string; cpus?: number; ramGb?: number; diskGb?: number; labels?: Record<string, string>; };
  lastUpdated?: string;
  serviceType?: string;
}

interface InfrastructureSection {
  services: CloudService[];
  totalMonthlyCost: number;
  lastSynced: string | null;
}

interface ProjectData {
  id: number;
  name: string;
  client_name: string;
  provider: CloudProvider;
  service_account_loaded: boolean;
  purpose?: string;
}


const SERVICE_ICONS: Record<string, React.ReactNode> = {
  'compute': <Server className="w-4 h-4" />,
  'database': <Database className="w-4 h-4" />,
  'storage': <HardDrive className="w-4 h-4" />,
  'network': <Network className="w-4 h-4" />,
  'cdn': <Globe className="w-4 h-4" />,
  'security': <Shield className="w-4 h-4" />,
  'container': <Cloud className="w-4 h-4" />,
};

const getProviderInfo = (provider: CloudProvider) => {
  switch (provider) {
    case 'gcp': return { name: 'Google Cloud', icon: '🔴', color: 'bg-red-100 text-red-700' };
    case 'aws': return { name: 'AWS', icon: '🟠', color: 'bg-orange-100 text-orange-700' };
    case 'azure': return { name: 'Azure', icon: '🔵', color: 'bg-blue-100 text-blue-700' };
  }
};

export default function ProjectMappingPage() {
  const router = useRouter();
  const { user, subscription } = useAuth();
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

  const [project, setProject] = useState<ProjectData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<'current' | 'proposed' | 'changes'>('current');
  const [expandedServices, setExpandedServices] = useState<Set<string>>(new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [nextSyncDate, setNextSyncDate] = useState<Date | null>(null);
  const [uploadingSA, setUploadingSA] = useState(false);
  
  const [currentInfra, setCurrentInfra] = useState<InfrastructureSection>({
    services: [], totalMonthlyCost: 0, lastSynced: null
  });
  
  const [proposedInfra, setProposedInfra] = useState<InfrastructureSection>({
    services: [], totalMonthlyCost: 0, lastSynced: null
  });

  const [changes, setChanges] = useState<{
    added: CloudService[]; removed: CloudService[]; modified: { before: CloudService; after: CloudService }[];
  }>({ added: [], removed: [], modified: [] });


  useEffect(() => {
    const fetchProject = async () => {
      const projectId = localStorage.getItem('selectedProjectId');
      
      if (!projectId) {
        console.log('No project ID found');
        setIsLoading(false);
        return;
      }
      
      if (!user?.email) {
        console.log('Waiting for user...');
        return;
      }
      
      try {
        const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
        if (res.ok) {
          const data = await res.json();
          console.log('Project data:', data);
          
          if (!data.service_account_loaded) {
            console.log('Service account not loaded');
            // Still allow access, just won't have cloud data
          }
          
          setProject(data);
          
          const now = new Date();
          const nextSunday = new Date(now);
          nextSunday.setDate(now.getDate() + (7 - now.getDay()));
          nextSunday.setHours(2, 0, 0, 0);
          setNextSyncDate(nextSunday);

          // Load cached cloud services (without forcing sync)
          try {
            const cloudRes = await fetch(`${API_BASE_URL}/api/projects/${projectId}/cloud-services`);
            if (cloudRes.ok) {
              const cloudData = await cloudRes.json();
              setCurrentInfra({
                services: cloudData.services || [],
                totalMonthlyCost: cloudData.totalMonthlyCost || 0,
                lastSynced: cloudData.lastSynced || null
              });
              console.log('Loaded cached cloud services:', cloudData.cached ? 'from cache' : 'fresh');
            }
          } catch (cloudErr) {
            console.log('Could not load cloud services:', cloudErr);
          }
        } else {
          console.log('Failed to fetch project');
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Failed to fetch project:', err);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchProject();
  }, [router, user?.email]);

  const handleSync = async () => {
    if (!project) return;
    setSyncing(true);
    try {
      // Force sync with ?sync=true to get fresh data from GCP
      const res = await fetch(`${API_BASE_URL}/api/projects/${project.id}/cloud-services?sync=true`);
      if (res.ok) {
        const data = await res.json();
        console.log('Cloud services data:', data);
        setCurrentInfra({
          services: data.services || [],
          totalMonthlyCost: data.totalMonthlyCost || 0,
          lastSynced: data.lastSynced || new Date().toISOString()
        });
      } else {
        const error = await res.json();
        console.error('Sync failed:', error);
        alert(`Failed to sync: ${error.detail || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Sync failed:', err);
      alert('Failed to sync with cloud provider. Check console for details.');
    } finally {
      setSyncing(false);
    }
  };

  const toggleService = (serviceId: string) => {
    const newExpanded = new Set(expandedServices);
    if (newExpanded.has(serviceId)) newExpanded.delete(serviceId);
    else newExpanded.add(serviceId);
    setExpandedServices(newExpanded);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(value);
  };

  const handleServiceAccountUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !project) return;
    
    setUploadingSA(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await fetch(`${API_BASE_URL}/api/upload/service-account?project_id=${project.id}`, {
        method: 'POST',
        body: formData,
      });
      
      if (res.ok) {
        alert('Service account uploaded successfully! Click Sync Now to fetch services.');
      } else {
        const error = await res.json();
        alert(`Failed to upload: ${error.detail || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Failed to upload service account:', err);
      alert('Failed to upload service account');
    } finally {
      setUploadingSA(false);
      // Reset the input
      e.target.value = '';
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 text-slate-600 animate-spin" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-slate-500">Loading project...</p>
      </div>
    );
  }

  const providerInfo = getProviderInfo(project.provider);

  const toggleGroup = (groupName: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupName)) {
      newExpanded.delete(groupName);
    } else {
      newExpanded.add(groupName);
    }
    setExpandedGroups(newExpanded);
  };

  const renderServiceList = (services: CloudService[], emptyMessage: string, isProposed = false) => {
    if (services.length === 0) {
      return (
        <div className="p-12 text-center">
          <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-4">
            {isProposed ? <Plus className="w-8 h-8 text-slate-400" /> : <Server className="w-8 h-8 text-slate-400" />}
          </div>
          <h3 className="text-lg font-medium text-slate-700 mb-2">{emptyMessage}</h3>
          <p className="text-slate-500 text-sm max-w-md mx-auto">
            {isProposed 
              ? "Add proposed infrastructure changes to track what you've recommended to the client."
              : "Sync with your cloud provider to see the current infrastructure."}
          </p>
          {isProposed && (
            <button className="mt-4 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors inline-flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Add Proposed Service
            </button>
          )}
        </div>
      );
    }

    // Group services by serviceType
    const groupedServices: Record<string, CloudService[]> = {};
    services.forEach(service => {
      const groupKey = service.serviceType || service.type || 'Other';
      if (!groupedServices[groupKey]) {
        groupedServices[groupKey] = [];
      }
      groupedServices[groupKey].push(service);
    });

    // Calculate totals per group
    const groupTotals: Record<string, { count: number; cost: number }> = {};
    Object.entries(groupedServices).forEach(([key, items]) => {
      groupTotals[key] = {
        count: items.length,
        cost: items.reduce((sum, s) => sum + (s.monthlyCost || 0), 0)
      };
    });

    return (
      <div className="divide-y divide-slate-100">
        {Object.entries(groupedServices).map(([groupName, groupServices]) => (
          <div key={groupName}>
            {/* Group Header */}
            <div 
              className="p-4 hover:bg-slate-50 transition-colors cursor-pointer bg-slate-50/50"
              role="button"
              tabIndex={0}
              onClick={() => toggleGroup(groupName)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleGroup(groupName); } }}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-100">
                    {(groupServices[0]?.type && SERVICE_ICONS[groupServices[0].type]) || <Cloud className="w-5 h-5 text-blue-600" />}
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900">{groupName}</h4>
                    <p className="text-sm text-slate-500">{groupTotals[groupName]?.count || 0} resource{(groupTotals[groupName]?.count || 0) !== 1 ? 's' : ''}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  {expandedGroups.has(groupName) ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
                </div>
              </div>
            </div>

            {/* Group Items */}
            <AnimatePresence>
              {expandedGroups.has(groupName) && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }} 
                  animate={{ height: 'auto', opacity: 1 }} 
                  exit={{ height: 0, opacity: 0 }}
                  className="bg-white"
                >
                  {groupServices.map((service) => (
                    <div key={service.id} className="border-t border-slate-100">
                      <div className="p-4 pl-8 hover:bg-slate-50 transition-colors cursor-pointer" role="button" tabIndex={0} onClick={() => toggleService(service.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleService(service.id); } }}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${service.status === 'proposed' ? 'bg-amber-100' : 'bg-slate-100'}`}>
                              {SERVICE_ICONS[service.type] || <Cloud className="w-4 h-4 text-slate-600" />}
                            </div>
                            <div>
                              <h4 className="font-medium text-slate-900">{service.name}</h4>
                              <p className="text-sm text-slate-500">{service.region}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              service.status === 'running' ? 'bg-green-100 text-green-700' :
                              service.status === 'stopped' || service.status === 'terminated' ? 'bg-slate-200 text-slate-600' :
                              service.status === 'active' ? 'bg-green-100 text-green-700' :
                              service.status === 'proposed' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                            }`}>{service.status}</span>
                            {expandedServices.has(service.id) ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                          </div>
                        </div>
                      </div>
                      <AnimatePresence>
                        {expandedServices.has(service.id) && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="bg-slate-50 border-t border-slate-100">
                            <div className="p-4 pl-16">
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {service.resources?.machineType && <div className="flex items-center gap-2"><Cpu className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.machineType}</span></div>}
                                {service.resources?.cpus !== undefined && <div className="flex items-center gap-2"><Cpu className="w-4 h-4 text-blue-500" /><span className="text-sm text-slate-600">{service.resources.cpus} vCPUs</span></div>}
                                {service.resources?.ramGb !== undefined && <div className="flex items-center gap-2"><MemoryStick className="w-4 h-4 text-green-500" /><span className="text-sm text-slate-600">{service.resources.ramGb} GB RAM</span></div>}
                                {service.resources?.diskGb !== undefined && <div className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-amber-500" /><span className="text-sm text-slate-600">{service.resources.diskGb} GB Disk</span></div>}
                                {service.resources?.storageClass && <div className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.storageClass}</span></div>}
                                {service.resources?.databaseVersion && <div className="flex items-center gap-2"><Database className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.databaseVersion}</span></div>}
                                {service.resources?.tier && <div className="flex items-center gap-2"><Server className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.tier}</span></div>}
                                {service.resources?.cpu && <div className="flex items-center gap-2"><Cpu className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.cpu}</span></div>}
                                {service.resources?.memory && <div className="flex items-center gap-2"><MemoryStick className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.memory}</span></div>}
                                {service.resources?.storage && <div className="flex items-center gap-2"><HardDrive className="w-4 h-4 text-slate-400" /><span className="text-sm text-slate-600">{service.resources.storage}</span></div>}
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/platform/dashboard">
            <button className="p-2 hover:bg-slate-100 rounded-lg transition-colors"><ArrowLeft className="w-5 h-5 text-slate-600" /></button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-2xl">{providerInfo.icon}</div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Project Mapping</h1>
              <p className="text-sm text-slate-500">{project.name} • {providerInfo.name}</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-lg">
            <div className={`w-2 h-2 rounded-full ${autoSyncEnabled ? 'bg-green-500' : 'bg-slate-400'}`} />
            <span className="text-sm text-slate-600">{autoSyncEnabled ? 'Auto-sync weekly' : 'Auto-sync off'}</span>
            {nextSyncDate && autoSyncEnabled && <span className="text-xs text-slate-400">Next: {nextSyncDate.toLocaleDateString()}</span>}
          </div>
          <label className="flex items-center gap-2 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer">
            <FileKey className="w-4 h-4" />
            {uploadingSA ? 'Uploading...' : 'Update Service Account'}
            <input type="file" accept=".json" onChange={handleServiceAccountUpload} className="hidden" disabled={uploadingSA} />
          </label>
          <button onClick={handleSync} disabled={syncing} className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center"><Server className="w-5 h-5 text-blue-700" /></div>
            <div><p className="text-sm text-slate-500">Current Services</p><p className="text-xl font-bold text-slate-900">{currentInfra.services.length}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center"><Plus className="w-5 h-5 text-amber-700" /></div>
            <div><p className="text-sm text-slate-500">Proposed Services</p><p className="text-xl font-bold text-slate-900">{proposedInfra.services.length}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center"><DollarSign className="w-5 h-5 text-green-700" /></div>
            <div><p className="text-sm text-slate-500">Current Cost</p><p className="text-xl font-bold text-slate-900">{formatCurrency(currentInfra.totalMonthlyCost)}/mo</p></div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center"><GitCompare className="w-5 h-5 text-purple-700" /></div>
            <div><p className="text-sm text-slate-500">Changes Detected</p><p className="text-xl font-bold text-slate-900">{changes.added.length + changes.removed.length + changes.modified.length}</p></div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="border-b border-slate-200">
          <div className="flex">
            <button onClick={() => setActiveTab('current')} className={`flex-1 px-6 py-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${activeTab === 'current' ? 'text-amber-700 border-b-2 border-amber-600 bg-amber-50' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
              <Eye className="w-4 h-4" />Current Infrastructure
            </button>
            <button onClick={() => setActiveTab('proposed')} className={`flex-1 px-6 py-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${activeTab === 'proposed' ? 'text-amber-700 border-b-2 border-amber-600 bg-amber-50' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
              <Plus className="w-4 h-4" />Proposed Infrastructure
            </button>
            <button onClick={() => setActiveTab('changes')} className={`flex-1 px-6 py-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${activeTab === 'changes' ? 'text-amber-700 border-b-2 border-amber-600 bg-amber-50' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
              <GitCompare className="w-4 h-4" />Change History
            </button>
          </div>
        </div>

        <div>
          {activeTab === 'current' && (
            <div>
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Clock className="w-4 h-4" />Last synced: {currentInfra.lastSynced ? new Date(currentInfra.lastSynced).toLocaleString() : 'Never'}
                </div>
              </div>
              {renderServiceList(currentInfra.services, "No infrastructure data yet")}
            </div>
          )}

          {activeTab === 'proposed' && (
            <div>
              <div className="px-5 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-amber-700">Track what you've proposed to the client</div>
                <button className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-sm hover:bg-amber-700 transition-colors flex items-center gap-1">
                  <Plus className="w-4 h-4" />Add Service
                </button>
              </div>
              {renderServiceList(proposedInfra.services, "No proposed changes yet", true)}
            </div>
          )}

          {activeTab === 'changes' && (
            <div>
              <div className="px-5 py-3 bg-purple-50 border-b border-purple-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-purple-700"><Calendar className="w-4 h-4" />Changes detected since last sync</div>
                <button onClick={() => setAutoSyncEnabled(!autoSyncEnabled)} className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1 ${autoSyncEnabled ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                  <Settings className="w-4 h-4" />{autoSyncEnabled ? 'Auto-sync ON' : 'Auto-sync OFF'}
                </button>
              </div>
              {(changes.added.length + changes.removed.length + changes.modified.length) === 0 ? (
                <div className="p-12 text-center">
                  <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-4"><CheckCircle className="w-8 h-8 text-green-500" /></div>
                  <h3 className="text-lg font-medium text-slate-700 mb-2">No changes detected</h3>
                  <p className="text-slate-500 text-sm max-w-md mx-auto">The client's infrastructure matches your last sync.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {changes.added.map(service => (<div key={service.id} className="p-4 bg-green-50"><span className="px-2 py-1 bg-green-200 text-green-700 rounded text-xs font-medium">ADDED</span> <span className="font-medium text-slate-900">{service.name}</span></div>))}
                  {changes.removed.map(service => (<div key={service.id} className="p-4 bg-red-50"><span className="px-2 py-1 bg-red-200 text-red-700 rounded text-xs font-medium">REMOVED</span> <span className="font-medium text-slate-900">{service.name}</span></div>))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
