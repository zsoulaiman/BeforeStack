/**
 * Cloud Provider Configuration
 * This file defines the supported cloud providers and their configurations.
 * Add new providers here to extend the multi-cloud cost estimation module.
 */

export interface CloudRegion {
  id: string;
  name: string;
  location: string;
}

export interface RegionMapping {
  gcp?: string;
  aws?: string;
  azure?: string;
  alibaba?: string;
}

export interface CloudProvider {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  color: string;
  bgColor: string;
  enabled: boolean;
  regions: CloudRegion[];
  categories: string[];
  pricingModels: string[];
  apiEndpoint?: string;
}

export interface Currency {
  code: string;
  symbol: string;
  name: string;
  exchangeRate: number; // Rate relative to USD
}

export interface PricingModel {
  id: string;
  name: string;
  description: string;
  discount?: number; // Percentage discount from on-demand
}

// Supported currencies
export const CURRENCIES: Currency[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', exchangeRate: 1 },
  { code: 'EUR', symbol: '€', name: 'Euro', exchangeRate: 0.92 },
  { code: 'SAR', symbol: 'ر.س', name: 'Saudi Riyal', exchangeRate: 3.75 },
  { code: 'MAD', symbol: 'د.م.', name: 'Moroccan Dirham', exchangeRate: 10.05 },
];

// Pricing models available across providers
export const PRICING_MODELS: PricingModel[] = [
  { id: 'on-demand', name: 'On-Demand', description: 'Pay as you go with no commitment' },
  { id: 'committed-1yr', name: '1-Year Committed', description: '1-year commitment with discount', discount: 25 },
  { id: 'committed-3yr', name: '3-Year Committed', description: '3-year commitment with higher discount', discount: 50 },
  { id: 'spot', name: 'Spot/Preemptible', description: 'Interruptible instances at lower cost', discount: 70 },
];

// Usage periods for TCO calculation
export const USAGE_PERIODS = [
  { id: 'monthly', name: 'Monthly', months: 1 },
  { id: 'annual', name: 'Annual', months: 12 },
  { id: '3-year', name: '3-Year TCO', months: 36 },
];

// Service categories
export const SERVICE_CATEGORIES = [
  { id: 'all', name: 'All Services', icon: '📦' },
  { id: 'compute', name: 'Compute', icon: '🖥️' },
  { id: 'storage', name: 'Storage', icon: '💾' },
  { id: 'database', name: 'Database', icon: '🗄️' },
  { id: 'network', name: 'Network', icon: '🌐' },
  { id: 'analytics', name: 'Analytics', icon: '📊' },
  { id: 'ai-ml', name: 'AI & ML', icon: '🤖' },
  { id: 'security', name: 'Security', icon: '🔒' },
  { id: 'containers', name: 'Containers', icon: '📦' },
  { id: 'serverless', name: 'Serverless', icon: '⚡' },
];

