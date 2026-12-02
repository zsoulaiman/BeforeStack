"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import SolutionScenarios from "./SolutionScenarios";
import { useAuth } from "@/app/context/AuthContext";
import { Save, Check } from "lucide-react";

interface ServiceItem {
  id: number;
  title: string;
  description: string;
  icon: string;
  category: string;
  cloudProvider: string;
  quantity: number;
  usage: string;
  region: string;
  estimatedCost: number;
}

const SolutionsTabs = () => {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const [productsSearchQuery, setProductsSearchQuery] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("GCP");
  const [selectedCategory, setSelectedCategory] = useState("Popular");
  const [cartItems, setCartItems] = useState<ServiceItem[]>([]);
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({});
  
  // Auto-save state
  const [calculationId, setCalculationId] = useState<number | null>(null);
  const [calculationName, setCalculationName] = useState("Untitled Calculation");
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Get project ID from localStorage
  const getProjectId = () => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('selectedProjectId');
    }
    return null;
  };

  // Auto-save function
  const saveCalculation = useCallback(async (items: ServiceItem[], name: string, id: number | null) => {
    const projectId = getProjectId();
    if (!user?.email || !projectId || items.length === 0) return;

    setIsSaving(true);
    try {
      const totalCost = items.reduce((sum, item) => sum + item.estimatedCost, 0);
      const res = await fetch(`/api/cost-calculations?user_email=${encodeURIComponent(user.email)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: id,
          name: name,
          project_id: Number.parseInt(projectId),
          services: items,
          total_cost: totalCost,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (!id) {
          setCalculationId(data.id);
        }
        setLastSaved(new Date());
        setHasUnsavedChanges(false);
        // Dispatch event to refresh sidebar
        window.dispatchEvent(new CustomEvent('cost-calculation-saved'));
      }
    } catch (err) {
      console.error('Failed to save calculation:', err);
    } finally {
      setIsSaving(false);
    }
  }, [user?.email]);

  // Load calculation by ID
  const loadCalculation = useCallback(async (id: string) => {
    if (!user?.email) return;
    
    try {
      const res = await fetch(`/api/cost-calculations?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const calculations = await res.json();
        const calc = calculations.find((c: any) => c.id === Number.parseInt(id));
        if (calc) {
          setCalculationId(calc.id);
          setCalculationName(calc.name || 'Untitled Calculation');
          setCartItems(calc.services || []);
          setLastSaved(new Date(calc.updated_at));
        }
      }
    } catch (err) {
      console.error('Failed to load calculation:', err);
    }
  }, [user?.email]);

  // Handle URL params for loading/creating calculations
  useEffect(() => {
    const calcId = searchParams.get('id');
    const isNew = searchParams.get('new');

    if (calcId) {
      loadCalculation(calcId);
    } else if (isNew === 'true') {
      // Reset for new calculation
      setCalculationId(null);
      setCalculationName('Untitled Calculation');
      setCartItems([]);
      setLastSaved(null);
      setHasUnsavedChanges(false);
    }
  }, [searchParams, loadCalculation]);

  // Auto-save when cart changes (debounced)
  useEffect(() => {
    if (cartItems.length > 0) {
      setHasUnsavedChanges(true);
      
      // Clear existing timer
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      
      // Set new timer for auto-save (2 seconds after last change)
      autoSaveTimerRef.current = setTimeout(() => {
        saveCalculation(cartItems, calculationName, calculationId);
      }, 2000);
    }

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [cartItems, calculationName, calculationId, saveCalculation]);

  const cloudProviders = [
    {
      name: "AWS",
      icon: "/images/cloud/aws-logo.svg",
      categories: ["Popular", "Compute", "Networking", "Storage", "Web", "Mobile", "Containers", "Databases", "Analytics", "AI + Machine Learning", "Security", "Developer Tools"]
    },
    {
      name: "Azure",
      icon: "/images/cloud/azure-logo.svg",
      categories: ["Popular", "Compute", "Networking", "Storage", "Web", "Mobile", "Containers", "Databases", "Analytics", "AI + Machine Learning", "Security", "Developer Tools", "Management", "Integration", "Messaging", "IoT"]
    },
    {
      name: "GCP",
      icon: "/images/cloud/gcp-logo.svg",
      categories: ["Popular", "Compute", "Networking", "Storage", "Web", "Mobile", "Containers", "Databases", "Analytics", "AI + Machine Learning", "Security", "Developer Tools", "Management", "API", "IoT", "Messaging"]
    }
  ];


  const handleAddToEstimate = (product: any) => {
    setCartItems(prev => [...prev, {
      id: Date.now(),
      title: product.title,
      description: product.description || '',
      icon: product.icon || '',
      category: product.category || selectedCategory,
      cloudProvider: selectedProvider,
      quantity: 1,
      usage: 'low',
      region: 'us-central1',
      estimatedCost: Number(product.estimatedCost) || 0,
    }]);
  };

  const handleExportToExcel = async () => {
    if (cartItems.length === 0) {
      alert('No services configured yet. Add services to export.');
      return;
    }

    try {
      // Try Python/Excel export first
      const response = await fetch('/api/export-excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ services: cartItems }),
      });

      if (response.ok) {
        // Download Excel file
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const timestamp = new Date().toISOString().split('T')[0];
        link.download = `Cloud_Cost_Estimation_${timestamp}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        return;
      }
    } catch (error) {
      console.warn('Excel export failed, falling back to CSV:', error);
    }

    // Fallback to CSV if Python/Excel fails
    const totalCost = cartItems.reduce((sum, item) => sum + item.estimatedCost, 0);
    const headers = ['#', 'Service Name', 'Description', 'Cloud Provider', 'Category', 'Region', 'Quantity', 'Usage', 'Estimated Cost ($/month)'];
    const rows = cartItems.map((item, index) => [
      index + 1,
      item.title,
      item.description.replace(/,/g, ';'),
      item.cloudProvider,
      item.category,
      item.region,
      item.quantity,
      item.usage,
      `$${item.estimatedCost.toFixed(2)}`
    ]);
    rows.push(['', '', '', '', '', '', '', 'TOTAL', `$${totalCost.toFixed(2)}`]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().split('T')[0];
    link.setAttribute('href', url);
    link.setAttribute('download', `Cloud_Cost_Estimation_${timestamp}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <>
      {/* Header with Calculation Name and Save Status */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <input
            type="text"
            value={calculationName}
            onChange={(e) => {
              setCalculationName(e.target.value);
              setHasUnsavedChanges(true);
            }}
            className="text-2xl font-bold text-[#1e2a4a] bg-transparent border-b-2 border-transparent hover:border-[#e5e7eb] focus:border-[#1e2a4a] focus:outline-none px-1 py-1 transition-colors"
            placeholder="Calculation Name"
          />
          {/* Save Status Indicator */}
          <div className="flex items-center gap-2 text-sm">
            {isSaving ? (
              <span className="flex items-center gap-1 text-amber-600">
                <Save className="w-4 h-4 animate-pulse" />
                Saving...
              </span>
            ) : lastSaved ? (
              <span className="flex items-center gap-1 text-green-600">
                <Check className="w-4 h-4" />
                Saved
              </span>
            ) : hasUnsavedChanges ? (
              <span className="text-slate-400">Unsaved changes</span>
            ) : null}
          </div>
        </div>
        {lastSaved && (
          <span className="text-xs text-slate-400">
            Last saved: {lastSaved.toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Search Bar */}
      <div className="mb-8">
        <div className="relative">
          <input
            type="text"
            placeholder="Search services..."
            value={productsSearchQuery}
            onChange={(e) => setProductsSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 pl-12 focus:border-[#1e2a4a] focus:ring-2 focus:ring-[#1e2a4a]/10 focus:outline-none text-[#1e2a4a] transition-all duration-200"
          />
          <svg
            className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#6b7a99]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left Sidebar */}
        <div className="w-full lg:w-1/4 flex-shrink-0">
            <div className="rounded-xl border border-[#e5e7eb] bg-white p-6 sticky top-24">
              {/* Cloud Providers */}
              <h3 className="mb-4 text-lg font-bold text-[#1e2a4a] flex items-center gap-2">
                <span className="text-2xl">☁️</span>
                Cloud Providers
              </h3>
              <div className="mb-6 space-y-2">
                {cloudProviders.map((provider) => (
                  <button
                    key={provider.name}
                    onClick={() => {
                      setSelectedProvider(provider.name);
                      setSelectedCategory("Popular");
                    }}
                    className={`w-full rounded-lg px-4 py-3 text-left font-semibold transition-all duration-200 ${
                      selectedProvider === provider.name
                        ? "bg-[#1e2a4a] text-white"
                        : "text-[#6b7a99] hover:bg-[#f8f9fa] border border-[#e5e7eb]"
                    }`}
                  >
                    <div className="flex items-center">
                      <Image
                        src={provider.icon}
                        alt={`${provider.name} logo`}
                        width={24}
                        height={24}
                        className="mr-3"
                      />
                      {provider.name}
                    </div>
                  </button>
                ))}
              </div>

              {/* Cost Summary by Cloud Provider - Always Visible */}
              <div className="mb-4 pt-6 border-t border-[#e5e7eb]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-[#1e2a4a] flex items-center gap-2">
                    <span className="text-2xl">💰</span>
                    Cost Summary
                  </h3>
                  {cartItems.length > 0 && (
                    <button
                      onClick={handleExportToExcel}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e2a4a] hover:bg-[#2d3a5a] text-white rounded-lg text-xs font-semibold transition-colors"
                      title="Download configured services"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Export
                    </button>
                  )}
                </div>
              </div>
              
              {cartItems.length === 0 ? (
                <div className="text-center py-8 px-4">
                  <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-[#f8f9fa] flex items-center justify-center">
                    <span className="text-2xl">📊</span>
                  </div>
                  <p className="text-sm text-[#6b7a99]">
                    Add services to see cost breakdown
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                    {(() => {
                      // Group cart items by cloud provider
                      const groupedByProvider = cartItems.reduce((acc, item) => {
                        const provider = item.cloudProvider || 'GCP';
                        if (!acc[provider]) {
                          acc[provider] = [];
                        }
                        acc[provider]!.push(item);
                        return acc;
                      }, {} as Record<string, typeof cartItems>);

                      const toggleProvider = (provider: string) => {
                        setExpandedProviders(prev => ({
                          ...prev,
                          [provider]: !prev[provider]
                        }));
                      };

                      return Object.entries(groupedByProvider).map(([provider, items]) => {
                        const providerTotal = items.reduce((sum, item) => sum + item.estimatedCost, 0);
                        const isExpanded = expandedProviders[provider];

                        return (
                          <div key={provider} className="rounded-lg border border-[#e5e7eb] bg-white overflow-hidden">
                            {/* Provider Header */}
                            <button
                              onClick={() => toggleProvider(provider)}
                              className="w-full p-3 flex items-center justify-between hover:bg-[#f8f9fa] transition-colors"
                            >
                              <div className="flex items-center gap-2">
                                <Image
                                  src={`/images/cloud/${provider.toLowerCase()}-logo.svg`}
                                  alt={provider}
                                  width={20}
                                  height={20}
                                />
                                <span className="font-semibold text-[#1e2a4a] text-sm">
                                  {provider}
                                </span>
                                <span className="text-xs text-[#6b7a99]">
                                  ({items.length})
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-[#1e2a4a]">
                                  ${providerTotal.toFixed(2)}
                                </span>
                                <svg
                                  className={`w-4 h-4 text-[#6b7a99] transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </div>
                            </button>

                            {/* Service List (Dropdown) */}
                            {isExpanded && (
                              <div className="border-t border-[#e5e7eb] bg-[#f8f9fa]">
                                {items.map((item, idx) => (
                                  <div
                                    key={idx}
                                    className="p-2 px-3 border-b border-[#e5e7eb] last:border-0"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs text-[#6b7a99] truncate flex-1">
                                        {item.title}
                                      </span>
                                      <span className="text-xs font-semibold text-[#1e2a4a] ml-2">
                                        ${item.estimatedCost.toFixed(2)}
                                      </span>
                                    </div>
                                    <div className="text-xs text-[#6b7a99] mt-0.5">
                                      {item.region} • Qty: {item.quantity}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>
              )}
            </div>
          </div>

        {/* Right Content - Products */}
        <div className="flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            <SolutionScenarios
              searchQuery={productsSearchQuery}
              selectedProvider={selectedProvider}
              selectedCategory={selectedCategory}
              onAddToEstimate={handleAddToEstimate}
            />
          </div>
        </div>
      </div>

    </>
  );
};

export default SolutionsTabs;
