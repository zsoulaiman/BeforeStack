"use client";

import { useCallback, useEffect, useState } from "react";
import { 
  Package, 
  Search, 
  Cloud, 
  RefreshCw, 
  DollarSign,
  Globe,
  Loader2,
  ChevronDown,
  Info,
  Calendar,
  Clock
} from "lucide-react";

type CloudProvider = 'gcp' | 'aws' | 'azure' | 'databricks';

interface GCPService {
  id: string;
  name: string;
  fullName: string;
}

interface SKUItem {
  id: string;
  name: string;
  service: string;
  serviceId?: string;
  category: string;
  resourceGroup?: string;
  usageType?: string;
  regions?: string[];
  effectiveDate?: string | null;
  pricingSummary?: string | null;
  pricing?: {
    unit: string;
    unitDescription?: string;
    displayQuantity?: number;
    rates: { startAmount: number; price: number; currency: string }[];
  } | null;
}

const cloudProviders: { id: CloudProvider; name: string; icon: string; color: string; bgColor: string }[] = [
  { id: 'gcp', name: 'Google Cloud', icon: '☁️', color: 'text-blue-600', bgColor: 'bg-blue-50' },
  { id: 'aws', name: 'AWS', icon: '🔶', color: 'text-orange-600', bgColor: 'bg-orange-50' },
  { id: 'azure', name: 'Azure', icon: '🔷', color: 'text-sky-600', bgColor: 'bg-sky-50' },
  { id: 'databricks', name: 'Databricks', icon: '🧱', color: 'text-red-600', bgColor: 'bg-red-50' },
];

const GCP_CATEGORIES = ['All', 'Compute', 'Storage', 'Database', 'Analytics', 'Network', 'Serverless'];

// Cap rendered cards for performance; a service can return thousands of SKUs.
// All SKUs are still fetched and searchable/filterable across the full set.
const MAX_RENDERED_SKUS = 300;