// Cloud provider configurations
export const CLOUD_PROVIDERS: CloudProvider[] = [
  {
    id: 'gcp',
    name: 'Google Cloud Platform',
    shortName: 'GCP',
    icon: '/images/cloud/gcp-logo.svg',
    color: '#4285F4',
    bgColor: '#E8F0FE',
    enabled: true,
    categories: ['Popular', 'Compute', 'Storage', 'Database', 'Network', 'Analytics', 'AI & ML', 'Security', 'Containers', 'Serverless'],
    pricingModels: ['on-demand', 'committed-1yr', 'committed-3yr', 'spot'],
    regions: [
      { id: 'us-central1', name: 'Iowa', location: 'North America' },
      { id: 'us-east1', name: 'South Carolina', location: 'North America' },
      { id: 'us-east4', name: 'Northern Virginia', location: 'North America' },
      { id: 'us-west1', name: 'Oregon', location: 'North America' },
      { id: 'us-west2', name: 'Los Angeles', location: 'North America' },
      { id: 'europe-west1', name: 'Belgium', location: 'Europe' },
      { id: 'europe-west2', name: 'London', location: 'Europe' },
      { id: 'europe-west3', name: 'Frankfurt', location: 'Europe' },
      { id: 'europe-west4', name: 'Netherlands', location: 'Europe' },
      { id: 'asia-east1', name: 'Taiwan', location: 'Asia Pacific' },
      { id: 'asia-northeast1', name: 'Tokyo', location: 'Asia Pacific' },
      { id: 'asia-southeast1', name: 'Singapore', location: 'Asia Pacific' },
      { id: 'australia-southeast1', name: 'Sydney', location: 'Asia Pacific' },
      { id: 'me-west1', name: 'Tel Aviv', location: 'Middle East' },
      { id: 'me-central1', name: 'Doha', location: 'Middle East' },
      { id: 'me-central2', name: 'Dammam', location: 'Middle East' },
    ],
  },
  {
    id: 'aws',
    name: 'Amazon Web Services',
    shortName: 'AWS',
    icon: '/images/cloud/aws-logo.svg',
    color: '#FF9900',
    bgColor: '#FFF4E5',
    enabled: true,
    categories: ['Popular', 'Compute', 'Storage', 'Database', 'Network', 'Analytics', 'AI & ML', 'Security', 'Containers', 'Serverless'],
    pricingModels: ['on-demand', 'committed-1yr', 'committed-3yr', 'spot'],
    regions: [
      { id: 'us-east-1', name: 'N. Virginia', location: 'North America' },
      { id: 'us-east-2', name: 'Ohio', location: 'North America' },
      { id: 'us-west-1', name: 'N. California', location: 'North America' },
      { id: 'us-west-2', name: 'Oregon', location: 'North America' },
      { id: 'eu-west-1', name: 'Ireland', location: 'Europe' },
      { id: 'eu-west-2', name: 'London', location: 'Europe' },
      { id: 'eu-central-1', name: 'Frankfurt', location: 'Europe' },
      { id: 'ap-northeast-1', name: 'Tokyo', location: 'Asia Pacific' },
      { id: 'ap-southeast-1', name: 'Singapore', location: 'Asia Pacific' },
      { id: 'ap-southeast-2', name: 'Sydney', location: 'Asia Pacific' },
      { id: 'me-south-1', name: 'Bahrain', location: 'Middle East' },
      { id: 'me-central-1', name: 'UAE', location: 'Middle East' },
    ],
  },
  {
    id: 'azure',
    name: 'Microsoft Azure',
    shortName: 'Azure',
    icon: '/images/cloud/azure-logo.svg',
    color: '#0078D4',
    bgColor: '#E6F2FF',
    enabled: true,
    categories: ['Popular', 'Compute', 'Storage', 'Database', 'Network', 'Analytics', 'AI & ML', 'Security', 'Containers', 'Serverless'],
    pricingModels: ['on-demand', 'committed-1yr', 'committed-3yr', 'spot'],
    regions: [
      { id: 'eastus', name: 'East US', location: 'North America' },
      { id: 'eastus2', name: 'East US 2', location: 'North America' },
      { id: 'westus', name: 'West US', location: 'North America' },
      { id: 'westus2', name: 'West US 2', location: 'North America' },
      { id: 'northeurope', name: 'North Europe', location: 'Europe' },
      { id: 'westeurope', name: 'West Europe', location: 'Europe' },
      { id: 'uksouth', name: 'UK South', location: 'Europe' },
      { id: 'germanywestcentral', name: 'Germany West Central', location: 'Europe' },
      { id: 'japaneast', name: 'Japan East', location: 'Asia Pacific' },
      { id: 'southeastasia', name: 'Southeast Asia', location: 'Asia Pacific' },
      { id: 'australiaeast', name: 'Australia East', location: 'Asia Pacific' },
      { id: 'uaenorth', name: 'UAE North', location: 'Middle East' },
      { id: 'qatarcentral', name: 'Qatar Central', location: 'Middle East' },
    ],
  },
  {
    id: 'alibaba',
    name: 'Alibaba Cloud',
    shortName: 'Alibaba',
    icon: '/images/cloud/alibaba-logo.svg',
    color: '#FF6A00',
    bgColor: '#FFF0E5',
    enabled: true,
    categories: ['Popular', 'Compute', 'Storage', 'Database', 'Network', 'Analytics', 'AI & ML', 'Security', 'Containers'],
    pricingModels: ['on-demand', 'committed-1yr', 'committed-3yr', 'spot'],
    regions: [
      { id: 'us-west-1', name: 'US (Silicon Valley)', location: 'North America' },
      { id: 'us-east-1', name: 'US (Virginia)', location: 'North America' },
      { id: 'eu-central-1', name: 'Germany (Frankfurt)', location: 'Europe' },
      { id: 'eu-west-1', name: 'UK (London)', location: 'Europe' },
      { id: 'cn-hangzhou', name: 'China (Hangzhou)', location: 'Asia Pacific' },
      { id: 'cn-shanghai', name: 'China (Shanghai)', location: 'Asia Pacific' },
      { id: 'ap-southeast-1', name: 'Singapore', location: 'Asia Pacific' },
      { id: 'ap-northeast-1', name: 'Japan (Tokyo)', location: 'Asia Pacific' },
      { id: 'ap-south-1', name: 'India (Mumbai)', location: 'Asia Pacific' },
      { id: 'me-east-1', name: 'UAE (Dubai)', location: 'Middle East' },
    ],
  },
];

