"use client";

import { useState, useEffect, Suspense, useRef } from "react";
import Image from "next/image";
import { useAuth } from "@/app/context/AuthContext";
import { useSearchParams } from "next/navigation";
import { 
  Settings, 
  User, 
  CreditCard, 
  Building2, 
  ChevronDown,
  FolderOpen,
  Shield,
  Check,
  RefreshCw,
  Camera,
  Phone,
  MapPin,
  Briefcase,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Moon,
  Sun
} from "lucide-react";
import LoadingSpinner from "@/components/Common/LoadingSpinner";

// Always use relative URLs - nginx proxies to backend
const API_BASE_URL = '';

interface Organization {
  id: number;
  name: string;
  description?: string;
  logo_url?: string;
  created_at: string;
}

interface Project {
  id: number;
  name: string;
  client_name: string;
  architects: string;
  organization_id: number;
  created_at: string;
}

interface Architect {
  email: string;
  name?: string;
  role?: string;
}

function SettingsPageContent() {
  const { user, updateUser } = useAuth();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profile';
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [activeTab, setActiveTab] = useState(initialTab);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [expandedOrgs, setExpandedOrgs] = useState<Set<number>>(new Set());
  const [expandedProjects, setExpandedProjects] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  
  // Profile form state
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    role: '',
    profile_picture_url: ''
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  // Billing state - real subscription data, no placeholders
  const [billing, setBilling] = useState<{
    plan_type: string;
    status: string;
    monthly_amount: number;
    renews_at: string | null;
    ends_at: string | null;
  } | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);

  useEffect(() => {
    if (activeTab !== 'billing') return;
    setBillingLoading(true);
    fetch('/api/payments/subscription')
      .then(res => (res.ok ? res.json() : { subscription: null }))
      .then(data => setBilling(data.subscription || null))
      .catch(() => setBilling(null))
      .finally(() => setBillingLoading(false));
  }, [activeTab]);
  
  // Password form state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  useEffect(() => {
    // Load dark mode preference
    const savedDarkMode = localStorage.getItem('darkMode') === 'true';
    setDarkMode(savedDarkMode);
    if (savedDarkMode) {
      document.documentElement.classList.add('dark');
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadUserProfile();
      loadOrganizationsAndProjects();
    }
  }, [user]);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab) setActiveTab(tab);
  }, [searchParams]);

  const loadUserProfile = async () => {
    if (!user?.email) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/profile?email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const profile = await res.json();
        setProfileForm({
          name: profile.name || '',
          email: profile.email || '',
          phone: profile.phone || '',
          address: profile.address || '',
          role: profile.role || '',
          profile_picture_url: profile.profile_picture_url || ''
        });
      } else {
        // Fallback to user object
        setProfileForm({
          name: user.name || '',
          email: user.email || '',
          phone: '',
          address: '',
          role: '',
          profile_picture_url: ''
        });
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
      setProfileForm({
        name: user.name || '',
        email: user.email || '',
        phone: '',
        address: '',
        role: '',
        profile_picture_url: ''
      });
    }
  };

  const loadOrganizationsAndProjects = async () => {
    if (!user?.email) return;
    setIsLoading(true);
    try {
      const orgsRes = await fetch(`/api/organizations?user_email=${encodeURIComponent(user.email)}`);
      if (orgsRes.ok) {
        const orgsData = await orgsRes.json();
        setOrganizations(orgsData);
      }

      const projectsRes = await fetch(`/api/projects?user_email=${encodeURIComponent(user.email)}`);
      if (projectsRes.ok) {
        const projectsData = await projectsRes.json();
        setProjects(projectsData);
      }
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProfilePictureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.email) return;
    
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      // Upload to GCS via profile-picture endpoint
      const res = await fetch(`/api/upload/profile-picture?user_email=${encodeURIComponent(user.email)}`, {
        method: 'POST',
        body: formData
      });
      
      if (res.ok) {
        const data = await res.json();
        setProfileForm(prev => ({ ...prev, profile_picture_url: data.url }));
        setProfileMessage({ type: 'success', text: 'Profile picture uploaded!' });
      } else {
        const error = await res.json();
        setProfileMessage({ type: 'error', text: error.error || 'Failed to upload picture' });
      }
    } catch (err) {
      console.error('Failed to upload picture:', err);
      setProfileMessage({ type: 'error', text: 'Failed to upload picture' });
    }
  };

  const handleSaveProfile = async () => {
    if (!user?.email) return;
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          name: profileForm.name,
          phone: profileForm.phone,
          address: profileForm.address,
          role: profileForm.role,
          profile_picture_url: profileForm.profile_picture_url
        })
      });
      if (res.ok) {
        // Update the AuthContext user state directly
        updateUser({
          name: profileForm.name,
          phone: profileForm.phone,
          profile_picture_url: profileForm.profile_picture_url
        });
        setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
      } else {
        setProfileMessage({ type: 'error', text: 'Failed to update profile' });
      }
    } catch (err) {
      console.error('Failed to update profile:', err);
      setProfileMessage({ type: 'error', text: 'Failed to update profile' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!user?.email) return;
    setPasswordMessage(null);
    
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'New passwords do not match' });
      return;
    }
    
    if (passwordForm.newPassword.length < 6) {
      setPasswordMessage({ type: 'error', text: 'Password must be at least 6 characters' });
      return;
    }
    
    setSavingPassword(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/profile/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          current_password: passwordForm.currentPassword,
          new_password: passwordForm.newPassword
        })
      });
      
      if (res.ok) {
        setPasswordMessage({ type: 'success', text: 'Password changed successfully!' });
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      } else {
        const error = await res.json();
        setPasswordMessage({ type: 'error', text: error.detail || 'Failed to change password' });
      }
    } catch (err) {
      console.error('Failed to change password:', err);
      setPasswordMessage({ type: 'error', text: 'Failed to change password' });
    } finally {
      setSavingPassword(false);
    }
  };

  const toggleDarkMode = () => {
    const newValue = !darkMode;
    setDarkMode(newValue);
    localStorage.setItem('darkMode', String(newValue));
    if (newValue) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const toggleOrg = (orgId: number) => {
    const newExpanded = new Set(expandedOrgs);
    if (newExpanded.has(orgId)) {
      newExpanded.delete(orgId);
    } else {
      newExpanded.add(orgId);
    }
    setExpandedOrgs(newExpanded);
  };

  const toggleProject = (projectId: number) => {
    const newExpanded = new Set(expandedProjects);
    if (newExpanded.has(projectId)) {
      newExpanded.delete(projectId);
    } else {
      newExpanded.add(projectId);
    }
    setExpandedProjects(newExpanded);
  };

  const getProjectArchitects = (project: Project): Architect[] => {
    try {
      if (!project.architects) return [];
      const parsed = JSON.parse(project.architects);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const getProjectsForOrg = (orgId: number) => {
    return projects.filter(p => p.organization_id === orgId);
  };

  const tabs = [
    { id: 'profile', label: 'Edit Profile', icon: User },
    { id: 'billing', label: 'Billing', icon: CreditCard },
    { id: 'space', label: 'Space', icon: Building2 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Account Settings</h1>
        <p className="text-slate-500 mt-1">Manage your profile, billing, and workspace</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab.id 
                ? 'bg-white text-slate-900 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        {/* Profile Tab */}
        {activeTab === 'profile' && (
          <div className="space-y-8">
            {/* Profile Picture Section */}
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Profile Picture</h2>
              <div className="flex items-center gap-6">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#6A5ACD] to-[#5a4abd] flex items-center justify-center overflow-hidden">
                    {profileForm.profile_picture_url ? (
                      <Image src={profileForm.profile_picture_url} alt="Profile" width={96} height={96} unoptimized className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-3xl font-bold text-white">{profileForm.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                    )}
                  </div>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-8 h-8 bg-white border border-slate-200 rounded-full flex items-center justify-center shadow-sm hover:bg-slate-50"
                  >
                    <Camera className="w-4 h-4 text-slate-600" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleProfilePictureUpload}
                    className="hidden"
                  />
                </div>
                <div>
                  <p className="text-sm text-slate-600">Upload a new profile picture</p>
                  <p className="text-xs text-slate-400">JPG, PNG or GIF. Max 5MB.</p>
                </div>
              </div>
            </div>

            {/* Personal Information */}
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Personal Information</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    <User className="w-4 h-4 inline mr-1" />Full Name
                  </label>
                  <input
                    type="text"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={profileForm.email}
                    disabled
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    <Phone className="w-4 h-4 inline mr-1" />Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    <Briefcase className="w-4 h-4 inline mr-1" />Role / Job Title
                  </label>
                  <input
                    type="text"
                    value={profileForm.role}
                    onChange={(e) => setProfileForm({ ...profileForm, role: e.target.value })}
                    placeholder="e.g. Solutions Architect"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    <MapPin className="w-4 h-4 inline mr-1" />Address
                  </label>
                  <input
                    type="text"
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    placeholder="City, Country"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                  />
                </div>
              </div>
              
              {profileMessage && (
                <div className={`mt-4 p-3 rounded-lg flex items-center gap-2 ${profileMessage.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                  {profileMessage.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                  {profileMessage.text}
                </div>
              )}
              
              <button
                onClick={handleSaveProfile}
                disabled={savingProfile}
                className="mt-4 px-6 py-2 bg-[#6A5ACD] text-white rounded-lg hover:bg-[#5a4abd] transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {savingProfile ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Save Profile
              </button>
            </div>

            {/* Change Password */}
            <div className="border-t border-slate-200 pt-8">
              <h2 className="text-lg font-semibold text-slate-900 mb-4">
                <Lock className="w-5 h-5 inline mr-2" />Change Password
              </h2>
              <div className="space-y-4 max-w-md">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Current Password</label>
                  <div className="relative">
                    <input
                      type={showCurrentPassword ? 'text' : 'password'}
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      className="w-full px-3 py-2 pr-10 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      className="w-full px-3 py-2 pr-10 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password</label>
                  <input
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6A5ACD]/50"
                  />
                </div>
                
                {passwordMessage && (
                  <div className={`p-3 rounded-lg flex items-center gap-2 ${passwordMessage.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                    {passwordMessage.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    {passwordMessage.text}
                  </div>
                )}
                
                <button
                  onClick={handleChangePassword}
                  disabled={savingPassword || !passwordForm.currentPassword || !passwordForm.newPassword}
                  className="px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  {savingPassword ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  Change Password
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Billing Tab */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 mb-4">Billing & Subscription</h2>
              {billingLoading ? (
                <LoadingSpinner message="Loading subscription..." size="sm" />
              ) : billing ? (
                <>
                  <div className="bg-gradient-to-r from-[#6A5ACD] to-[#5a4abd] rounded-xl p-6 text-white mb-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-white/70 text-sm">Current Plan</p>
                        <p className="text-2xl font-bold capitalize">{billing.plan_type}</p>
                      </div>
                      <a href="/platform/upgrade" className="px-4 py-2 bg-white text-[#6A5ACD] rounded-lg font-medium hover:bg-white/90 transition-colors">
                        Manage Plan
                      </a>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between py-3 border-b border-slate-100">
                      <span className="text-slate-600">Status</span>
                      <span className="font-medium text-slate-900 capitalize">{billing.status}</span>
                    </div>
                    <div className="flex items-center justify-between py-3 border-b border-slate-100">
                      <span className="text-slate-600">Monthly Amount</span>
                      <span className="font-medium text-slate-900">${Number(billing.monthly_amount).toFixed(2)}</span>
                    </div>
                    <div className="flex items-center justify-between py-3">
                      <span className="text-slate-600">{billing.ends_at ? 'Ends' : 'Renews'}</span>
                      <span className="font-medium text-slate-900">
                        {billing.ends_at
                          ? new Date(billing.ends_at).toLocaleDateString()
                          : billing.renews_at
                          ? new Date(billing.renews_at).toLocaleDateString()
                          : '—'}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-12">
                  <CreditCard className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                  <p className="text-slate-600 font-medium mb-1">No active subscription</p>
                  <p className="text-sm text-slate-400 mb-4">You're on the free plan. Upgrade to unlock paid plans.</p>
                  <a href="/platform/upgrade" className="inline-block px-6 py-2 bg-[#6A5ACD] text-white rounded-lg font-medium hover:bg-[#5a4abd] transition-colors">
                    View Plans
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Space Tab */}
        {activeTab === 'space' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Your Workspace</h2>
              <button 
                onClick={loadOrganizationsAndProjects}
                className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <RefreshCw className={`w-4 h-4 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
            
            {isLoading ? (
              <LoadingSpinner message="Loading organizations..." size="sm" />
            ) : organizations.length === 0 ? (
              <div className="text-center py-12 text-slate-500">
                <Building2 className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p>No organizations yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {organizations.map(org => (
                  <div key={org.id} className="border border-slate-200 rounded-xl overflow-hidden">
                    {/* Organization Header */}
                    <button
                      onClick={() => toggleOrg(org.id)}
                      className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-[#6A5ACD] rounded-lg flex items-center justify-center">
                          <Building2 className="w-5 h-5 text-white" />
                        </div>
                        <div className="text-left">
                          <p className="font-semibold text-slate-900">{org.name}</p>
                          <p className="text-xs text-slate-500">{getProjectsForOrg(org.id).length} projects</p>
                        </div>
                      </div>
                      <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${expandedOrgs.has(org.id) ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Organization Projects */}
                    {expandedOrgs.has(org.id) && (
                      <div className="border-t border-slate-200 bg-slate-50">
                        {getProjectsForOrg(org.id).length === 0 ? (
                          <p className="p-4 text-sm text-slate-500">No projects in this organization</p>
                        ) : (
                          <div className="divide-y divide-slate-200">
                            {getProjectsForOrg(org.id).map(project => (
                              <div key={project.id}>
                                {/* Project Header */}
                                <button
                                  onClick={() => toggleProject(project.id)}
                                  className="w-full flex items-center justify-between p-4 hover:bg-slate-100 transition-colors"
                                >
                                  <div className="flex items-center gap-3 pl-4">
                                    <FolderOpen className="w-5 h-5 text-amber-500" />
                                    <div className="text-left">
                                      <p className="font-medium text-slate-900">{project.name}</p>
                                      <p className="text-xs text-slate-500">{project.client_name}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-slate-400">
                                      {getProjectArchitects(project).length} contributors
                                    </span>
                                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${expandedProjects.has(project.id) ? 'rotate-180' : ''}`} />
                                  </div>
                                </button>

                                {/* Project Contributors */}
                                {expandedProjects.has(project.id) && (
                                  <div className="bg-white border-t border-slate-200 p-4 pl-12">
                                    <p className="text-xs font-medium text-slate-500 mb-3">CONTRIBUTORS & PERMISSIONS</p>
                                    {getProjectArchitects(project).length === 0 ? (
                                      <p className="text-sm text-slate-400">No contributors assigned</p>
                                    ) : (
                                      <div className="space-y-2">
                                        {getProjectArchitects(project).map((arch, idx) => (
                                          <div key={idx} className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg">
                                            <div className="flex items-center gap-3">
                                              <div className="w-8 h-8 bg-[#6A5ACD] rounded-full flex items-center justify-center">
                                                <span className="text-white text-sm font-medium">
                                                  {(arch.name || arch.email).charAt(0).toUpperCase()}
                                                </span>
                                              </div>
                                              <div>
                                                <p className="text-sm font-medium text-slate-900">{arch.name || 'Unknown'}</p>
                                                <p className="text-xs text-slate-500">{arch.email}</p>
                                              </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <span className={`px-2 py-1 text-xs rounded-full ${
                                                arch.role === 'admin' 
                                                  ? 'bg-purple-100 text-purple-700' 
                                                  : arch.role === 'editor'
                                                  ? 'bg-blue-100 text-blue-700'
                                                  : 'bg-slate-100 text-slate-600'
                                              }`}>
                                                {arch.role || 'viewer'}
                                              </span>
                                              <Shield className="w-4 h-4 text-slate-400" />
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">General Settings</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between py-3 border-b border-slate-100">
                <div>
                  <p className="font-medium text-slate-900">Email Notifications</p>
                  <p className="text-sm text-slate-500">Receive email updates about your projects</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" defaultChecked className="sr-only peer" />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#6A5ACD]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-slate-100">
                <div>
                  <p className="font-medium text-slate-900">Push Notifications</p>
                  <p className="text-sm text-slate-500">Receive push notifications for mentions</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" defaultChecked className="sr-only peer" />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#6A5ACD]"></div>
                </label>
              </div>
              <div className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  {darkMode ? <Moon className="w-5 h-5 text-slate-600" /> : <Sun className="w-5 h-5 text-amber-500" />}
                  <div>
                    <p className="font-medium text-slate-900">Dark Mode</p>
                    <p className="text-sm text-slate-500">Use dark theme across the platform</p>
                  </div>
                </div>
                <button
                  onClick={toggleDarkMode}
                  className={`relative w-11 h-6 rounded-full transition-colors ${darkMode ? 'bg-[#6A5ACD]' : 'bg-slate-200'}`}
                >
                  <div className={`absolute top-[2px] left-[2px] w-5 h-5 bg-white rounded-full transition-transform ${darkMode ? 'translate-x-5' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Wrap with Suspense for useSearchParams
export default function SettingsPageWrapper() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-96"><LoadingSpinner message="Loading settings..." /></div>}>
      <SettingsPageContent />
    </Suspense>
  );
}
