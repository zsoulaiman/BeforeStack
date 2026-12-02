"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, AuthProvider } from "@/app/context/AuthContext";
import { DianaProvider } from "@/app/context/DianaContext";
import { useDesignerArchitectures } from "@/hooks/useDesignerArchitectures";
import VoiceChatBubble from "@/components/VoiceChatBubble";
import GlobalSearch from "@/components/Common/GlobalSearch";
import NotificationBell from "@/components/Common/NotificationBell";
import { 
  LayoutDashboard, 
  Bot, 
  PenTool, 
  LogOut, 
  User,
  Users,
  ChevronLeft,
  ChevronRight,
  Search,
  ChevronDown,
  Plus,
  FolderOpen,
  MessageSquare,
  FileText,
  Map,
  Building2,
  BookOpen,
  Zap,
  Library,
  Settings,
  Link2,
  MoreHorizontal,
  Trash2,
  Pencil,
  X,
  HardDrive,
  Package,
  ClipboardList,
  FilePlus,
  Video,
  FileSearch,
  Home,
  ClipboardCheck,
  UserCheck
} from "lucide-react";

import { inter, poppins, spaceGrotesk } from "@/app/fonts";
import "../globals.css";

// Sidebar sections with grouped navigation items
const sidebarSections = [
  {
    id: 'projects',
    title: 'Projects',
    icon: Building2,
    items: [
      { title: "Organizations", icon: Building2, path: "/platform", requiresProject: false },
      { title: "Dashboard", icon: LayoutDashboard, path: "/platform/dashboard", requiresProject: true },
      { title: "Diana AI", icon: Bot, path: "/platform/presales-bot", requiresProject: true },
    ],
  },
  {
    id: 'analysis',
    title: 'Analysis & Design',
    icon: PenTool,
    items: [
      { title: "Design Architecture", icon: PenTool, path: "/platform/design-architecture", requiresProject: true },
      { title: "Presales Cycle", icon: FileText, path: "/platform/presales-cycle", requiresProject: true },
      { title: "Project Mapping", icon: Map, path: "/platform/project-mapping", requiresProject: true },
      { title: "Project Q&A", icon: MessageSquare, path: "/platform/qa", requiresProject: true },
    ],
  },
  {
    id: 'tools',
    title: 'Tools & Documents',
    icon: FileText,
    items: [
      { title: "Documentation", icon: BookOpen, path: "/platform/documentation", requiresProject: true },
      { title: "Proposal Preparation", icon: ClipboardList, path: "/platform/rfp", requiresProject: true },
      { title: "Proposal Fill", icon: FileText, path: "/platform/proposal-fill", requiresProject: false },
      { title: "RFP Analysis", icon: FileSearch, path: "/platform/rfp-analysis", requiresProject: true },
      { title: "Document Creator", icon: FilePlus, path: "/platform/document-creator", requiresProject: true },
      { title: "Meeting Notes", icon: Video, path: "/platform/meeting-notes", requiresProject: true },
    ],
  },
  {
    id: 'resources',
    title: 'Resources',
    icon: Library,
    items: [
      { title: "SKUs", icon: Package, path: "/platform/skus", requiresProject: true },
      { title: "Knowledge Bank", icon: Library, path: "/platform/knowledge-bank", requiresProject: true },
      { title: "Storage", icon: HardDrive, path: "/platform/storage", requiresProject: true },
    ],
  },
  {
    id: 'team',
    title: 'Team & Activities',
    icon: Users,
    items: [
      { title: "Team Members", icon: Users, path: "/platform/team", requiresProject: false },
      { title: "Presales Log", icon: ClipboardCheck, path: "/platform/presales-log", requiresProject: false },
      { title: "Team Dashboard", icon: UserCheck, path: "/platform/team-dashboard", requiresProject: false, managerOnly: true },
    ],
  },
  {
    id: 'settings',
    title: 'System',
    icon: Settings,
    items: [
      { title: "Integrations", icon: Link2, path: "/platform/integrations", requiresProject: true },
      { title: "Settings", icon: Settings, path: "/platform/settings", requiresProject: true },
    ],
  },
];

