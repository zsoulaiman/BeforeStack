"use client";
// Enterprise Team Management with Granular Tab Permissions
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Users, UserPlus, Mail, Shield, Crown, Check, X, MoreVertical, Search,
  Eye, Edit3, EyeOff, Trash2, Settings2, Loader2
} from "lucide-react";

// Role types
type Role = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';

// Tab permission types
type TabPermission = 'view' | 'edit' | 'hidden';

// All available tabs in the enterprise platform
const PLATFORM_TABS = [
  { id: 'dashboard', name: 'Dashboard', category: 'Core' },
  { id: 'diana-ai', name: 'Diana AI', category: 'AI' },
  { id: 'meeting-notes', name: 'Meeting Notes', category: 'AI' },
  { id: 'design-architecture', name: 'Design Architecture', category: 'Core' },
  { id: 'presales-cycle', name: 'Presales Cycle', category: 'Sales' },
  { id: 'project-mapping', name: 'Project Mapping', category: 'Projects' },
  { id: 'project-qa', name: 'Project Q&A', category: 'Projects' },
  { id: 'documentation', name: 'Documentation', category: 'Content' },
  { id: 'document-creator', name: 'Document Creator', category: 'Content' },
  { id: 'skus', name: 'SKUs', category: 'Data' },
  { id: 'rfp', name: 'Proposal Preparation', category: 'Sales' },
  { id: 'knowledge-bank', name: 'Knowledge Bank', category: 'Content' },
  { id: 'storage', name: 'Storage', category: 'Data' },
  { id: 'workload', name: 'Workload', category: 'Projects' },
  { id: 'technical-win-analytics', name: 'Tech Win Analytics', category: 'Admin' },
  { id: 'analytics', name: 'Analytics', category: 'Admin' },
  { id: 'team', name: 'Team Management', category: 'Admin' },
  { id: 'support', name: 'Support', category: 'Admin' },
];

// Default permissions by role
const DEFAULT_PERMISSIONS: Record<Role, Record<string, TabPermission>> = {
  OWNER: Object.fromEntries(PLATFORM_TABS.map(t => [t.id, 'edit'])),
  ADMIN: Object.fromEntries(PLATFORM_TABS.map(t => [t.id, 'edit'])),
  EDITOR: Object.fromEntries(PLATFORM_TABS.map(t => [t.id, t.category === 'Admin' ? 'view' : 'edit'])),
  VIEWER: Object.fromEntries(PLATFORM_TABS.map(t => [t.id, t.category === 'Admin' ? 'hidden' : 'view'])),
};

interface TeamMember {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: Role;
  status: 'active' | 'pending';
  avatar?: string;
  job_title?: string;
  department?: string;
  joined_at: string;
  tab_permissions: Record<string, TabPermission>;
}

const SAMPLE_TEAM: TeamMember[] = [
  { id: '1', user_id: 'u1', name: 'John Doe', email: 'john@company.com', role: 'OWNER', status: 'active', job_title: 'CEO', joined_at: '2024-01-15', tab_permissions: DEFAULT_PERMISSIONS.OWNER },
  { id: '2', user_id: 'u2', name: 'Jane Smith', email: 'jane@company.com', role: 'ADMIN', status: 'active', job_title: 'CTO', joined_at: '2024-02-20', tab_permissions: DEFAULT_PERMISSIONS.ADMIN },
  { id: '3', user_id: 'u3', name: 'Mike Johnson', email: 'mike@company.com', role: 'EDITOR', status: 'active', job_title: 'Solution Architect', joined_at: '2024-03-10', tab_permissions: DEFAULT_PERMISSIONS.EDITOR },
  { id: '4', user_id: 'u4', name: 'Sarah Williams', email: 'sarah@company.com', role: 'VIEWER', status: 'pending', joined_at: '2024-12-20', tab_permissions: DEFAULT_PERMISSIONS.VIEWER },
];