// Region mappings across providers (equivalent regions)
export const REGION_MAPPINGS: RegionMapping[] = [
  { gcp: 'us-central1', aws: 'us-east-2', azure: 'eastus', alibaba: 'us-east-1' },
  { gcp: 'us-east4', aws: 'us-east-1', azure: 'eastus2', alibaba: 'us-east-1' },
  { gcp: 'us-west1', aws: 'us-west-2', azure: 'westus2', alibaba: 'us-west-1' },
  { gcp: 'europe-west1', aws: 'eu-west-1', azure: 'northeurope', alibaba: 'eu-west-1' },
  { gcp: 'europe-west3', aws: 'eu-central-1', azure: 'germanywestcentral', alibaba: 'eu-central-1' },
  { gcp: 'europe-west2', aws: 'eu-west-2', azure: 'uksouth', alibaba: 'eu-west-1' },
  { gcp: 'asia-northeast1', aws: 'ap-northeast-1', azure: 'japaneast', alibaba: 'ap-northeast-1' },
  { gcp: 'asia-southeast1', aws: 'ap-southeast-1', azure: 'southeastasia', alibaba: 'ap-southeast-1' },
  { gcp: 'australia-southeast1', aws: 'ap-southeast-2', azure: 'australiaeast', alibaba: 'ap-southeast-1' },
  { gcp: 'me-central1', aws: 'me-south-1', azure: 'qatarcentral', alibaba: 'me-east-1' },
  { gcp: 'me-central2', aws: 'me-central-1', azure: 'uaenorth', alibaba: 'me-east-1' },
];

// Helper functions
export function getProviderById(id: string): CloudProvider | undefined {
  return CLOUD_PROVIDERS.find(p => p.id === id);
}

export function getEnabledProviders(): CloudProvider[] {
  return CLOUD_PROVIDERS.filter(p => p.enabled);
}

export function getEquivalentRegion(sourceProvider: string, sourceRegion: string, targetProvider: string): string | undefined {
  const mapping = REGION_MAPPINGS.find(m => m[sourceProvider as keyof RegionMapping] === sourceRegion);
  return mapping?.[targetProvider as keyof RegionMapping];
}

export function getCurrencyByCode(code: string): Currency | undefined {
  return CURRENCIES.find(c => c.code === code);
}

export function convertCurrency(amountUSD: number, targetCurrency: string): number {
  const currency = getCurrencyByCode(targetCurrency);
  return currency ? amountUSD * currency.exchangeRate : amountUSD;
}

export function formatCurrency(amount: number, currencyCode: string): string {
  const currency = getCurrencyByCode(currencyCode);
  if (!currency) return `$${amount.toFixed(2)}`;
  
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default CLOUD_PROVIDERS;
