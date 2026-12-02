"use client";

import React from 'react';
import { 
  getServiceMetadata, 
  SERVICE_CATEGORIES, 
  COST_TIERS, 
  COMPLIANCE_BADGES,
  BUILD_PHASES
} from '@/lib/serviceMetadata';
import { ExternalLink, Lightbulb, Shield, DollarSign, Info } from 'lucide-react';

interface ServiceTooltipProps {
  serviceKey: string;
  isVisible: boolean;
  position?: { x: number; y: number };
}

export default function ServiceTooltip({ serviceKey, isVisible, position }: ServiceTooltipProps) {
  const metadata = getServiceMetadata(serviceKey);
  
  if (!isVisible || !metadata) return null;
  
  const category = SERVICE_CATEGORIES[metadata.category];
  const costTier = COST_TIERS[metadata.costTier];
  const buildPhase = BUILD_PHASES[metadata.buildPhase];
  
  return (
    <div 
      className="fixed z-[9999] w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      style={{
        left: position?.x ?? 0,
        top: position?.y ?? 0,
        transform: 'translate(-50%, -100%) translateY(-10px)',
      }}
    >
      {/* Header */}
      <div 
        className="px-4 py-3 border-b"
        style={{ backgroundColor: category.bgColor }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg">{category.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900">{metadata.name}</h3>
              <p className="text-xs text-gray-600">{category.name}</p>
            </div>
          </div>
          {/* Cost Badge */}
          <div 
            className="px-2 py-1 rounded-full text-xs font-medium"
            style={{ backgroundColor: costTier.color + '20', color: costTier.color }}
          >
            <DollarSign className="w-3 h-3 inline mr-0.5" />
            {costTier.label}
          </div>
        </div>
      </div>
      
      {/* Description */}
      <div className="px-4 py-3 border-b border-gray-100">
        <p className="text-sm text-gray-700">{metadata.description}</p>
      </div>
      
      {/* Why Use This */}
      <div className="px-4 py-3 border-b border-gray-100 bg-blue-50/50">
        <div className="flex items-start gap-2">
          <Lightbulb className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-xs font-medium text-blue-800 mb-1">Why Diana chose this:</p>
            <p className="text-xs text-blue-700">{metadata.whyUse}</p>
          </div>
        </div>
      </div>
      
      {/* Build Phase */}
      <div className="px-4 py-2 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <span className="text-sm">{buildPhase.icon}</span>
          <span className="text-xs text-gray-600">Build Phase:</span>
          <span 
            className="text-xs font-medium px-2 py-0.5 rounded-full"
            style={{ backgroundColor: buildPhase.color + '20', color: buildPhase.color }}
          >
            {buildPhase.name}
          </span>
        </div>
      </div>
      
      {/* Compliance Badges */}
      {metadata.compliance.length > 0 && (
        <div className="px-4 py-2 border-b border-gray-100">
          <div className="flex items-center gap-1 flex-wrap">
            <Shield className="w-3 h-3 text-gray-500 mr-1" />
            {metadata.compliance.slice(0, 4).map((badge) => {
              const compliance = COMPLIANCE_BADGES[badge];
              return (
                <span
                  key={badge}
                  className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: compliance.color + '15', color: compliance.color }}
                  title={compliance.description}
                >
                  {compliance.label}
                </span>
              );
            })}
            {metadata.compliance.length > 4 && (
              <span className="text-[10px] text-gray-500">+{metadata.compliance.length - 4}</span>
            )}
          </div>
        </div>
      )}
      
      {/* Best Practices */}
      <div className="px-4 py-3 bg-gray-50">
        <p className="text-xs font-medium text-gray-700 mb-2 flex items-center gap-1">
          <Info className="w-3 h-3" />
          Best Practices:
        </p>
        <ul className="space-y-1">
          {metadata.bestPractices.slice(0, 2).map((practice, idx) => (
            <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
              <span className="text-green-500 mt-0.5">✓</span>
              <span>{practice}</span>
            </li>
          ))}
        </ul>
      </div>
      
      {/* Learn More Link */}
      {metadata.learnMoreUrl && (
        <a
          href={metadata.learnMoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block px-4 py-2 text-xs text-blue-600 hover:bg-blue-50 transition-colors flex items-center gap-1"
        >
          <ExternalLink className="w-3 h-3" />
          Learn more about {metadata.name}
        </a>
      )}
    </div>
  );
}

// Compact version for inline display
export function ServiceInfoBadge({ serviceKey }: { serviceKey: string }) {
  const metadata = getServiceMetadata(serviceKey);
  if (!metadata) return null;
  
  const category = SERVICE_CATEGORIES[metadata.category];
  const costTier = COST_TIERS[metadata.costTier];
  
  return (
    <div className="flex items-center gap-1.5 text-[10px]">
      <span 
        className="px-1.5 py-0.5 rounded font-medium"
        style={{ backgroundColor: category.bgColor, color: category.color }}
      >
        {category.name}
      </span>
      <span 
        className="px-1.5 py-0.5 rounded font-medium"
        style={{ backgroundColor: costTier.color + '20', color: costTier.color }}
      >
        {costTier.icon}
      </span>
      {metadata.compliance.includes('hipaa') && (
        <span className="px-1.5 py-0.5 rounded font-medium bg-red-100 text-red-600">
          HIPAA
        </span>
      )}
    </div>
  );
}
