"use client";

import { ArchitectureTemplate } from './SmartTemplates';

interface DesignerToolbarProps {
  services: string[];
  connections: { from: string; to: string }[];
  onSelectTemplate?: (template: ArchitectureTemplate) => void;
  onAutoLayout?: () => void;
  onDianaAnalyze?: (type: 'validate' | 'suggestions' | 'score') => void;
  onOpenRecommendations?: () => void;
}

// Toolbar is now minimal - main features moved to Diana chat and top toolbar
// This component is kept for backwards compatibility but renders nothing
export default function DesignerToolbar(_props: DesignerToolbarProps) {
  return null;
}
