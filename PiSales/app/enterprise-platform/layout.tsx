"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, AuthProvider } from "@/app/context/AuthContext";
import { useDesignerArchitectures } from "@/hooks/useDesignerArchitectures";
import { inter, poppins, spaceGrotesk } from "@/app/fonts";
import "../globals.css";
import { 
  LayoutDashboard, 
  Bot, 
  PenTool, 
  LogOut, 
  User,
  ChevronLeft,
  Menu,
  ChevronDown,
  Plus,
  FolderOpen,
  MessageSquare,
  FileText,
  Map,
  Building2,
  BookOpen,
  Users,
  Headphones,
  Shield,
  BarChart3,
  Package,
  ClipboardList,
  Library,
  HardDrive,
  FilePlus,
  Video,
  FileQuestion,
  Plug,
  Kanban
} from "lucide-react";

// Sidebar sections with grouped navigation items (mirrors /platform menu styling)
const sidebarSections = [
  {
    id: 'projects',
    title: 'Projects',
    icon: Building2,
    items: [
      { title: "Organizations", icon: Building2, path: "/enterprise-platform", requiresProject: false, exactMatch: true },
      { title: "Dashboard", icon: LayoutDashboard, path: "/enterprise-platform/dashboard", requiresProject: true },
      { title: "Workload", icon: Kanban, path: "/enterprise-platform/workload", requiresProject: false },
      { title: "Analytics", icon: BarChart3, path: "/enterprise-platform/analytics", requiresProject: false },
      { title: "Team Management", icon: Users, path: "/enterprise-platform/team", requiresProject: false },
    ],
  },
  {
    id: 'analysis',
    title: 'Analysis & Design',
    icon: PenTool,
    items: [
      { title: "Design Architecture", icon: PenTool, path: "/enterprise-platform/design-architecture", requiresProject: true },
      { title: "Presales Cycle", icon: FileText, path: "/enterprise-platform/presales-cycle", requiresProject: true },
      { title: "Project Mapping", icon: Map, path: "/enterprise-platform/project-mapping", requiresProject: true, requiresServiceAccount: true },
      { title: "Project Q&A", icon: MessageSquare, path: "/enterprise-platform/qa", requiresProject: true },
      { title: "Diana AI", icon: Bot, path: "/enterprise-platform/presales-bot", requiresProject: true },
      { title: "Meeting Notes", icon: Video, path: "/enterprise-platform/meeting-notes", requiresProject: true },
    ],
  },
  {
    id: 'tools',
    title: 'Tools & Documents',
    icon: FileText,
    items: [
      { title: "Documentation", icon: BookOpen, path: "/enterprise-platform/documentation", requiresProject: true },
      { title: "Proposal Preparation", icon: ClipboardList, path: "/enterprise-platform/rfp", requiresProject: false },
      { title: "RFP Analysis", icon: FileQuestion, path: "/enterprise-platform/rfp-analysis", requiresProject: false },
      { title: "Document Creator", icon: FilePlus, path: "/enterprise-platform/document-creator", requiresProject: false },
    ],
  },
  {
    id: 'resources',
    title: 'Resources',
    icon: Library,
    items: [
      { title: "SKUs", icon: Package, path: "/enterprise-platform/skus", requiresProject: false },
      { title: "Knowledge Bank", icon: Library, path: "/enterprise-platform/knowledge-bank", requiresProject: false },
      { title: "Storage", icon: HardDrive, path: "/enterprise-platform/storage", requiresProject: true },
    ],
  },
  {
    id: 'system',
    title: 'System',
    icon: Shield,
    items: [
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
    'meeting-notes': '/enterprise-platform/meeting-notes',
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
  const [archDropdownOpen, setArchDropdownOpen] = useState(false);
  const [presalesDropdownOpen, setPresalesDropdownOpen] = useState(false);
  const [savedChats, setSavedChats] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [hasServiceAccount, setHasServiceAccount] = useState(false);
  const archDropdownRef = useRef<HTMLDivElement>(null);
  const presalesDropdownRef = useRef<HTMLDivElement>(null);
  
  // Fetch saved architectures - MUST be before conditional returns (scoped by project)
  const { architectures, fetchArchitectures } = useDesignerArchitectures(
    user?.email || null,
    selectedProjectId,
    'enterprise_platform'
  );
  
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
        setSavedChats([]);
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
  
  // Fetch saved chats for presales bot - filtered by project and platform
  const fetchSavedChats = async () => {
    if (!user?.email || !selectedProjectId) {
      setSavedChats([]);
      return;
    }
    try {
      const res = await fetch(`/api/chat/sessions?project_id=${selectedProjectId}&platform=enterprise_platform`);
      if (res.ok) {
        const data = await res.json();
        setSavedChats(data.slice(0, 5));
      }
    } catch (err) {
      console.error('Failed to fetch chats:', err);
    }
  };
  
  useEffect(() => {
    if (user?.email) {
      fetchArchitectures();
      fetchSavedChats();
    }
  }, [user?.email, selectedProjectId, fetchArchitectures]);
  
  useEffect(() => {
    const handleChatCreated = () => {
      fetchSavedChats();
    };
    window.addEventListener('presales-chat-created', handleChatCreated);
    return () => window.removeEventListener('presales-chat-created', handleChatCreated);
  }, [user?.email, selectedProjectId]);

  useEffect(() => {
    const handleArchitecturesUpdated = () => {
      fetchArchitectures();
    };
    window.addEventListener('architectures-updated', handleArchitecturesUpdated);
    return () => window.removeEventListener('architectures-updated', handleArchitecturesUpdated);
  }, [fetchArchitectures]);
  
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (archDropdownRef.current && !archDropdownRef.current.contains(event.target as Node)) {
        setArchDropdownOpen(false);
      }
      if (presalesDropdownRef.current && !presalesDropdownRef.current.contains(event.target as Node)) {
        setPresalesDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  // Show loading spinner while checking auth
  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
      </div>
    );
  }
  
  // Hide sidebar for designer page - it has its own full-screen layout
  const isDesignerPage = pathname?.startsWith('/enterprise-platform/design-architecture/designer');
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
        <div className="p-4 border-b border-amber-900/20 flex items-center justify-between">
          <Link href="/enterprise-platform" className="flex items-center gap-3">
            <Image
              src="/pisales.svg"
              alt="PiSales"
              width={40}
              height={40}
              className="h-10 w-auto"
            />
            {!sidebarCollapsed && (
              <div>
                <span className="font-poppins font-bold text-lg text-amber-900">PiSales</span>
                <span className="block text-xs text-amber-700">Enterprise Platform</span>
              </div>
            )}
          </Link>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1 hover:bg-white/10 rounded-lg transition-colors"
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
                      const isDesignArch = item.path === "/enterprise-platform/design-architecture";
                      const isPresalesBot = item.path === "/enterprise-platform/presales-bot";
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

                      // Diana AI with dropdown
                      if (isPresalesBot && isSidebarExpanded && selectedProjectId) {
                        return (
                          <div key={item.path} className="relative" ref={presalesDropdownRef}>
                            <button
                              onClick={() => setPresalesDropdownOpen(!presalesDropdownOpen)}
                              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
                                isActive ? "bg-amber-100 text-stone-900 font-medium" : "text-stone-300 hover:bg-amber-900/20 hover:text-amber-100"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? "text-amber-700" : ""}`} />
                                <span className="text-sm">{item.title}</span>
                              </div>
                              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${presalesDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {presalesDropdownOpen && (
                              <div className="mt-1 bg-stone-800 rounded-lg overflow-hidden shadow-lg">
                                <button
                                  onClick={() => {
                                    setPresalesDropdownOpen(false);
                                    router.push('/enterprise-platform/presales-bot?new=true');
                                  }}
                                  className="w-full flex items-center gap-3 px-3 py-2.5 text-stone-300 hover:bg-amber-900/20 hover:text-amber-100 transition-colors"
                                >
                                  <Plus className="w-4 h-4 text-amber-500" />
                                  <span className="text-sm">New Chat</span>
                                </button>
                                {savedChats.length > 0 && <div className="border-t border-white/10 my-1" />}
                                <div className="max-h-40 overflow-y-auto">
                                  {savedChats.map((chat: any) => (
                                    <button
                                      key={chat.session_id}
                                      onClick={() => {
                                        setPresalesDropdownOpen(false);
                                        router.push(`/enterprise-platform/presales-bot?session=${chat.session_id}`);
                                      }}
                                      className="w-full flex items-center gap-3 px-3 py-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                                    >
                                      <MessageSquare className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                      <span className="text-sm truncate">{chat.title || 'Untitled Chat'}</span>
                                    </button>
                                  ))}
                                  {savedChats.length === 0 && (
                                    <div className="px-3 py-2 text-xs text-slate-500">No saved chats</div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      }

                      // Design Architecture with dropdown
                      if (isDesignArch && isSidebarExpanded && selectedProjectId) {
                        return (
                          <div key={item.path} className="relative" ref={archDropdownRef}>
                            <button
                              onClick={() => setArchDropdownOpen(!archDropdownOpen)}
                              className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg transition-all duration-200 ${
                                isActive ? "bg-amber-100 text-stone-900 font-medium" : "text-stone-300 hover:bg-amber-900/20 hover:text-amber-100"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <item.icon className={`w-5 h-5 flex-shrink-0 ${isActive ? "text-amber-700" : ""}`} />
                                <span className="text-sm">{item.title}</span>
                              </div>
                              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${archDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {archDropdownOpen && (
                              <div className="mt-1 bg-stone-800 rounded-lg overflow-hidden shadow-lg">
                                <button
                                  onClick={() => {
                                    setArchDropdownOpen(false);
                                    router.push("/enterprise-platform/design-architecture/designer?new=1");
                                  }}
                                  className="w-full flex items-center gap-3 px-3 py-2.5 text-stone-300 hover:bg-amber-900/20 hover:text-amber-100 transition-colors"
                                >
                                  <Plus className="w-4 h-4 text-amber-500" />
                                  <span className="text-sm">Create New</span>
                                </button>
                                {architectures.length > 0 && <div className="border-t border-white/10 my-1" />}
                                <div className="max-h-40 overflow-y-auto">
                                  {architectures.slice(0, 5).map((arch: any) => (
                                    <button
                                      key={arch.id}
                                      onClick={() => {
                                        setArchDropdownOpen(false);
                                        router.push(`/enterprise-platform/design-architecture/designer?load=${arch.id}`);
                                      }}
                                      className="w-full flex items-center gap-3 px-3 py-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                                    >
                                      <FolderOpen className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                      <span className="text-sm truncate">{arch.name}</span>
                                    </button>
                                  ))}
                                  {architectures.length === 0 && (
                                    <div className="px-3 py-2 text-xs text-slate-500">No saved architectures</div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      }

                      // Regular nav item
                      return (
                        <Link
                          key={item.path}
                          href={isDesignArch ? '/enterprise-platform/design-architecture/designer' : item.path}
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