// Flat list for breadcrumb lookup
const allSidebarItems = sidebarSections.flatMap(s => s.items);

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
  const [archDropdownOpen, setArchDropdownOpen] = useState(false);
  const [presalesDropdownOpen, setPresalesDropdownOpen] = useState(false);
  const [savedChats, setSavedChats] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [hasServiceAccount, setHasServiceAccount] = useState(false);
  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);
  const [tenantOrgs, setTenantOrgs] = useState<{id: number; name: string; project_count?: number}[]>([]);
  const [tenantProjects, setTenantProjects] = useState<{id: number; name: string; organization_id: number; organization_name?: string}[]>([]);
  const archDropdownRef = useRef<HTMLDivElement>(null);
  const presalesDropdownRef = useRef<HTMLDivElement>(null);
  
  // Context menu and rename dialog state - MUST be before conditional returns
  const [contextMenu, setContextMenu] = useState<{
    type: 'architecture' | 'chat';
    id: string | number;
    name: string;
    x: number;
    y: number;
  } | null>(null);
  const [renameDialog, setRenameDialog] = useState<{
    type: 'architecture' | 'chat';
    id: string | number;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  
  // Fetch saved architectures - MUST be before conditional returns (scoped by project)
  const { architectures, fetchArchitectures } = useDesignerArchitectures(
    user?.email || null,
    selectedProjectId,
    'custom_platform'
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
        router.replace('/platform');
        return;
      }

      // Redirect to Organizations if no project selected and page requires one
      if (!projectId) {
        setSavedChats([]);
        setHasServiceAccount(false);
        // Check if current page requires a project
        const currentItem = allSidebarItems.find(i => pathname === i.path || pathname?.startsWith(i.path + '/'));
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

  // Fetch saved chats for presales bot - filtered by project and platform
  const fetchSavedChats = async () => {
    if (!user?.email || !selectedProjectId) {
      setSavedChats([]);
      return;
    }
    try {
      const res = await fetch(`/api/chat/sessions?user_email=${encodeURIComponent(user.email)}&project_id=${selectedProjectId}&platform=custom_platform`);
      if (res.ok) {
        const data = await res.json();
        setSavedChats(data.slice(0, 5)); // Show last 5 chats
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
  
  // Listen for new chat creation events to refresh the sidebar
  useEffect(() => {
    const handleChatCreated = () => {
      console.log('📝 New chat created, refreshing sidebar...');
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

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedInArch = archDropdownRef.current?.contains(target);
      const clickedInPresales = presalesDropdownRef.current?.contains(target);
      
      // Only close if clicking completely outside all dropdowns
      if (!clickedInArch && !clickedInPresales) {
        setArchDropdownOpen(false);
        setPresalesDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close context menu when clicking outside
  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    if (contextMenu) {
      document.addEventListener('click', handleClick);
      return () => document.removeEventListener('click', handleClick);
    }
    return;
  }, [contextMenu]);
  
  // Show loading spinner while checking auth
  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500"></div>
      </div>
    );
  }
  
  // Hide sidebar for designer page - it has its own full-screen layout
  const isDesignerPage = pathname === '/design-architecture/designer';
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
      const item = section.items.find(i => pathname === i.path || pathname?.startsWith(i.path + '/'));
      if (item) return { section, item };
    }
    return null;
  };
  const currentNav = getCurrentSection();

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  // Handle right-click context menu
  const handleContextMenu = (e: React.MouseEvent, type: 'architecture' | 'chat', id: string | number, name: string) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ type, id, name, x: e.clientX, y: e.clientY });
  };

  // Delete architecture
  const handleDeleteArchitecture = async (archId: number) => {
    if (!user?.email) return;
    if (!confirm('Are you sure you want to delete this architecture?')) return;
    
    try {
      const res = await fetch(`/api/designer/architectures/${archId}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchArchitectures();
      }
    } catch (err) {
      console.error('Failed to delete architecture:', err);
    }
    setContextMenu(null);
  };

  // Delete chat
  const handleDeleteChat = async (sessionId: string) => {
    if (!user?.email) return;
    if (!confirm('Are you sure you want to delete this conversation?')) return;
    
    try {
      const API_BASE = typeof window !== 'undefined' && window.location.port === '3000' 
        ? 'http://localhost:8000' : '';
      const res = await fetch(`${API_BASE}/api/chat/sessions/${sessionId}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        fetchSavedChats();
      }
    } catch (err) {
      console.error('Failed to delete chat:', err);
    }
    setContextMenu(null);
  };

  // Rename architecture
  const handleRenameArchitecture = async () => {
    if (!renameDialog || !user?.email || !renameValue.trim()) return;
    
    try {
      const res = await fetch(`/api/designer/architectures/${renameDialog.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: renameValue.trim(), user_email: user.email }),
      });
      if (res.ok) {
        fetchArchitectures();
      }
    } catch (err) {
      console.error('Failed to rename architecture:', err);
    }
    setRenameDialog(null);
    setRenameValue('');
  };

  // Rename chat
  const handleRenameChat = async () => {
    if (!renameDialog || !user?.email || !renameValue.trim()) return;
    
    try {
      const API_BASE = typeof window !== 'undefined' && window.location.port === '3000' 
        ? 'http://localhost:8000' : '';
      const res = await fetch(`${API_BASE}/api/chat/sessions/${renameDialog.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: renameValue.trim(), user_email: user.email }),
      });
      if (res.ok) {
        fetchSavedChats();
      }
    } catch (err) {
      console.error('Failed to rename chat:', err);
    }
    setRenameDialog(null);
    setRenameValue('');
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
          <Link href="/platform" className="flex items-center gap-3">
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
                <span className="block text-xs text-amber-700">Presales Platform</span>
              </div>
            )}
          </Link>
          <button
            onClick={() => {
              setSidebarCollapsed(prev => {
                const next = !prev;
                localStorage.setItem('sidebar-collapsed', String(next));
                return next;
              });
            }}
            className="p-1.5 hover:bg-white/10 rounded-lg transition-all duration-200 group"
            title={sidebarCollapsed ? 'Expand sidebar (⌘B)' : 'Collapse sidebar (⌘B)'}
          >
            <ChevronLeft className={`w-4 h-4 transition-transform duration-300 ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Navigation - Collapsible Sections */}
        <nav className={`flex-1 overflow-y-auto py-2 ${isSidebarExpanded ? 'px-3' : 'px-2'}`}>
          {sidebarSections.map((section) => {
            const isSectionCollapsed = collapsedSections.has(section.id);
            const hasActiveItem = section.items.some(item => 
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
                    {section.items.map((item) => {
                      // Hide manager-only items from non-managers
                      if ((item as any).managerOnly && !isManagerOrAbove) return null;

                      const isProjects = item.path === "/platform";
                      const isActive = isProjects 
                        ? pathname === item.path 
                        : (pathname === item.path || pathname?.startsWith(item.path + '/') || pathname?.startsWith(item.path + '?'));
                      const isDesignArch = item.path === "/platform/design-architecture";
                      const isPresalesBot = item.path === "/platform/presales-bot";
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
                                <button onClick={() => { setPresalesDropdownOpen(false); router.push('/presales-bot?new=true'); }}
                                  className="w-full flex items-center gap-3 px-3 py-2.5 text-stone-300 hover:bg-amber-900/20 hover:text-amber-100 transition-colors">
                                  <Plus className="w-4 h-4 text-amber-500" /><span className="text-sm">New Chat</span>
                                </button>
                                {savedChats.length > 0 && <div className="border-t border-white/10 my-1" />}
                                <div className="max-h-40 overflow-y-auto">
                                  {savedChats.map((chat) => (
                                    <div key={chat.session_id} className="group flex items-center gap-2 px-3 py-2 text-slate-300 hover:bg-white/10"
                                      onContextMenu={(e) => handleContextMenu(e, 'chat', chat.session_id, chat.title || 'Untitled Chat')}>
                                      <button onClick={() => { setPresalesDropdownOpen(false); router.push(`/presales-bot?session=${chat.session_id}`); }}
                                        className="flex-1 flex items-center gap-3 min-w-0">
                                        <MessageSquare className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                        <span className="text-sm truncate">{chat.title || 'Untitled Chat'}</span>
                                      </button>
                                      <button onClick={(e) => { e.stopPropagation(); handleContextMenu(e, 'chat', chat.session_id, chat.title || 'Untitled Chat'); }}
                                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/20 rounded"><MoreHorizontal className="w-4 h-4" /></button>
                                    </div>
                                  ))}
                                  {savedChats.length === 0 && <div className="px-3 py-2 text-xs text-slate-500">No saved chats</div>}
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
                                <button onClick={() => { setArchDropdownOpen(false); router.push("/design-architecture/designer?new=1"); }}
                                  className="w-full flex items-center gap-3 px-3 py-2.5 text-stone-300 hover:bg-amber-900/20 hover:text-amber-100 transition-colors">
                                  <Plus className="w-4 h-4 text-amber-500" /><span className="text-sm">Create New</span>
                                </button>
                                {architectures.length > 0 && <div className="border-t border-white/10 my-1" />}
                                <div className="max-h-40 overflow-y-auto">
                                  {architectures.slice(0, 5).map((arch) => (
                                    <div key={arch.id} className="group flex items-center gap-2 px-3 py-2 text-slate-300 hover:bg-white/10"
                                      onContextMenu={(e) => handleContextMenu(e, 'architecture', arch.id, arch.name)}>
                                      <button onClick={() => { setArchDropdownOpen(false); router.push(`/design-architecture/designer?load=${arch.id}`); }}
                                        className="flex-1 flex items-center gap-3 min-w-0">
                                        <FolderOpen className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                        <span className="text-sm truncate">{arch.name}</span>
                                      </button>
                                      <button onClick={(e) => { e.stopPropagation(); handleContextMenu(e, 'architecture', arch.id, arch.name); }}
                                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/20 rounded"><MoreHorizontal className="w-4 h-4" /></button>
                                    </div>
                                  ))}
                                  {architectures.length === 0 && <div className="px-3 py-2 text-xs text-slate-500">No saved architectures</div>}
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
                          href={isDesignArch ? '/design-architecture/designer' : item.path}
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
                {currentNav?.item.title || allSidebarItems.find(item => item.path === pathname)?.title || "Dashboard"}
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

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-[100] bg-stone-800 rounded-xl shadow-xl border border-stone-700 py-1 min-w-[160px] animate-in fade-in zoom-in-95 duration-100"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2 border-b border-stone-700">
            <p className="text-xs text-stone-400 truncate">{contextMenu.name}</p>
          </div>
          <button
            onClick={() => {
              setRenameDialog({ type: contextMenu.type, id: contextMenu.id, name: contextMenu.name });
              setRenameValue(contextMenu.name);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-stone-200 hover:bg-stone-700 transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Rename
          </button>
          <button
            onClick={() => {
              if (contextMenu.type === 'architecture') {
                handleDeleteArchitecture(contextMenu.id as number);
              } else {
                handleDeleteChat(contextMenu.id as string);
              }
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      )}

      {/* Rename Dialog */}
      {renameDialog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">
                Rename {renameDialog.type === 'architecture' ? 'Architecture' : 'Conversation'}
              </h3>
              <button
                onClick={() => {
                  setRenameDialog(null);
                  setRenameValue('');
                }}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="p-6">
              <input
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (renameDialog.type === 'architecture') {
                      handleRenameArchitecture();
                    } else {
                      handleRenameChat();
                    }
                  }
                }}
                className="w-full px-4 py-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent text-slate-900"
                placeholder="Enter new name..."
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
              <button
                onClick={() => {
                  setRenameDialog(null);
                  setRenameValue('');
                }}
                className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (renameDialog.type === 'architecture') {
                    handleRenameArchitecture();
                  } else {
                    handleRenameChat();
                  }
                }}
                disabled={!renameValue.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-amber-500 hover:bg-amber-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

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
        <title>PiSales - Presales Platform</title>
        <meta name="description" content="PiSales - Professional Presales Management Platform" />
        <link rel="icon" href="/logo-mistio.svg" type="image/svg+xml" />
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
