"use client";

import React from 'react';
import { 
  BUILD_PHASES, 
  getServicesByPhase,
  type BuildPhase 
} from '@/lib/serviceMetadata';
// Icons not needed for simplified design

interface PhaseTimelineProps {
  serviceKeys: string[];
  currentPhase?: BuildPhase | undefined;
  isBuilding?: boolean;
}

export default function PhaseTimeline({ 
  serviceKeys, 
  currentPhase,
  isBuilding = false 
}: PhaseTimelineProps) {
  const servicesByPhase = getServicesByPhase(serviceKeys);
  const phases = Object.entries(BUILD_PHASES).sort((a, b) => a[1].order - b[1].order);
  
  // Unused variables from props - keeping for API compatibility
  void currentPhase;
  void isBuilding;
  
  return (
    <div className="space-y-1">
      {phases.map(([phaseKey, phase]) => {
        const services = servicesByPhase[phaseKey as BuildPhase];
        const hasServices = services.length > 0;
        
        return (
          <div 
            key={phaseKey} 
            className={`flex items-start gap-3 p-2.5 rounded-xl transition-all ${
              hasServices 
                ? 'bg-white border border-gray-100' 
                : 'opacity-50'
            }`}
          >
            {/* Icon */}
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
              hasServices 
                ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-sm' 
                : 'bg-gray-100 text-gray-400'
            }`}>
              <span className="text-sm">{phase.icon}</span>
            </div>
            
            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <span className={`text-sm font-semibold ${hasServices ? 'text-gray-900' : 'text-gray-400'}`}>
                  {phase.name}
                </span>
                {hasServices && (
                  <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                    {services.length}
                  </span>
                )}
              </div>
              
              {/* Service chips - only show if has services */}
              {hasServices && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {services.slice(0, 3).map((service) => (
                    <span
                      key={service.key}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium"
                    >
                      {service.name}
                    </span>
                  ))}
                  {services.length > 3 && (
                    <span className="text-[10px] text-gray-400 px-1">
                      +{services.length - 3}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Compact horizontal version
export function PhaseTimelineCompact({ serviceKeys }: PhaseTimelineProps) {
  const servicesByPhase = getServicesByPhase(serviceKeys);
  const phases = Object.entries(BUILD_PHASES).sort((a, b) => a[1].order - b[1].order);
  
  return (
    <div className="flex items-center gap-1">
      {phases.map(([phaseKey, phase], index) => {
        const services = servicesByPhase[phaseKey as BuildPhase];
        const hasServices = services.length > 0;
        
        return (
          <React.Fragment key={phaseKey}>
            <div 
              className={`flex items-center gap-1 px-2 py-1 rounded-full text-xs transition-all duration-300 ${
                hasServices 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-gray-100 text-gray-400'
              }`}
              title={`${phase.name}: ${services.length} services`}
            >
              <span>{phase.icon}</span>
              {hasServices && <span className="font-medium">{services.length}</span>}
            </div>
            {index < phases.length - 1 && (
              <div className={`w-4 h-0.5 ${hasServices ? 'bg-green-300' : 'bg-gray-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