export default function SkusPage() {
  const [activeCloud, setActiveCloud] = useState<CloudProvider>('gcp');
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  
  // GCP specific state
  const [gcpServices, setGcpServices] = useState<GCPService[]>([]);
  const [selectedService, setSelectedService] = useState<string>("");
  const [gcpSkus, setGcpSkus] = useState<SKUItem[]>([]);
  const [isLoadingServices, setIsLoadingServices] = useState(false);
  const [isLoadingSkus, setIsLoadingSkus] = useState(false);
  const [dataSource, setDataSource] = useState<'live' | 'mock'>('mock');
  
  // Fetch GCP services on mount
  useEffect(() => {
    if (activeCloud === 'gcp') {
      fetchGCPServices();
    }
  }, [activeCloud]);

  const fetchGCPServices = async () => {
    setIsLoadingServices(true);
    try {
      const res = await fetch('/api/skus/gcp');
      if (res.ok) {
        const data = await res.json();
        setGcpServices(data.services || []);
        setDataSource(data.source || 'mock');
        if (data.services?.length > 0 && !selectedService) {
          setSelectedService(data.services[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch GCP services:', err);
    } finally {
      setIsLoadingServices(false);
    }
  };

  const fetchGCPSKUs = useCallback(async () => {
    if (!selectedService) return;
    setIsLoadingSkus(true);
    try {
      const params = new URLSearchParams({
        service_id: selectedService,
        query: query,
        category: category !== 'All' ? category : '',
      });
      const res = await fetch(`/api/skus/gcp?${params}`);
      if (res.ok) {
        const data = await res.json();
        setGcpSkus(data.skus || []);
        setDataSource(data.source || 'mock');
      }
    } catch (err) {
      console.error('Failed to fetch GCP SKUs:', err);
    } finally {
      setIsLoadingSkus(false);
    }
  }, [selectedService, query, category]);

  useEffect(() => {
    if (activeCloud === 'gcp' && selectedService) {
      const timer = setTimeout(fetchGCPSKUs, 300);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeCloud, selectedService, fetchGCPSKUs]);

  const formatPrice = (pricing: SKUItem['pricing']) => {
    if (!pricing || !pricing.rates || pricing.rates.length === 0) return 'N/A';
    const rate = pricing.rates[0];
    if (!rate) return 'N/A';
    const unit = pricing.unitDescription || pricing.unit || 'unit';
    if (rate.price === 0) return 'Free';
    if (rate.price < 0.000001) return `$${rate.price.toExponential(2)} / ${unit}`;
    return `$${rate.price.toFixed(6)} / ${unit}`;
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return null;
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return null;
    }
  };

  // Render GCP Tab
  const renderGCPContent = () => (
    <div className="space-y-6">
      {/* Service Selector */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {/* Service Dropdown */}
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Service</label>
            <div className="relative">
              <select
                value={selectedService}
                onChange={(e) => setSelectedService(e.target.value)}
                disabled={isLoadingServices}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {gcpServices.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Search */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Search SKUs</label>
            <div className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by SKU ID, name, description..."
                className="w-full outline-none text-sm text-slate-800"
              />
            </div>
          </div>

          {/* Category Filter */}
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Category</label>
            <div className="relative">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {GCP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Data source indicator */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-200">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="w-3 h-3" />
            {dataSource === 'live' ? (
              <span className="text-green-600">Live data from Google Cloud Billing API</span>
            ) : (
              <span>Using sample data. Configure GCP_BILLING_API_KEY for live data.</span>
            )}
          </div>
          <button
            onClick={fetchGCPSKUs}
            disabled={isLoadingSkus}
            className="flex items-center gap-1 px-3 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${isLoadingSkus ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* SKU Results */}
      {isLoadingSkus ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      ) : gcpSkus.length > 0 ? (
        <>
        <div className="flex items-center justify-between text-sm text-slate-500 mb-1">
          <span>
            Showing <span className="font-semibold text-slate-700">{Math.min(gcpSkus.length, MAX_RENDERED_SKUS)}</span> of{' '}
            <span className="font-semibold text-slate-700">{gcpSkus.length}</span> SKUs
          </span>
          {gcpSkus.length > MAX_RENDERED_SKUS && (
            <span className="text-xs text-amber-600">Refine your search or category to narrow results.</span>
          )}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {gcpSkus.slice(0, MAX_RENDERED_SKUS).map((sku) => (
            <div key={sku.id} className="bg-white border border-slate-200 rounded-2xl p-5 hover:border-blue-200 hover:shadow-md transition-all">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Cloud className="w-3 h-3" />
                    {sku.service}
                  </div>
                  <div className="text-lg font-semibold text-slate-900 mt-1">{sku.name}</div>
                  
                  <div className="flex flex-wrap gap-2 mt-3">
                    {sku.category && (
                      <span className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-1 rounded-full">
                        {sku.category}
                      </span>
                    )}
                    {sku.resourceGroup && (
                      <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded-full">
                        {sku.resourceGroup}
                      </span>
                    )}
                    {sku.usageType && (
                      <span className="text-xs bg-green-50 text-green-700 px-2 py-1 rounded-full">
                        {sku.usageType}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-1 rounded-lg">
                  {sku.id}
                </div>
              </div>

              {/* Pricing & Details */}
              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-green-600" />
                    <span className="text-sm font-semibold text-slate-900">{formatPrice(sku.pricing)}</span>
                  </div>
                  {sku.effectiveDate && (
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="w-3 h-3" />
                      {formatDate(sku.effectiveDate)}
                    </div>
                  )}
                </div>
                {sku.pricingSummary && (
                  <p className="text-xs text-slate-500 line-clamp-2">{sku.pricingSummary}</p>
                )}
                {sku.regions && sku.regions.length > 0 && (
                  <div className="flex items-center gap-1 text-xs text-slate-500">
                    <Globe className="w-3 h-3" />
                    <span>{sku.regions.slice(0, 3).join(', ')}{sku.regions.length > 3 ? ` +${sku.regions.length - 3} more` : ''}</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        </>
      ) : (
        <div className="text-center text-slate-500 py-16">
          <Package className="w-12 h-12 mx-auto mb-4 text-slate-300" />
          <p>No SKUs found. Try adjusting your filters.</p>
        </div>
      )}
    </div>
  );

  // Render AWS Tab (Placeholder)
  const renderAWSContent = () => (
    <div className="bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 rounded-2xl p-8 text-center">
      <div className="w-16 h-16 bg-orange-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <span className="text-3xl">🔶</span>
      </div>
      <h3 className="text-xl font-bold text-slate-900 mb-2">AWS SKUs Coming Soon</h3>
      <p className="text-slate-600 mb-4 max-w-md mx-auto">
        AWS pricing data integration is being configured. Once ready, you'll be able to browse EC2, S3, RDS, Lambda, and more.
      </p>
      <div className="flex items-center justify-center gap-2 text-sm text-orange-600">
        <Calendar className="w-4 h-4" />
        <span>API integration pending</span>
      </div>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto">
        {['EC2', 'S3', 'RDS', 'Lambda', 'ECS', 'DynamoDB', 'CloudFront', 'SageMaker'].map((svc) => (
          <div key={svc} className="bg-white/80 border border-orange-100 rounded-xl px-3 py-2 text-sm text-slate-600">
            {svc}
          </div>
        ))}
      </div>
    </div>
  );

  // Render Azure Tab (Placeholder)
  const renderAzureContent = () => (
    <div className="bg-gradient-to-br from-sky-50 to-blue-50 border border-sky-200 rounded-2xl p-8 text-center">
      <div className="w-16 h-16 bg-sky-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <span className="text-3xl">🔷</span>
      </div>
      <h3 className="text-xl font-bold text-slate-900 mb-2">Azure SKUs Coming Soon</h3>
      <p className="text-slate-600 mb-4 max-w-md mx-auto">
        Azure pricing data integration is being configured. Once ready, you'll be able to browse VMs, Storage, SQL Database, and more.
      </p>
      <div className="flex items-center justify-center gap-2 text-sm text-sky-600">
        <Calendar className="w-4 h-4" />
        <span>API integration pending</span>
      </div>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto">
        {['Virtual Machines', 'Blob Storage', 'SQL Database', 'Functions', 'AKS', 'Cosmos DB', 'CDN', 'Synapse'].map((svc) => (
          <div key={svc} className="bg-white/80 border border-sky-100 rounded-xl px-3 py-2 text-sm text-slate-600">
            {svc}
          </div>
        ))}
      </div>
    </div>
  );

  // Render Databricks Tab (Placeholder)
  const renderDatabricksContent = () => (
    <div className="bg-gradient-to-br from-red-50 to-orange-50 border border-red-200 rounded-2xl p-8 text-center">
      <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
        <span className="text-3xl">🧱</span>
      </div>
      <h3 className="text-xl font-bold text-slate-900 mb-2">Databricks SKUs Coming Soon</h3>
      <p className="text-slate-600 mb-4 max-w-md mx-auto">
        Databricks pricing data integration is being configured. Once ready, you'll be able to browse DBUs, clusters, and workspace tiers.
      </p>
      <div className="flex items-center justify-center gap-2 text-sm text-red-600">
        <Calendar className="w-4 h-4" />
        <span>API integration pending</span>
      </div>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto">
        {['Jobs Compute', 'All Purpose', 'SQL Compute', 'Serverless', 'Delta Live', 'ML Runtime', 'Photon', 'Unity Catalog'].map((svc) => (
          <div key={svc} className="bg-white/80 border border-red-100 rounded-xl px-3 py-2 text-sm text-slate-600">
            {svc}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="-m-6">
      <div className="bg-white min-h-screen p-6">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center">
                  <Package className="w-5 h-5 text-amber-700" />
                </div>
                <h1 className="text-2xl font-bold text-slate-900">Cloud SKUs</h1>
              </div>
              <p className="text-slate-600 mt-2">
                Browse cloud provider SKUs and pricing for GCP, AWS, Azure, and Databricks.
              </p>
            </div>
          </div>

          {/* Cloud Provider Tabs */}
          <div className="flex gap-2 mb-6 bg-slate-100 p-1.5 rounded-xl w-fit">
            {cloudProviders.map((provider) => (
              <button
                key={provider.id}
                onClick={() => setActiveCloud(provider.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeCloud === provider.id
                    ? `bg-white shadow-sm ${provider.color}`
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{provider.icon}</span>
                {provider.name}
              </button>
            ))}
          </div>

          {/* Content based on active cloud */}
          {activeCloud === 'gcp' && renderGCPContent()}
          {activeCloud === 'aws' && renderAWSContent()}
          {activeCloud === 'azure' && renderAzureContent()}
          {activeCloud === 'databricks' && renderDatabricksContent()}
        </div>
      </div>
    </div>
  );
}
