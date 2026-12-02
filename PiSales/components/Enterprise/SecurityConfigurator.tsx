"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Key,
  Lock,
  Fingerprint,
  Globe,
  Server,
  X,
  Check,
  AlertTriangle,
  Info,
} from 'lucide-react';

interface SecurityConfiguratorProps {
  onApplySecurityLayer: (config: SecurityConfig) => void;
  currentServices: Array<{ id: string; label: string }>;
  isOpen: boolean;
  onClose: () => void;
}

interface SecurityConfig {
  authType: string;
  flow?: string;
  targetServices: string[];
  options: Record<string, boolean>;
}

const AUTH_TYPES = [
  {
    id: 'oauth2',
    name: 'OAuth 2.0',
    icon: Key,
    description: 'Industry standard for authorization',
    flows: [
      { id: 'authorization_code', name: 'Authorization Code', recommended: true, useCase: 'Web apps with backend' },
      { id: 'pkce', name: 'Authorization Code + PKCE', recommended: true, useCase: 'SPAs, Mobile apps' },
      { id: 'client_credentials', name: 'Client Credentials', recommended: false, useCase: 'Service-to-service' },
      { id: 'device_code', name: 'Device Code', recommended: false, useCase: 'IoT, CLI tools' },
    ],
    cloudServices: {
      gcp: ['Identity Platform', 'Secret Manager'],
      aws: ['Cognito', 'Secrets Manager'],
      azure: ['Azure AD', 'Key Vault'],
    },
  },
  {
    id: 'oidc',
    name: 'OpenID Connect',
    icon: Fingerprint,
    description: 'Identity layer on OAuth 2.0 for SSO',
    cloudServices: {
      gcp: ['Identity Platform', 'Cloud Identity'],
      aws: ['Cognito', 'IAM Identity Center'],
      azure: ['Azure AD', 'Azure AD B2C'],
    },
  },
  {
    id: 'saml',
    name: 'SAML 2.0',
    icon: Globe,
    description: 'Enterprise SSO and federation',
    cloudServices: {
      gcp: ['Cloud Identity', 'Identity Platform'],
      aws: ['IAM Identity Center', 'Cognito'],
      azure: ['Azure AD Enterprise Apps'],
    },
  },
  {
    id: 'mtls',
    name: 'Mutual TLS (mTLS)',
    icon: Lock,
    description: 'Certificate-based authentication for zero-trust',
    cloudServices: {
      gcp: ['Certificate Authority Service', 'GKE/Istio'],
      aws: ['ACM Private CA', 'App Mesh'],
      azure: ['Key Vault', 'AKS/Istio'],
    },
  },
  {
    id: 'apikey',
    name: 'API Key',
    icon: Key,
    description: 'Simple authentication for public APIs',
    cloudServices: {
      gcp: ['Apigee', 'API Gateway'],
      aws: ['API Gateway'],
      azure: ['API Management'],
    },
  },
  {
    id: 'waf',
    name: 'Web Application Firewall',
    icon: Shield,
    description: 'Protection against web attacks',
    cloudServices: {
      gcp: ['Cloud Armor', 'Cloud CDN'],
      aws: ['WAF', 'Shield', 'CloudFront'],
      azure: ['Azure WAF', 'Front Door'],
    },
  },
];

