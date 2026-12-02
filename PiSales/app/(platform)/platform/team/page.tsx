"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { useAuth } from "@/app/context/AuthContext";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users, UserPlus, Shield, Mail, Loader2, X, Save, Trash2,
  ChevronDown, Search, Clock, Edit3, CheckCircle, Building2
} from "lucide-react";

interface TeamMember {
  membership_id: number;
  user_id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  joined_at: string;
  last_active_at: string | null;
  job_title: string | null;
  department: string | null;
  activity_count: number;
  total_hours: number;
  profile_picture: string | null;
}

const ROLE_OPTIONS = [
  { value: 'owner', label: 'Owner', desc: 'Full access to everything', color: 'bg-amber-100 text-amber-800' },
  { value: 'admin', label: 'Admin', desc: 'Manage team and settings', color: 'bg-red-100 text-red-700' },
  { value: 'manager', label: 'Manager', desc: 'View team activities, manage projects', color: 'bg-purple-100 text-purple-700' },
  { value: 'member', label: 'Member', desc: 'Log activities, work on projects', color: 'bg-blue-100 text-blue-700' },
  { value: 'viewer', label: 'Viewer', desc: 'View-only access', color: 'bg-gray-100 text-gray-600' },
];

export default function TeamPage() {
  const { user, currentTenantId, isManagerOrAbove, currentRole } = useAuth();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [callerRole, setCallerRole] = useState('');

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteJobTitle, setInviteJobTitle] = useState('');
  const [inviteDepartment, setInviteDepartment] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');

  // Edit member state
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editDepartment, setEditDepartment] = useState('');

  const fetchMembers = useCallback(async () => {
    if (!user?.email || !currentTenantId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/team/members?tenant_id=${encodeURIComponent(currentTenantId)}&user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
        setCallerRole(data.caller_role || '');
      }
    } catch (e) {
      console.error('Failed to fetch team:', e);
    } finally {
      setIsLoading(false);
    }
  }, [user?.email, currentTenantId]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  const handleInvite = async () => {
    if (!inviteEmail || !user?.email || !currentTenantId) return;
    setIsInviting(true);
    setInviteError('');
    setInviteSuccess('');
    try {
      const res = await fetch('/api/team/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: currentTenantId,
          email: inviteEmail,
          name: inviteName || undefined,
          role: inviteRole,
          invited_by: user.email,
          job_title: inviteJobTitle || undefined,
          department: inviteDepartment || undefined,
        }),
      });
      if (res.ok) {
        setInviteSuccess(`${inviteEmail} has been added to the team!`);
        setInviteEmail('');
        setInviteName('');
        setInviteRole('member');
        setInviteJobTitle('');
        setInviteDepartment('');
        fetchMembers();
        setTimeout(() => { setShowInvite(false); setInviteSuccess(''); }, 2000);
      } else {
        const data = await res.json();
        setInviteError(data.error || 'Failed to invite');
      }
    } catch (e) {
      setInviteError('Network error');
    } finally {
      setIsInviting(false);
    }
  };

  const handleUpdateMember = async () => {
    if (!editingMember || !user?.email || !currentTenantId) return;
    try {
      const res = await fetch('/api/team/members', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: currentTenantId,
          membership_id: editingMember.membership_id,
          user_email: user.email,
          role: editRole || undefined,
          job_title: editJobTitle,
          department: editDepartment,
        }),
      });
      if (res.ok) {
        setEditingMember(null);
        fetchMembers();
      }
    } catch {}
  };

  const handleRemoveMember = async (membershipId: number, memberName: string) => {
    if (!confirm(`Remove ${memberName} from the team?`)) return;
    try {
      await fetch(`/api/team/members?tenant_id=${encodeURIComponent(currentTenantId!)}&membership_id=${membershipId}&user_email=${encodeURIComponent(user!.email)}`, { method: 'DELETE' });
      fetchMembers();
    } catch {}
  };

  const filteredMembers = members.filter(m =>
    !searchQuery || m.name?.toLowerCase().includes(searchQuery.toLowerCase()) || m.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getRoleConfig = (role: string) => ROLE_OPTIONS.find(r => r.value === role) || ROLE_OPTIONS[3];

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            Team Management
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {members.length} team member{members.length !== 1 ? 's' : ''} in your organization
          </p>
        </div>
        {isManagerOrAbove && (
          <button
            onClick={() => { setShowInvite(true); setInviteError(''); setInviteSuccess(''); }}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium text-sm shadow-sm"
          >
            <UserPlus className="w-4 h-4" /> Add Member
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Search by name or email..."
          className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Invite Modal */}
      <AnimatePresence>
        {showInvite && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowInvite(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-lg"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-500" /> Add Team Member
                </h2>
                <button onClick={() => setShowInvite(false)} className="p-1.5 hover:bg-gray-100 rounded-lg">
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={e => setInviteEmail(e.target.value)}
                    placeholder="member@company.com"
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={e => setInviteName(e.target.value)}
                    placeholder="Full name"
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
                    <input
                      type="text"
                      value={inviteJobTitle}
                      onChange={e => setInviteJobTitle(e.target.value)}
                      placeholder="e.g., Presales Engineer"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={inviteDepartment}
                      onChange={e => setInviteDepartment(e.target.value)}
                      placeholder="e.g., Sales Engineering"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Role</label>
                  <div className="space-y-2">
                    {ROLE_OPTIONS.filter(r => r.value !== 'owner').map(role => (
                      <button
                        key={role.value}
                        onClick={() => setInviteRole(role.value)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border transition-all text-left ${
                          inviteRole === role.value
                            ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <Shield className={`w-4 h-4 ${inviteRole === role.value ? 'text-blue-600' : 'text-gray-400'}`} />
                        <div>
                          <p className="text-sm font-medium text-gray-900">{role.label}</p>
                          <p className="text-xs text-gray-500">{role.desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
                {inviteError && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">{inviteError}</p>}
                {inviteSuccess && <p className="text-sm text-green-600 bg-green-50 p-3 rounded-lg flex items-center gap-2"><CheckCircle className="w-4 h-4" />{inviteSuccess}</p>}
              </div>
              <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
                <button onClick={() => setShowInvite(false)} className="px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
                <button
                  onClick={handleInvite}
                  disabled={!inviteEmail || isInviting}
                  className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm font-medium"
                >
                  {isInviting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  Add Member
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Member Modal */}
      <AnimatePresence>
        {editingMember && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setEditingMember(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-gray-100">
                <h2 className="text-lg font-semibold text-gray-900">Edit {editingMember.name || editingMember.email}</h2>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                  <select
                    value={editRole}
                    onChange={e => setEditRole(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500"
                  >
                    {ROLE_OPTIONS.filter(r => r.value !== 'owner').map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Job Title</label>
                  <input type="text" value={editJobTitle} onChange={e => setEditJobTitle(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                  <input type="text" value={editDepartment} onChange={e => setEditDepartment(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>
              <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
                <button onClick={() => setEditingMember(null)} className="px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
                <button onClick={handleUpdateMember} className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium">
                  <Save className="w-4 h-4" /> Save
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Members List */}
      {isLoading ? (
        <div className="text-center py-16">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-3" />
          <p className="text-sm text-gray-500">Loading team...</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredMembers.map(m => {
            const roleConfig = getRoleConfig(m.role);
            return (
              <div key={m.membership_id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4 hover:shadow-md transition-all group">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-400 to-indigo-500 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 overflow-hidden">
                  {m.profile_picture ? (
                    <Image src={m.profile_picture} alt="" width={48} height={48} unoptimized className="w-12 h-12 rounded-full object-cover" />
                  ) : (
                    <span>{(m.name || m.email)[0]?.toUpperCase()}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-gray-900 text-sm truncate">{m.name || m.email}</h4>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${roleConfig.color}`}>
                      {m.role}
                    </span>
                    {m.email === user?.email && (
                      <span className="px-2 py-0.5 bg-green-50 text-green-600 rounded-full text-[10px] font-semibold">You</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 truncate">{m.email}</p>
                  {(m.job_title || m.department) && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      {m.job_title}{m.job_title && m.department ? ' · ' : ''}{m.department}
                    </p>
                  )}
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-sm font-bold text-gray-900">{m.activity_count} activities</p>
                  <p className="text-xs text-gray-500">{Number(m.total_hours).toFixed(0)}h logged</p>
                </div>
                <div className="text-xs text-gray-400 flex-shrink-0 min-w-[80px] text-right">
                  <p>{m.joined_at ? `Joined ${new Date(m.joined_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}` : ''}</p>
                </div>
                {/* Actions (manager+ only, not self) */}
                {isManagerOrAbove && m.email !== user?.email && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                    <button
                      onClick={() => {
                        setEditingMember(m);
                        setEditRole(m.role);
                        setEditJobTitle(m.job_title || '');
                        setEditDepartment(m.department || '');
                      }}
                      className="p-1.5 hover:bg-gray-100 rounded-lg"
                      title="Edit"
                    >
                      <Edit3 className="w-4 h-4 text-gray-500" />
                    </button>
                    {m.role !== 'owner' && (
                      <button
                        onClick={() => handleRemoveMember(m.membership_id, m.name || m.email)}
                        className="p-1.5 hover:bg-red-50 rounded-lg"
                        title="Remove"
                      >
                        <Trash2 className="w-4 h-4 text-red-400" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {filteredMembers.length === 0 && !isLoading && (
            <div className="text-center py-16 bg-white rounded-xl border border-gray-200">
              <Users className="w-12 h-12 mx-auto text-gray-300 mb-3" />
              <h3 className="text-lg font-medium text-gray-900 mb-1">No team members</h3>
              <p className="text-sm text-gray-500 mb-4">Invite your team to start collaborating</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
