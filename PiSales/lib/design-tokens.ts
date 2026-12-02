// ============================================
// PiSales Design Tokens
// Centralized design constants for consistency
// ============================================

export const colors = {
  // Primary brand
  primary: {
    50: '#FFF8F0',
    100: '#FFEDD5',
    200: '#FED7AA',
    300: '#FDBA74',
    400: '#FB923C',
    500: '#F59E0B', // Main amber
    600: '#D97706',
    700: '#B45309',
    800: '#92400E',
    900: '#78350F',
  },
  // Accent
  accent: {
    50: '#FFF7ED',
    100: '#FFEDD5',
    400: '#FB923C',
    500: '#F97316', // Orange
    600: '#EA580C',
  },
  // Status colors
  success: { light: '#ECFDF5', base: '#10B981', dark: '#065F46' },
  warning: { light: '#FFFBEB', base: '#F59E0B', dark: '#92400E' },
  error: { light: '#FEF2F2', base: '#EF4444', dark: '#991B1B' },
  info: { light: '#EFF6FF', base: '#3B82F6', dark: '#1E40AF' },
} as const;

export const gradients = {
  primary: 'from-amber-500 to-orange-600',
  primaryHover: 'from-amber-600 to-orange-700',
  header: 'from-amber-500 to-orange-600',
  success: 'from-green-400 to-emerald-500',
  info: 'from-blue-400 to-blue-600',
  purple: 'from-purple-400 to-purple-600',
  dark: 'from-slate-800 to-slate-900',
  sidebar: 'from-stone-900 to-stone-950',
} as const;

export const shadows = {
  card: 'shadow-sm',
  cardHover: 'shadow-md',
  elevated: 'shadow-lg',
  modal: 'shadow-2xl',
  inner: 'shadow-inner',
} as const;

export const borderRadius = {
  sm: 'rounded-lg',
  md: 'rounded-xl',
  lg: 'rounded-2xl',
  full: 'rounded-full',
} as const;

export const typography = {
  heading1: 'text-2xl font-bold font-poppins',
  heading2: 'text-xl font-bold font-poppins',
  heading3: 'text-lg font-semibold',
  body: 'text-sm text-slate-700',
  caption: 'text-xs text-slate-500',
  label: 'text-xs font-semibold text-slate-500 uppercase tracking-wider',
} as const;

export const spacing = {
  page: 'p-6',
  card: 'p-5',
  section: 'space-y-6',
  gap: 'gap-4',
} as const;

// Common component class combinations
export const componentStyles = {
  // Cards
  card: 'bg-white rounded-2xl shadow-sm border border-slate-200/60',
  cardHover: 'bg-white rounded-2xl shadow-sm border border-slate-200/60 hover:shadow-md transition-shadow',
  
  // Buttons
  btnPrimary: 'px-4 py-2 text-sm font-semibold bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl hover:from-amber-600 hover:to-orange-600 shadow-md hover:shadow-lg transition-all',
  btnSecondary: 'px-4 py-2 text-sm font-medium bg-white text-slate-600 rounded-xl border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm',
  btnGhost: 'px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl transition-colors',
  btnDanger: 'px-4 py-2 text-sm font-medium bg-red-50 text-red-600 rounded-xl border border-red-200 hover:bg-red-100 transition-all',
  
  // Inputs
  input: 'w-full px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 outline-none transition-all',
  textarea: 'w-full px-4 py-3 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 outline-none transition-all resize-none',
  
  // Badges
  badge: 'px-2 py-0.5 text-xs font-medium rounded-full',
  badgeAmber: 'px-2 py-0.5 text-xs font-medium rounded-full bg-amber-100 text-amber-700',
  badgeGreen: 'px-2 py-0.5 text-xs font-medium rounded-full bg-green-100 text-green-700',
  badgeBlue: 'px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700',
  badgeSlate: 'px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600',
  
  // Page header gradient
  pageHeader: 'bg-gradient-to-r from-amber-500 to-orange-600 rounded-2xl p-5 shadow-lg',
  
  // Icon containers
  iconBox: 'w-10 h-10 rounded-xl flex items-center justify-center',
  iconBoxSm: 'w-8 h-8 rounded-lg flex items-center justify-center',
  iconBoxLg: 'w-12 h-12 rounded-xl flex items-center justify-center',
  
  // Section headers inside cards
  sectionHeader: 'px-5 py-4 border-b border-slate-100 bg-slate-50/50',
  
  // Empty states
  emptyState: 'flex flex-col items-center justify-center py-12 text-center',
} as const;

// Animation classes
export const animations = {
  fadeIn: 'animate-in fade-in duration-200',
  slideUp: 'animate-in slide-in-from-bottom-2 duration-200',
  zoomIn: 'animate-in zoom-in-95 duration-150',
  pulse: 'animate-pulse',
  spin: 'animate-spin',
} as const;