export default function EnterpriseTeamPage() {
  const { user: _user } = useAuth();
  const [team, setTeam] = useState<TeamMember[]>(SAMPLE_TEAM);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('VIEWER');
  const [invitePermissions, setInvitePermissions] = useState<Record<string, TabPermission>>(DEFAULT_PERMISSIONS.VIEWER);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  const filteredTeam = team.filter(member => 
    member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    member.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Update permissions when role changes in invite modal
  useEffect(() => {
    setInvitePermissions({ ...DEFAULT_PERMISSIONS[inviteRole] });
  }, [inviteRole]);

  const handleInvite = async () => {
    if (!inviteEmail) return;
    setIsLoading(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const derivedName = inviteName || inviteEmail.split('@')[0] || inviteEmail;

    const newMember: TeamMember = {
      id: Date.now().toString(),
      user_id: `u${Date.now()}`,
      name: derivedName,
      email: inviteEmail,
      role: inviteRole,
      status: 'pending',
      joined_at: new Date().toISOString().slice(0, 10),
      tab_permissions: invitePermissions
    };
    setTeam([...team, newMember]);
    setInviteEmail('');
    setInviteName('');
    setInviteRole('VIEWER');
    setShowInviteModal(false);
    setIsLoading(false);
  };

  const handleUpdatePermissions = async () => {
    if (!selectedMember) return;
    setIsLoading(true);
    
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 500));
    
    setTeam(team.map(m => 
      m.id === selectedMember.id ? selectedMember : m
    ));
    setShowPermissionsModal(false);
    setSelectedMember(null);
    setIsLoading(false);
  };

  const handleRemoveMember = (memberId: string) => {
    if (confirm('Are you sure you want to remove this member?')) {
      setTeam(team.filter(m => m.id !== memberId));
    }
    setOpenDropdownId(null);
  };

  const handleRoleChange = (memberId: string, newRole: Role) => {
    setTeam(team.map(m => 
      m.id === memberId 
        ? { ...m, role: newRole, tab_permissions: DEFAULT_PERMISSIONS[newRole] }
        : m
    ));
    setOpenDropdownId(null);
  };

  const openPermissionsEditor = (member: TeamMember) => {
    setSelectedMember({ ...member });
    setShowPermissionsModal(true);
    setOpenDropdownId(null);
  };

  const updateSelectedMemberPermission = (tabId: string, permission: TabPermission) => {
    if (selectedMember) {
      setSelectedMember({
        ...selectedMember,
        tab_permissions: { ...selectedMember.tab_permissions, [tabId]: permission }
      });
    }
  };

  const getRoleBadge = (role: Role) => {
    switch (role) {
      case 'OWNER':
        return 'bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800 ring-1 ring-amber-200';
      case 'ADMIN':
        return 'bg-gradient-to-r from-purple-50 to-indigo-50 text-purple-800 ring-1 ring-purple-200';
      case 'EDITOR':
        return 'bg-gradient-to-r from-blue-50 to-sky-50 text-blue-800 ring-1 ring-blue-200';
      case 'VIEWER':
        return 'bg-gradient-to-r from-slate-50 to-slate-100 text-slate-700 ring-1 ring-slate-200';
    }
  };

  const getRoleIcon = (role: Role) => {
    switch (role) {
      case 'OWNER': return <Crown className="w-3 h-3" />;
      case 'ADMIN': return <Shield className="w-3 h-3" />;
      case 'EDITOR': return <Edit3 className="w-3 h-3" />;
      case 'VIEWER': return <Eye className="w-3 h-3" />;
    }
  };

  const getPermissionIcon = (permission: TabPermission) => {
    switch (permission) {
      case 'edit': return <Edit3 className="w-4 h-4 text-green-600" />;
      case 'view': return <Eye className="w-4 h-4 text-blue-600" />;
      case 'hidden': return <EyeOff className="w-4 h-4 text-slate-400" />;
    }
  };

  // Group tabs by category for display
  const tabsByCategory = PLATFORM_TABS.reduce((acc, tab) => {
    const key = tab.category;
    const existing = acc[key] || [];
    acc[key] = [...existing, tab];
    return acc;
  }, {} as Record<string, typeof PLATFORM_TABS>);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="rounded-3xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center shadow-sm">
                <Users className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Team Management</h1>
                  <span className="text-xs px-2 py-1 rounded-full bg-purple-50 text-purple-700 ring-1 ring-purple-200 inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" /> Enterprise
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1">
                  Invite people and control exactly what they can see and edit.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-sm hover:from-purple-700 hover:to-indigo-700 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              Invite Member
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Total Members</p>
            <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center">
              <Users className="w-4 h-4 text-slate-700" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{team.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Owners & Admins</p>
            <div className="w-9 h-9 rounded-xl bg-purple-50 ring-1 ring-purple-100 flex items-center justify-center">
              <Shield className="w-4 h-4 text-purple-700" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{team.filter(m => m.role === 'OWNER' || m.role === 'ADMIN').length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Editors</p>
            <div className="w-9 h-9 rounded-xl bg-blue-50 ring-1 ring-blue-100 flex items-center justify-center">
              <Edit3 className="w-4 h-4 text-blue-700" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{team.filter(m => m.role === 'EDITOR').length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-600">Pending Invites</p>
            <div className="w-9 h-9 rounded-xl bg-amber-50 ring-1 ring-amber-100 flex items-center justify-center">
              <Mail className="w-4 h-4 text-amber-700" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{team.filter(m => m.status === 'pending').length}</p>
        </div>
      </div>

      {/* Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or email"
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div className="text-xs text-slate-500">
            {filteredTeam.length} of {team.length} members
          </div>
        </div>
      </div>

      {/* Team List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="grid grid-cols-12 gap-4 text-xs font-semibold tracking-wide text-slate-500">
            <div className="col-span-5">Member</div>
            <div className="col-span-2">Role</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Permissions</div>
            <div className="col-span-1 text-right">Actions</div>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredTeam.map((member) => {
            const editCount = Object.values(member.tab_permissions).filter(p => p === 'edit').length;
            const viewCount = Object.values(member.tab_permissions).filter(p => p === 'view').length;
            const hiddenCount = Object.values(member.tab_permissions).filter(p => p === 'hidden').length;

            return (
              <div key={member.id} className="px-6 py-4 hover:bg-slate-50/60 transition-colors">
                <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-5 min-w-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-white font-semibold shadow-sm">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{member.name}</p>
                          {member.role === 'OWNER' && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200">Primary</span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500 truncate">{member.email}</p>
                        {member.job_title && <p className="text-xs text-slate-400 truncate">{member.job_title}</p>}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${getRoleBadge(member.role)}`}>
                      {getRoleIcon(member.role)}
                      {member.role}
                    </span>
                  </div>

                  <div className="col-span-2">
                    {member.status === 'active' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                        <Mail className="w-3.5 h-3.5" /> Pending
                      </span>
                    )}
                  </div>

                  <div className="col-span-2">
                    <button
                      onClick={() => openPermissionsEditor(member)}
                      className="w-full text-left group"
                    >
                      <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 ring-1 ring-slate-200 group-hover:bg-white group-hover:ring-purple-200 transition-colors">
                        <Settings2 className="w-4 h-4 text-slate-500 group-hover:text-purple-700" />
                        <span className="text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                          {editCount} edit
                        </span>
                        <span className="text-xs text-slate-400">/</span>
                        <span className="text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                          {viewCount} view
                        </span>
                        {hiddenCount > 0 && (
                          <>
                            <span className="text-xs text-slate-400">/</span>
                            <span className="text-xs font-semibold text-slate-600">
                              {hiddenCount} hidden
                            </span>
                          </>
                        )}
                      </div>
                    </button>
                  </div>

                  <div className="col-span-1 flex justify-end relative">
                    <button
                      onClick={() => setOpenDropdownId(openDropdownId === member.id ? null : member.id)}
                      className="p-2 rounded-xl hover:bg-slate-100 transition-colors"
                      aria-label="Open actions"
                    >
                      <MoreVertical className="w-4 h-4 text-slate-500" />
                    </button>
                  
                  {/* Dropdown Menu */}
                  <AnimatePresence>
                    {openDropdownId === member.id && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 z-50 overflow-hidden"
                      >
                        <div className="py-2">
                          <button
                            onClick={() => openPermissionsEditor(member)}
                            className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Settings2 className="w-4 h-4" /> Edit Permissions
                          </button>
                          {member.role !== 'OWNER' && (
                            <>
                              <div className="px-4 pt-2 pb-1 text-xs text-slate-500 font-semibold">Change Role</div>
                              {(['ADMIN', 'EDITOR', 'VIEWER'] as Role[]).filter(r => r !== member.role).map(role => (
                                <button
                                  key={role}
                                  onClick={() => handleRoleChange(member.id, role)}
                                  className="w-full px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                >
                                  {getRoleIcon(role)} Make {role}
                                </button>
                              ))}
                              <div className="border-t border-slate-100 my-2" />
                              <button
                                onClick={() => handleRemoveMember(member.id)}
                                className="w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                              >
                                <Trash2 className="w-4 h-4" /> Remove Member
                              </button>
                            </>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Click outside to close dropdown */}
      {openDropdownId && (
        <div className="fixed inset-0 z-40" onClick={() => setOpenDropdownId(null)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setOpenDropdownId(null); }} />
      )}

      {/* Invite Modal */}
      <AnimatePresence>
        {showInviteModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-purple-600" /> Invite Team Member
                </h2>
                <button onClick={() => setShowInviteModal(false)} className="p-1 hover:bg-slate-100 rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                    <input
                      type="text"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="John Doe"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Email Address *</label>
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="colleague@company.com"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as Role)}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="ADMIN">Admin - Full access to all features</option>
                    <option value="EDITOR">Editor - Can view and edit content</option>
                    <option value="VIEWER">Viewer - Read-only access</option>
                  </select>
                  <p className="text-xs text-slate-500 mt-1">
                    {inviteRole === 'ADMIN' && 'Admins have full access to all features including team management'}
                    {inviteRole === 'EDITOR' && 'Editors can view and edit content but cannot manage team or settings'}
                    {inviteRole === 'VIEWER' && 'Viewers have read-only access and cannot edit any content'}
                  </p>
                </div>
                
                {/* Tab Permissions Preview */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Tab Permissions</label>
                  <div className="bg-slate-50 rounded-lg p-3 max-h-48 overflow-y-auto">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {PLATFORM_TABS.map(tab => (
                        <div key={tab.id} className="flex items-center gap-1">
                          {getPermissionIcon(invitePermissions[tab.id] || 'view')}
                          <span className="truncate">{tab.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">You can customize permissions after inviting</p>
                </div>

                <div className="flex justify-end gap-3 pt-5 border-t border-slate-200">
                  <button onClick={() => setShowInviteModal(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                    Cancel
                  </button>
                  <button 
                    onClick={handleInvite} 
                    disabled={!inviteEmail || isLoading}
                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2"
                  >
                    {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Send Invite
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Permissions Editor Modal */}
      <AnimatePresence>
        {showPermissionsModal && selectedMember && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 w-full max-w-3xl mx-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-semibold flex items-center gap-2">
                    <Settings2 className="w-5 h-5 text-purple-600" /> Edit Permissions
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    {selectedMember.name} ({selectedMember.email})
                  </p>
                </div>
                <button onClick={() => setShowPermissionsModal(false)} className="p-1 hover:bg-slate-100 rounded">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Permission Legend */}
              <div className="flex items-center gap-6 mb-4 text-sm">
                <span className="flex items-center gap-1"><Edit3 className="w-4 h-4 text-green-600" /> Edit - Can view and modify</span>
                <span className="flex items-center gap-1"><Eye className="w-4 h-4 text-blue-600" /> View - Read-only access</span>
                <span className="flex items-center gap-1"><EyeOff className="w-4 h-4 text-slate-400" /> Hidden - Cannot see tab</span>
              </div>

              {/* Permissions by Category */}
              <div className="space-y-6">
                {Object.entries(tabsByCategory).map(([category, tabs]) => (
                  <div key={category}>
                    <h3 className="text-sm font-semibold text-slate-700 mb-3">{category}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {tabs.map(tab => (
                        <div key={tab.id} className="flex items-center justify-between gap-3 p-4 bg-slate-50 rounded-2xl ring-1 ring-slate-200">
                          <div className="min-w-0">
                            <span className="text-sm font-semibold text-slate-800 truncate block">{tab.name}</span>
                            <span className="text-xs text-slate-500">{selectedMember.tab_permissions[tab.id]?.toUpperCase()}</span>
                          </div>
                          <div className="inline-flex items-center gap-1 rounded-xl bg-white ring-1 ring-slate-200 p-1">
                            <button
                              onClick={() => updateSelectedMemberPermission(tab.id, 'edit')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${selectedMember.tab_permissions[tab.id] === 'edit' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'text-slate-500 hover:bg-slate-100'}`}
                              title="Can Edit"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              onClick={() => updateSelectedMemberPermission(tab.id, 'view')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${selectedMember.tab_permissions[tab.id] === 'view' ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200' : 'text-slate-500 hover:bg-slate-100'}`}
                              title="View Only"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                            <button
                              onClick={() => updateSelectedMemberPermission(tab.id, 'hidden')}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${selectedMember.tab_permissions[tab.id] === 'hidden' ? 'bg-slate-100 text-slate-700 ring-1 ring-slate-200' : 'text-slate-500 hover:bg-slate-100'}`}
                              title="Hidden"
                            >
                              <EyeOff className="w-3.5 h-3.5" /> Hide
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-6 mt-6 border-t border-slate-200">
                <button onClick={() => setShowPermissionsModal(false)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button 
                  onClick={handleUpdatePermissions}
                  disabled={isLoading}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2"
                >
                  {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Permissions
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
