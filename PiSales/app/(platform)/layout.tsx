"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import Brand from "@/components/Landing/BeforeStack/Brand";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, AuthProvider } from "@/app/context/AuthContext";
import { DianaProvider } from "@/app/context/DianaContext";
import VoiceChatBubble from "@/components/VoiceChatBubble";
import GlobalSearch from "@/components/Common/GlobalSearch";
import NotificationBell from "@/components/Common/NotificationBell";
import { 
  LayoutDashboard, 
  Sparkles,
  PenTool, 
  LogOut, 
  User,
  ChevronLeft,
  ChevronRight,
  Search,
  ChevronDown,

  FolderOpen,
  MessageSquare,
  FileText,
  Building2,
  Zap,
  Library,
  Settings,
  Link2,
  ClipboardList,
  FileSearch,
  Home,
  UserCheck
} from "lucide-react";

import { inter, poppins, spaceGrotesk } from "@/app/fonts";
import "../globals.css";

// Sidebar sections with grouped navigation items
const sidebarSections = [
  {
    id: 'overview',
    title: 'Overview',
    icon: Building2,
    items: [
      { title: "Organizations", icon: Building2, path: "/platform", requiresProject: false },
      { title: "Project Dashboard", icon: LayoutDashboard, path: "/platform/dashboard", requiresProject: true },
      { title: "Team Overview", icon: UserCheck, path: "/platform/team-dashboard", requiresProject: false, managerOnly: true },
    ],
  },
  {
    id: 'presales',
    title: 'Presales',
    icon: PenTool,
    items: [
      { title: "Intelligent Studio", icon: Sparkles, path: "/platform/intelligent-studio", requiresProject: true },
      { title: "Deal Pipeline", icon: FileText, path: "/platform/presales-cycle", requiresProject: true },
      { title: "RFP Analysis", icon: FileSearch, path: "/platform/rfp-analysis", requiresProject: true },
      { title: "Project Q&A", icon: MessageSquare, path: "/platform/qa", requiresProject: true },
      { title: "Proposals", icon: ClipboardList, path: "/platform/rfp", requiresProject: true },
    ],
  },
  {
    id: 'workspace',
    title: 'Workspace',
    icon: Settings,
    items: [
      { title: "Knowledge Base", icon: Library, path: "/platform/knowledge-bank", requiresProject: true },
      { title: "Integrations", icon: Link2, path: "/platform/integrations", requiresProject: true },
      { title: "Settings", icon: Settings, path: "/platform/settings", requiresProject: true },
    ],
  },
];

const workspacePages = [
  ...sidebarSections.flatMap(section => section.items),
  { title: "Project Mapping", path: "/platform/project-mapping", requiresProject: true },
  { title: "Documentation", path: "/platform/documentation", requiresProject: true },
  { title: "Proposal Fill", path: "/platform/proposal-fill", requiresProject: false },
  { title: "Document Creator", path: "/platform/document-creator", requiresProject: true },
  { title: "Meeting Notes", path: "/platform/integrations/meeting-notes", requiresProject: true },
  { title: "SKUs", path: "/platform/skus", requiresProject: true },
  { title: "Storage", path: "/platform/storage", requiresProject: true },
  { title: "Team Members", path: "/platform/team", requiresProject: false },
  { title: "Presales Log", path: "/platform/presales-log", requiresProject: false },
];