export default function SecurityConfigurator({
  onApplySecurityLayer,
  currentServices,
  isOpen,
  onClose,
}: SecurityConfiguratorProps) {
  const [selectedAuthType, setSelectedAuthType] = useState<string | null>(null);
  const [selectedFlow, setSelectedFlow] = useState<string | null>(null);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [provider, setProvider] = useState<'gcp' | 'aws' | 'azure'>('gcp');
  const [options, setOptions] = useState<Record<string, boolean>>({
    enforceHttps: true,
    enableAuditLogs: true,
    rotateSecrets: true,
  });

  const handleApply = () => {
    if (!selectedAuthType) return;
    
    onApplySecurityLayer({
      authType: selectedAuthType,
      ...(selectedFlow ? { flow: selectedFlow } : {}),
      targetServices: selectedServices,
      options,
    });
    
    // Reset state
    setSelectedAuthType(null);
    setSelectedFlow(null);
    setSelectedServices([]);
    onClose();
  };

  const toggleService = (serviceId: string) => {
    setSelectedServices(prev =>
      prev.includes(serviceId)
        ? prev.filter(id => id !== serviceId)
        : [...prev, serviceId]
    );
  };

  const selectedAuth = AUTH_TYPES.find(a => a.id === selectedAuthType);

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b bg-gradient-to-r from-green-600 to-emerald-600 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5" />
              <h2 className="font-semibold text-lg">Security Configurator</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/20 rounded transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-sm text-white/80 mt-1">
            Configure authentication and security for your architecture
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Provider Selection */}
          <div className="mb-4">
            <label className="text-sm font-medium text-slate-700 mb-2 block">Cloud Provider</label>
            <div className="flex gap-2">
              {(['gcp', 'aws', 'azure'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => setProvider(p)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    provider === p
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {p.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Auth Type Selection */}
          <div className="mb-4">
            <label className="text-sm font-medium text-slate-700 mb-2 block">Authentication Type</label>
            <div className="grid grid-cols-2 gap-2">
              {AUTH_TYPES.map((auth) => {
                const Icon = auth.icon;
                const isSelected = selectedAuthType === auth.id;
                
                return (
                  <button
                    key={auth.id}
                    onClick={() => {
                      setSelectedAuthType(auth.id);
                      setSelectedFlow(null);
                    }}
                    className={`p-3 rounded-lg border-2 text-left transition-all ${
                      isSelected
                        ? 'border-green-500 bg-green-50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className={`w-4 h-4 ${isSelected ? 'text-green-600' : 'text-slate-500'}`} />
                      <span className={`font-medium text-sm ${isSelected ? 'text-green-700' : 'text-slate-800'}`}>
                        {auth.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{auth.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* OAuth2 Flow Selection */}
          <AnimatePresence>
            {selectedAuthType === 'oauth2' && selectedAuth?.flows && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mb-4 overflow-hidden"
              >
                <label className="text-sm font-medium text-slate-700 mb-2 block">OAuth2 Flow</label>
                <div className="space-y-2">
                  {selectedAuth.flows.map((flow) => (
                    <button
                      key={flow.id}
                      onClick={() => setSelectedFlow(flow.id)}
                      className={`w-full p-3 rounded-lg border-2 text-left transition-all flex items-center justify-between ${
                        selectedFlow === flow.id
                          ? 'border-green-500 bg-green-50'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm text-slate-800">{flow.name}</span>
                          {flow.recommended && (
                            <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs rounded">
                              Recommended
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{flow.useCase}</p>
                      </div>
                      {selectedFlow === flow.id && (
                        <Check className="w-5 h-5 text-green-500" />
                      )}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Cloud Services Preview */}
          {selectedAuth && (
            <div className="mb-4 p-3 bg-slate-50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Info className="w-4 h-4 text-slate-500" />
                <span className="text-sm font-medium text-slate-700">
                  {provider.toUpperCase()} Services Used
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedAuth.cloudServices[provider]?.map((service, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 bg-white border rounded text-xs text-slate-700"
                  >
                    {service}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Target Services */}
          {currentServices.length > 0 && (
            <div className="mb-4">
              <label className="text-sm font-medium text-slate-700 mb-2 block">
                Apply to Services (optional)
              </label>
              <div className="flex flex-wrap gap-2">
                {currentServices.map((service) => (
                  <button
                    key={service.id}
                    onClick={() => toggleService(service.id)}
                    className={`px-3 py-1.5 rounded-lg text-sm transition-colors flex items-center gap-1.5 ${
                      selectedServices.includes(service.id)
                        ? 'bg-green-100 text-green-700 border-2 border-green-300'
                        : 'bg-slate-100 text-slate-600 border-2 border-transparent hover:bg-slate-200'
                    }`}
                  >
                    <Server className="w-3.5 h-3.5" />
                    {service.label}
                    {selectedServices.includes(service.id) && (
                      <Check className="w-3.5 h-3.5" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Security Options */}
          <div className="mb-4">
            <label className="text-sm font-medium text-slate-700 mb-2 block">Security Options</label>
            <div className="space-y-2">
              {[
                { key: 'enforceHttps', label: 'Enforce HTTPS', description: 'Require TLS for all connections' },
                { key: 'enableAuditLogs', label: 'Enable Audit Logs', description: 'Log all authentication events' },
                { key: 'rotateSecrets', label: 'Auto-rotate Secrets', description: 'Automatically rotate credentials' },
              ].map((option) => (
                <label
                  key={option.key}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-lg cursor-pointer hover:bg-slate-100 transition-colors"
                >
                  <div>
                    <span className="text-sm font-medium text-slate-700">{option.label}</span>
                    <p className="text-xs text-slate-500">{option.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={options[option.key]}
                    onChange={(e) => setOptions(prev => ({ ...prev, [option.key]: e.target.checked }))}
                    className="w-5 h-5 rounded border-slate-300 text-green-600 focus:ring-green-500"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Security Warning */}
          {selectedAuthType === 'apikey' && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-800">Security Notice</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  API Keys provide basic security only. Consider OAuth2 or mTLS for production workloads.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t bg-slate-50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={!selectedAuthType}
            className={`px-6 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              selectedAuthType
                ? 'bg-green-600 text-white hover:bg-green-700'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Shield className="w-4 h-4" />
            Apply Security Layer
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
