"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import Brand from "@/components/Landing/BeforeStack/Brand";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, AuthProvider } from "@/app/context/AuthContext";
import { inter, poppins, spaceGrotesk } from "@/app/fonts";
import "../globals.css";
import { 
  LayoutDashboard, 
  Sparkles,
  PenTool, 
  LogOut, 
  User,
  ChevronLeft,
  Menu,
  ChevronDown,
  MessageSquare,
  FileText,
  Building2,
  Users,
  Headphones,
  Shield,
  BarChart3,
  ClipboardList,
  Library,
  FileQuestion,
  Plug,
  Kanban
} from "lucide-react";

// Sidebar sections with grouped navigation items (mirrors /platform menu styling)
const sidebarSections = [
  {
    id: 'overview',
    title: 'Overview',
    icon: Building2,
    items: [
      { title: "Organizations", icon: Building2, path: "/enterprise-platform", requiresProject: false, exactMatch: true },
      { title: "Project Dashboard", icon: LayoutDashboard, path: "/enterprise-platform/dashboard", requiresProject: true },
      { title: "Analytics", icon: BarChart3, path: "/enterprise-platform/analytics", requiresProject: false },
    ],
  },
  {
    id: 'presales',
    title: 'Presales',
    icon: PenTool,
    items: [
      { title: "Intelligent Studio", icon: Sparkles, path: "/enterprise-platform/intelligent-studio", requiresProject: true },
      { title: "Deal Pipeline", icon: FileText, path: "/enterprise-platform/presales-cycle", requiresProject: true },
      { title: "RFP Analysis", icon: FileQuestion, path: "/enterprise-platform/rfp-analysis", requiresProject: false },
      { title: "Project Q&A", icon: MessageSquare, path: "/enterprise-platform/qa", requiresProject: true },
      { title: "Proposals", icon: ClipboardList, path: "/enterprise-platform/rfp", requiresProject: false },
    ],
  },
  {
    id: 'workspace',
    title: 'Workspace',
    icon: Shield,
    items: [
      { title: "Knowledge Base", icon: Library, path: "/enterprise-platform/knowledge-bank", requiresProject: false },
      { title: "Workload", icon: Kanban, path: "/enterprise-platform/workload", requiresProject: false },
      { title: "Team Management", icon: Users, path: "/enterprise-platform/team", requiresProject: false },
      { title: "Integrations", icon: Plug, path: "/enterprise-platform/integrations", requiresProject: false },
      { title: "Support", icon: Headphones, path: "/enterprise-platform/support", requiresProject: false },
    ],
  },
];

function EnterpriseLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, isAuthenticated, isLoading, isOwner, hasFeature } = useAuth();
  
  // Feature ID to path mapping for checking purchased features
  const FEATURE_PATH_MAPPING: Record<string, string> = {
    'dashboard': '/enterprise-platform/dashboard',
    'presales-bot': '/enterprise-platform/presales-bot',
    'design-architecture': '/enterprise-platform/design-architecture',
    'presales-cycle': '/enterprise-platform/presales-cycle',
    'project-mapping': '/enterprise-platform/project-mapping',
    'qa': '/enterprise-platform/qa',
    'documentation': '/enterprise-platform/documentation',
    'rfp-preparation': '/enterprise-platform/rfp',
    'rfp-analysis': '/enterprise-platform/rfp-analysis',
    'document-creator': '/enterprise-platform/document-creator',
    'meeting-notes': '/enterprise-platform/integrations/meeting-notes',
    'skus': '/enterprise-platform/skus',
    'knowledge-bank': '/enterprise-platform/knowledge-bank',
    'storage': '/enterprise-platform/storage',
  };

  // Check if user has access to a path — all features unlocked for all users
  const hasAccessToPath = (path: string): boolean => {
    return true;
  };
  
  // ALL HOOKS MUST BE DECLARED BEFORE ANY CONDITIONAL RETURNS (React rules of hooks)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [hasServiceAccount, setHasServiceAccount] = useState(false);
  
  // Auth guard - redirect to login if not authenticated (but only after loading completes)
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
        router.replace('/enterprise-platform');
        return;
      }

      // No project-required redirect — all pages accessible without selecting a project
      if (!projectId) {
        setHasServiceAccount(false);
      }
      
      if (projectId && user?.email) {
        try {
          const res = await fetch(`/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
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
  
  // Show loading spinner while checking auth
  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
      </div>
    );
  }
  
  // Hide sidebar for designer page - it has its own full-screen layout
  const isDesignerPage = pathname?.startsWith('/enterprise-platform/design-architecture/designer') || pathname === '/enterprise-platform/intelligent-studio';
  const isOrgSelectionPage = pathname === '/enterprise-platform' || pathname?.startsWith('/enterprise-platform/org/');
  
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
          <Link href="/enterprise-platform" className="flex items-center">
            <Brand mark={!isSidebarExpanded} />
          </Link>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className={`p-1 hover:bg-white/10 rounded-lg transition-colors ${isSidebarExpanded ? "" : "sr-only focus:not-sr-only"}`}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? <Menu className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>

        {/* Navigation - Collapsible Sections */}
        <nav className={`flex-1 overflow-y-auto py-2 ${isSidebarExpanded ? 'px-3' : 'px-2'}`}>
          {sidebarSections.map((section) => {
            const isSectionCollapsed = collapsedSections.has(section.id);
            const hasActiveItem = section.items.some(item =>
              (item as any).exactMatch
                ? pathname === item.path
                : (pathname === item.path || pathname?.startsWith(item.path + '/'))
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
                    {section.items.map((item) => {
                      const isActive = (item as any).exactMatch
                        ? pathname === item.path
                        : (pathname === item.path || pathname?.startsWith(item.path + '/') || pathname?.startsWith(item.path + '?'));
                      const requiresSA = (item as any).requiresServiceAccount;

                      // Check if user has access to this feature (purchased or free)
                      const hasAccessToFeature = hasAccessToPath(item.path);
                      const isDisabledNotOwner = !hasAccessToFeature;

                      const isDisabledNoProject = (!selectedProjectId || isOrgSelectionPage) && item.path !== '/enterprise-platform';
                      const isDisabledNoSA = requiresSA && selectedProjectId && !hasServiceAccount;
                      const isDisabled = isDisabledNotOwner || isDisabledNoProject || isDisabledNoSA;

                      // Disabled item
                      if (isDisabled) {
                        const disabledReason = isDisabledNotOwner
                          ? 'Purchase to unlock'
                          : isDisabledNoProject
                          ? 'Select a project first'
                          : 'Upload Service Account in project settings';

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
                <p className="text-sm font-medium truncate">{user?.name || "User"}</p>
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
        <div className="p-6">
          {children}
        </div>
      </main>
    </div>
  );
}

export default function EnterpriseLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${poppins.variable} ${spaceGrotesk.variable}`}>
      <body className="font-inter antialiased">
        <AuthProvider>
          <EnterpriseLayoutContent>{children}</EnterpriseLayoutContent>
        </AuthProvider>
      </body>
    </html>
  );
}