// Inner component that uses useAuth (must be inside AuthProvider)
function PlatformContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, tenants, currentTenantId, currentRole, switchTenant, subscription, isAuthenticated, isLoading, isOwner, isManagerOrAbove } = useAuth();

  // Check if user has access to a path — all features unlocked for all users
  const hasAccessToPath = (_path: string): boolean => {
    return true;
  };
  
  // ALL HOOKS MUST BE DECLARED BEFORE ANY CONDITIONAL RETURNS (React rules of hooks)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sidebar-collapsed') === 'true';
    }
    return false;
  });
  const [sidebarHovered, setSidebarHovered] = useState(false);

  // Keyboard shortcut: Cmd/Ctrl + B to toggle sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault();
        setSidebarCollapsed(prev => {
          const next = !prev;
          localStorage.setItem('sidebar-collapsed', String(next));
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [tenantMenuOpen, setTenantMenuOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [hasServiceAccount, setHasServiceAccount] = useState(false);
  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);
  const [tenantOrgs, setTenantOrgs] = useState<{id: number; name: string; project_count?: number}[]>([]);
  const [tenantProjects, setTenantProjects] = useState<{id: number; name: string; organization_id: number; organization_name?: string}[]>([]);
  
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);
  
  // Check if a project is selected and enforce owner restrictions
  useEffect(() => {
    const checkProject = async () => {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      const projectId = projectIdStr ? Number.parseInt(projectIdStr, 10) : null;
      setSelectedProjectId(projectId);

      // Route guard - redirect if user doesn't have access to the page
      if (pathname && !hasAccessToPath(pathname)) {
        router.replace('/platform');
        return;
      }

      // Redirect to Organizations if no project selected and page requires one
      if (!projectId) {
        setHasServiceAccount(false);
        // Check if current page requires a project
        const currentItem = workspacePages.find(i => pathname === i.path || pathname?.startsWith(i.path + '/'));
        if (currentItem && currentItem.requiresProject && pathname !== '/platform') {
          router.replace('/platform');
          return;
        }
      }
      
      // Fetch project to check service account status
      if (projectId && user?.email) {
        try {
          const res = await fetch(`/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`);
          if (res.ok) {
            const project = await res.json();
            setHasServiceAccount(project.service_account_loaded || false);
          }
        } catch (err) {
          console.error('Failed to fetch project:', err);
        }
      }
    };
    checkProject();
    // Listen for storage changes from other tabs
    window.addEventListener('storage', checkProject);
    // Listen for custom event for same-tab localStorage changes
    window.addEventListener('projectSelected', checkProject);
    
    return () => {
      window.removeEventListener('storage', checkProject);
      window.removeEventListener('projectSelected', checkProject);
    };
  }, [pathname, user?.email, isOwner, router, hasAccessToPath]);

  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email || !currentTenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${currentTenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [currentTenantId, user?.email]);
  
  // Fetch tenant orgs & projects when dropdown opens
  useEffect(() => {
    if (!tenantMenuOpen || !user?.email) return;
    (async () => {
      try {
        const [orgsRes, projsRes] = await Promise.all([
          fetch(`/api/organizations?user_email=${encodeURIComponent(user.email)}`),
          fetch(`/api/projects?user_email=${encodeURIComponent(user.email)}`),
        ]);
        if (orgsRes.ok) {
          const orgs = await orgsRes.json();
          setTenantOrgs(Array.isArray(orgs) ? orgs : []);
        }
        if (projsRes.ok) {
          const projs = await projsRes.json();
          setTenantProjects(Array.isArray(projs) ? projs : []);
        }
      } catch (e) {
        console.warn('Failed to load tenant orgs/projects:', e);
      }
    })();
  }, [tenantMenuOpen, user?.email, currentTenantId]);

  // Show loading spinner while checking auth
  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
      </div>
    );
  }
  
  // Hide sidebar for designer page - it has its own full-screen layout
  const isDesignerPage = pathname === '/design-architecture/designer' || pathname === '/platform/intelligent-studio';
  const isOrgSelectionPage = pathname === '/platform' || pathname?.startsWith('/platform/org/');
  
  if (isDesignerPage) {
    return <>{children}</>;
  }
  
  // Toggle section collapse
  const toggleSection = (sectionId: string) => {
    setCollapsedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(sectionId)) {
        newSet.delete(sectionId);
      } else {
        newSet.add(sectionId);
      }
      return newSet;
    });
  };
  
  // Effective sidebar state (collapsed but expanded on hover)
  const isSidebarExpanded = !sidebarCollapsed || sidebarHovered;
  
  // Get current section and item for breadcrumb
  const getCurrentSection = () => {
    for (const section of sidebarSections) {
      const item = section.items.find(i =>
        pathname === i.path ||
        pathname?.startsWith(i.path === '/platform' ? '/platform/org/' : i.path + '/')
      );
      if (item) return { section, item };
    }
    return null;
  };
  const currentNav = getCurrentSection();

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  return (
    <div className="flex h-screen overflow-hidden font-inter">
      {/* Sidebar - Brown/Black theme with mini-mode on hover */}
      <aside 
        className={`${
          sidebarCollapsed && !sidebarHovered ? "w-[60px]" : "w-64"
        } bg-gradient-to-b from-stone-900 to-stone-950 text-stone-100 flex flex-col transition-all duration-300 ease-in-out`}
        onMouseEnter={() => sidebarCollapsed && setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
      >
        {/* Logo */}
        <div className={`border-b border-amber-900/20 flex items-center ${isSidebarExpanded ? "justify-between p-4" : "justify-center py-4"}`}>
          <Link href="/platform" className="flex items-center">
            <Brand mark={!isSidebarExpanded} />
          </Link>
          <button
            onClick={() => {
              setSidebarCollapsed(prev => {
                const next = !prev;
                localStorage.setItem('sidebar-collapsed', String(next));
                return next;
              });
            }}
            className={`p-1.5 hover:bg-white/10 rounded-lg transition-all duration-200 group ${isSidebarExpanded ? "" : "sr-only focus:not-sr-only"}`}
            title={sidebarCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
          >
            <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Navigation - Collapsible Sections */}
        <nav className={`flex-1 overflow-y-auto py-2 ${isSidebarExpanded ? 'px-3' : 'px-2'}`}>
          {sidebarSections.map((section) => {
            const visibleItems = section.items.filter(item => !("managerOnly" in item && item.managerOnly) || isManagerOrAbove);
            if (visibleItems.length === 0) return null;
            const isSectionCollapsed = collapsedSections.has(section.id);
            const hasActiveItem = visibleItems.some(item =>
              item.path === "/platform" 
                ? pathname === item.path 
                : pathname === item.path || pathname?.startsWith(item.path + '/')
            );
            
            return (
              <div key={section.id} className="mb-2">
                {/* Section Header - Collapsible */}
                {isSidebarExpanded ? (
                  <button
                    onClick={() => toggleSection(section.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 mb-1 rounded-lg transition-colors ${
                      hasActiveItem ? 'text-amber-400' : 'text-stone-500 hover:text-stone-300'
                    }`}
                  >
                    <span className="text-xs font-semibold uppercase tracking-wider">{section.title}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isSectionCollapsed ? '-rotate-90' : ''}`} />
                  </button>
                ) : (
                  <div className="flex justify-center py-2">
                    <section.icon className={`w-4 h-4 ${hasActiveItem ? 'text-amber-400' : 'text-stone-600'}`} />
                  </div>
                )}
                
                {/* Section Items */}
                {(!isSectionCollapsed || !isSidebarExpanded) && (
                  <div className={`space-y-0.5 ${!isSidebarExpanded ? 'flex flex-col items-center' : ''}`}>
                    {visibleItems.map((item) => {
                      const isProjects = item.path === "/platform";
                      const isActive = isProjects 
                        ? pathname === item.path 
                        : (pathname === item.path || pathname?.startsWith(item.path + '/') || pathname?.startsWith(item.path + '?'));
                      const requiresSA = (item as any).requiresServiceAccount;
                      const requiresSubscription = (item as any).requiresSubscription;
                      const enterpriseOnly = (item as any).enterpriseOnly;

                      const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');
                      const isEnterprise = (subscription?.status === 'active' && subscription?.plan === 'enterprise') || tenantSubscriptionTier === 'enterprise';

                      // Check if user has access to this feature (purchased or free)
                      const hasAccessToFeature = hasAccessToPath(item.path);
                      const isDisabledNotOwner = !hasAccessToFeature;

                      const isDisabledNoProject = (!selectedProjectId || isOrgSelectionPage) && item.requiresProject !== false && item.path !== '/platform';
                      const isDisabledNoSA = requiresSA && selectedProjectId && !hasServiceAccount;
                      const isDisabledNoSubscription = requiresSubscription && !hasActiveSubscription;
                      const isDisabledNotEnterprise = enterpriseOnly && !isEnterprise;
                      const isDisabled = isDisabledNotOwner || isDisabledNoProject || isDisabledNoSA || isDisabledNoSubscription || isDisabledNotEnterprise;
                      
                      // Disabled item
                      if (isDisabled) {
                        const disabledReason = isDisabledNotOwner
                          ? 'Purchase to unlock'
                          : isDisabledNoProject 
                          ? 'Select an organization & project first' 
                          : isDisabledNoSA ? 'Upload Service Account' : isDisabledNotEnterprise ? 'Enterprise feature' : 'Upgrade to unlock';
                        return (
                          <div
                            key={item.path}
                            className={`flex items-center ${!isSidebarExpanded ? 'justify-center w-10 h-10' : 'gap-3 px-3'} py-2 rounded-lg text-stone-500 cursor-not-allowed opacity-40`}
                            title={!isSidebarExpanded ? `${item.title} (${disabledReason})` : disabledReason}
                          >
                            <item.icon className="w-5 h-5 flex-shrink-0" />
                            {isSidebarExpanded && (
                              <div className="flex items-center justify-between flex-1">
                                <span className="text-sm">{item.title}</span>
                                <span className="text-xs">{isDisabledNoSA ? '🔑' : '🔒'}</span>
                              </div>
                            )}
                          </div>
                        );
                      }
                      // Regular nav item
                      return (
                        <Link
                          key={item.path}
                          href={item.path}
                          className={`flex items-center ${!isSidebarExpanded ? 'justify-center w-10 h-10' : 'gap-3 px-3'} py-2 rounded-lg transition-all duration-200 ${
                            isActive ? "bg-amber-100 text-stone-900 font-medium" : "text-stone-300 hover:bg-amber-900/20 hover:text-amber-100"
                          }`}
                          title={!isSidebarExpanded ? item.title : undefined}
                        >
                          <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? "text-amber-700" : ""}`} />
                          {isSidebarExpanded && <span className="text-sm">{item.title}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div className={`p-4 border-t border-amber-900/20 space-y-2 ${sidebarCollapsed ? 'flex flex-col items-center' : ''}`}>
          {/* User Info */}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center w-12 h-12' : 'gap-3 px-4'} py-3 bg-amber-900/10 rounded-xl`}>
            {user?.profile_picture_url ? (
              <Image
                src={user.profile_picture_url}
                alt={user?.name || "User"}
                width={32}
                height={32}
                unoptimized
                className="w-8 h-8 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-8 h-8 bg-amber-700 rounded-full flex items-center justify-center flex-shrink-0">
                <User className="w-4 h-4 text-white" />
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium truncate">{user?.name || "User"}</p>
                  {currentRole && (
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase leading-none ${
                      currentRole === 'owner' ? 'bg-amber-500/20 text-amber-300' :
                      currentRole === 'admin' ? 'bg-red-500/20 text-red-300' :
                      currentRole === 'manager' ? 'bg-purple-500/20 text-purple-300' :
                      'bg-blue-500/20 text-blue-300'
                    }`}>
                      {currentRole}
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-400 truncate">{user?.email || "user@example.com"}</p>
              </div>
            )}
          </div>

          {/* Logout */}
          <button
            onClick={handleLogout}
            className={`flex items-center ${sidebarCollapsed ? 'justify-center w-12 h-12' : 'w-full gap-3 px-4'} py-3 rounded-xl text-red-400 hover:bg-red-500/10 transition-all duration-200`}
            title={sidebarCollapsed ? "Sign Out" : undefined}
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            {!sidebarCollapsed && <span className="text-sm">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto bg-slate-50">
        {/* Top Bar with Breadcrumb Navigation */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div>
              {/* Breadcrumb Navigation */}
              <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                <Link href="/platform" className="hover:text-slate-700 transition-colors flex items-center gap-1">
                  <Home className="w-3.5 h-3.5" />
                  <span>Home</span>
                </Link>
                {currentNav && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="text-slate-400">{currentNav.section.title}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="text-slate-700 font-medium">{currentNav.item.title}</span>
                  </>
                )}
              </div>
              <h1 className="text-xl font-poppins font-semibold text-slate-900">
                {workspacePages.find(item => item.path === pathname)?.title || currentNav?.item.title || "Dashboard"}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              {/* Global Search Trigger */}
              <button
                onClick={() => {
                  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
                }}
                className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors text-slate-500 min-w-[180px]"
              >
                <Search className="w-4 h-4" />
                <span className="text-sm">Search...</span>
                <kbd className="ml-auto text-[10px] font-medium bg-white border border-slate-200 rounded px-1.5 py-0.5">⌘K</kbd>
              </button>

              {/* Notifications */}
              {user?.email && <NotificationBell userEmail={user.email} />}

              {/* Tenant Switcher */}
              {tenants.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setTenantMenuOpen(!tenantMenuOpen)}
                    className="flex items-center gap-2 px-3 py-2 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
                  >
                    <Building2 className="w-4 h-4 text-slate-600" />
                    <span className="text-sm font-medium text-slate-700 max-w-[150px] truncate">
                      {tenants.find(t => t.tenant_id === currentTenantId)?.tenant_name || 'Select Workspace'}
                    </span>
                    {currentRole && (
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                        currentRole === 'owner' ? 'bg-amber-100 text-amber-700' :
                        currentRole === 'admin' ? 'bg-red-100 text-red-600' :
                        currentRole === 'manager' ? 'bg-purple-100 text-purple-600' :
                        'bg-blue-100 text-blue-600'
                      }`}>{currentRole}</span>
                    )}
                    <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${tenantMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {tenantMenuOpen && (
                    <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50">
                      <div className="px-4 py-2 border-b border-slate-100">
                        <p className="text-xs text-slate-500 font-medium">WORKSPACES</p>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {tenants.map((tenant) => (
                          <button
                            key={tenant.tenant_id}
                            onClick={async () => {
                              if (tenant.tenant_id !== currentTenantId) {
                                try {
                                  await switchTenant(tenant.tenant_id);
                                  router.push('/platform');
                                } catch (err) {
                                  console.error('Failed to switch tenant:', err);
                                }
                              }
                              setTenantMenuOpen(false);
                            }}
                            className={`w-full px-4 py-3 text-left hover:bg-slate-50 flex items-center gap-3 transition-colors ${
                              tenant.tenant_id === currentTenantId ? 'bg-amber-50' : ''
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              tenant.tenant_id === currentTenantId ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600'
                            }`}>
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-900 truncate">{tenant.tenant_name}</p>
                              <p className="text-xs text-slate-500 capitalize">{tenant.role}</p>
                            </div>
                            {tenant.tenant_id === currentTenantId && (
                              <div className="w-2 h-2 bg-amber-500 rounded-full" />
                            )}
                          </button>
                        ))}
                      </div>

                      {/* Organizations & Projects for current tenant */}
                      {tenantOrgs.length > 0 && (
                        <>
                          <div className="px-4 py-2 border-t border-slate-100 mt-1">
                            <p className="text-xs text-slate-500 font-medium">ORGANIZATIONS & PROJECTS</p>
                          </div>
                          <div className="max-h-56 overflow-y-auto">
                            {tenantOrgs.map((org) => {
                              const orgProjects = tenantProjects.filter(p => p.organization_id === org.id);
                              return (
                                <div key={org.id}>
                                  <div className="px-4 py-2 flex items-center gap-2">
                                    <div className="w-6 h-6 rounded bg-indigo-100 flex items-center justify-center">
                                      <Building2 className="w-3 h-3 text-indigo-600" />
                                    </div>
                                    <span className="text-xs font-semibold text-slate-700 truncate">{org.name}</span>
                                    <span className="text-[10px] text-slate-400 ml-auto">{orgProjects.length} proj</span>
                                  </div>
                                  {orgProjects.map((proj) => (
                                    <button
                                      key={proj.id}
                                      onClick={() => {
                                        localStorage.setItem('selectedProjectId', String(proj.id));
                                        localStorage.setItem('selectedOrganizationId', String(org.id));
                                        setSelectedProjectId(proj.id);
                                        window.dispatchEvent(new Event('projectSelected'));
                                        setTenantMenuOpen(false);
                                        router.push('/platform');
                                      }}
                                      className={`w-full pl-10 pr-4 py-2 text-left hover:bg-indigo-50 flex items-center gap-2 transition-colors ${
                                        selectedProjectId === proj.id ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600'
                                      }`}
                                    >
                                      <FolderOpen className="w-3.5 h-3.5 flex-shrink-0" />
                                      <span className="text-sm truncate">{proj.name}</span>
                                      {selectedProjectId === proj.id && (
                                        <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full ml-auto flex-shrink-0" />
                                      )}
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* User Menu */}
              <div className="relative">
                <div className="flex items-center">
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
                  >
                    {user?.profile_picture_url ? (
                      <Image
                        src={user.profile_picture_url}
                        alt={user?.name || "User"}
                        width={32}
                        height={32}
                        unoptimized
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 bg-[#6A5ACD] rounded-full flex items-center justify-center">
                        <User className="w-4 h-4 text-white" />
                      </div>
                    )}
                    <span className="text-sm font-medium text-slate-700">{user?.name || "User"}</span>
                  </button>
                </div>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-2 z-50">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs text-slate-500">Signed in as</p>
                      <p className="text-sm font-medium text-slate-900 truncate">{user?.email}</p>
                    </div>
                    <div className="py-1">
                      <Link
                        href="/platform/settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <User className="w-4 h-4" />
                        <span>Edit Profile</span>
                      </Link>
                      <Link
                        href="/platform/settings?tab=billing"
                        onClick={() => setUserMenuOpen(false)}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Zap className="w-4 h-4" />
                        <span>Billing</span>
                      </Link>
                      <Link
                        href="/platform/settings?tab=space"
                        onClick={() => setUserMenuOpen(false)}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Building2 className="w-4 h-4" />
                        <span>Space</span>
                      </Link>
                      <Link
                        href="/platform/settings?tab=settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <Settings className="w-4 h-4" />
                        <span>Settings</span>
                      </Link>
                    </div>
                    <div className="border-t border-slate-100 pt-1">
                      <button
                        onClick={handleLogout}
                        className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-6">
          {children}
        </div>
      </main>

      {/* Global Search Modal (⌘K) */}
      <GlobalSearch />

      {/* Voice Chat Bubble - shown on all pages except organization, project, diana AI, and canvas designer */}
      {subscription?.status === 'active' &&
       !pathname.includes('/platform/presales-bot') && 
       !pathname.includes('/design-architecture/designer') && 
       pathname !== '/platform' && (
        <VoiceChatBubble />
      )}
    </div>
  );
}

// Main layout that wraps everything with AuthProvider
export default function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>BeforeStack - Presales Platform</title>
        <meta name="description" content="BeforeStack cloud presales workspace" />
      </head>
      <body className={`bg-gray-50 ${inter.variable} ${poppins.variable} ${spaceGrotesk.variable} font-sans`}>
        <AuthProvider>
          <DianaProvider>
            <PlatformContent>{children}</PlatformContent>
          </DianaProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
