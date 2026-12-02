// Knowledge Bank Components
export { default as CategorySidebar } from './CategorySidebar';
export { default as SearchBar } from './SearchBar';
export { default as FilterBar } from './FilterBar';
export { default as StatsBar } from './StatsBar';
export { default as ViewToggle } from './ViewToggle';
export { default as EntryCard } from './EntryCard';
export { default as EntryListItem } from './EntryListItem';
export { default as EntryDetailPanel } from './EntryDetailPanel';
export { default as CreateEditModal } from './CreateEditModal';
export { default as AIMatcherPanel } from './AIMatcherPanel';
export { default as BulkImportModal } from './BulkImportModal';

// Types - re-export from schema
export type {
  KnowledgeCategory,
  KnowledgeVariation,
  KnowledgeTag,
  PricingTemplate,
  KnowledgePricingLink,
  KnowledgeUsageEvent,
  KnowledgeEntryLock,
  KnowledgeEntry,
  KnowledgeStats,
} from '@/lib/database/schemas/knowledge-bank-enhanced';

export {
  getFreshnessStatus,
  getConfidenceLevel,
  truncateText,
  slugify,
} from '@/lib/database/schemas/knowledge-bank-enhanced';

// View mode type
export type ViewMode = 'grid' | 'list' | 'table';
