"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Plus,
  Building2,
  ChevronRight,
  Trash2,
  Edit2,
  X,
  Upload,
  Image as ImageIcon
} from "lucide-react";

// Use relative paths - nginx handles routing
const API_BASE_URL = '';

interface Organization {
  id: number;
  name: string;
  description: string;
  logo_url: string;
  project_count: number;
  created_at: string;
  updated_at: string;
}

export default function OrganizationsPage() {
  const router = useRouter();
  const { user, subscription } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [editingOrg, setEditingOrg] = useState<Organization | null>(null);
  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);

  // Entering org selection means no project should be considered selected
  useEffect(() => {
    try {
      localStorage.removeItem('selectedProjectId');
      window.dispatchEvent(new Event('projectSelected'));
    } catch {}
  }, []);

  // Fetch tenant subscription tier
  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) return;
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) return;
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (res.ok) {
          const data = await res.json();
          setTenantSubscriptionTier(data?.subscription_tier || 'free');
        }
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');
  const canCreateOrg = true;

  // New organization form state
  const [newOrg, setNewOrg] = useState({
    name: '',
    description: '',
    logo_url: '',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  // Fetch organizations from API
  const fetchOrganizations = async () => {
    if (!user?.email) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/organizations?user_email=${encodeURIComponent(user.email)}`);
      if (res.ok) {
        const data = await res.json();
        setOrganizations(data);
      }
    } catch (err) {
      console.error('Failed to fetch organizations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.email) {
      fetchOrganizations();
    } else {
      setIsLoading(false);
    }
  }, [user?.email]);

  const handleSelectOrg = (orgId: number) => {
    localStorage.setItem('selectedOrganizationId', orgId.toString());
    localStorage.removeItem('selectedProjectId');
    window.dispatchEvent(new Event('projectSelected'));
    window.location.href = `/platform/org/${orgId}`;
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // For new org, store file and show preview - upload after org creation
    if (!isEdit) {
      setPendingLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      return;
    }
    
    // For editing existing org, upload immediately
    if (isEdit && editingOrg && user?.email) {
      setUploadingLogo(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        
        const res = await fetch(`${API_BASE_URL}/api/upload/org-logo?user_email=${encodeURIComponent(user.email)}&org_name=${encodeURIComponent(editingOrg.name)}`, {
          method: 'POST',
          body: formData,
        });
        
        if (res.ok) {
          const data = await res.json();
          setEditingOrg({ ...editingOrg, logo_url: data.url });
        }
      } catch (err) {
        console.error('Failed to upload logo:', err);
      } finally {
        setUploadingLogo(false);
      }
    }
  };

  const handleCreateOrg = async () => {
    if (!newOrg.name || !user?.email) return;

    try {
      // First create the organization
      const res = await fetch(`${API_BASE_URL}/api/organizations?user_email=${encodeURIComponent(user.email)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newOrg.name,
          description: newOrg.description,
          logo_url: '',
        }),
      });

      if (res.ok) {
        const org = await res.json();
        console.log('Created org:', org.id, org.name);
        
        // If there's a pending logo file, upload it now
        if (pendingLogoFile) {
          console.log('Uploading pending logo file:', pendingLogoFile.name, pendingLogoFile.type);
          const formData = new FormData();
          formData.append('file', pendingLogoFile);
          
          const logoRes = await fetch(`${API_BASE_URL}/api/upload/org-logo?user_email=${encodeURIComponent(user.email)}&org_name=${encodeURIComponent(newOrg.name)}`, {
            method: 'POST',
            body: formData,
          });
          
          console.log('Logo upload response status:', logoRes.status);
          if (logoRes.ok) {
            const logoData = await logoRes.json();
            console.log('Logo uploaded, URL:', logoData.url);
            // Update org with logo URL
            const updateRes = await fetch(`${API_BASE_URL}/api/organizations/${org.id}?user_email=${encodeURIComponent(user.email)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ logo_url: logoData.url }),
            });
            console.log('Org update response status:', updateRes.status);
          } else {
            const errorData = await logoRes.json();
            console.error('Logo upload failed:', errorData);
          }
        } else {
          console.log('No pending logo file');
        }
        
        // Reset form state and close modal
        setPendingLogoFile(null);
        setLogoPreview(null);
        setNewOrg({ name: '', description: '', logo_url: '' });
        setShowCreateForm(false);
        
        // Navigate to the newly created organization (use hard nav like handleSelectOrg)
        localStorage.setItem('selectedOrganizationId', org.id.toString());
        localStorage.removeItem('selectedProjectId');
        window.dispatchEvent(new Event('projectSelected'));
        window.location.href = `/platform/org/${org.id}`;
      }
    } catch (err) {
      console.error('Failed to create organization:', err);
    }
  };

  const handleUpdateOrg = async () => {
    if (!editingOrg || !user?.email) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/organizations/${editingOrg.id}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingOrg.name,
          description: editingOrg.description,
          logo_url: editingOrg.logo_url,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setOrganizations(organizations.map(o => o.id === updated.id ? updated : o));
        setEditingOrg(null);
      }
    } catch (err) {
      console.error('Failed to update organization:', err);
    }
  };

  const handleDeleteOrg = async (e: React.MouseEvent, orgId: number) => {
    e.stopPropagation();
    if (!user?.email) return;
    if (!confirm('Delete this organization? All projects within it will also be deleted.')) return;
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/organizations/${orgId}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'DELETE',
      });
      
      if (res.ok) {
        setOrganizations(organizations.filter(o => o.id !== orgId));
        if (localStorage.getItem('selectedOrganizationId') === orgId.toString()) {
          localStorage.removeItem('selectedOrganizationId');
          localStorage.removeItem('selectedProjectId');
        }
      }
    } catch (err) {
      console.error('Failed to delete organization:', err);
    }
  };

  const resetForm = () => {
    setNewOrg({ name: '', description: '', logo_url: '' });
    setShowCreateForm(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-8">
      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-slate-900">
          {showCreateForm ? 'Create New Organization' : 'Your Organizations'}
        </h1>
        <p className="text-slate-600 mt-2">
          {showCreateForm 
            ? 'Set up a new organization to manage your projects' 
            : organizations.length > 0 
              ? 'Select an organization to view its projects'
              : 'Create your first organization to get started'
          }
        </p>
      </div>

      {/* Edit Modal */}
      {editingOrg && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl p-6 w-full max-w-md mx-4"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Edit Organization</h2>
              <button onClick={() => setEditingOrg(null)} className="p-1 hover:bg-slate-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Logo</label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center overflow-hidden">
                    {editingOrg.logo_url ? (
                      <Image src={editingOrg.logo_url} alt="Logo" width={64} height={64} unoptimized className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <label className="cursor-pointer px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    <span className="text-sm">{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                    <input type="file" accept="image/png,image/jpeg" onChange={(e) => handleLogoUpload(e, true)} className="hidden" />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                <input
                  type="text"
                  value={editingOrg.name}
                  onChange={e => setEditingOrg({ ...editingOrg, name: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  value={editingOrg.description || ''}
                  onChange={e => setEditingOrg({ ...editingOrg, description: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button onClick={() => setEditingOrg(null)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button onClick={handleUpdateOrg} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700">
                  Save Changes
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Create Form or Organization List */}
      {showCreateForm ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-xl border border-slate-200 p-6 space-y-6"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Organization Logo</label>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 bg-slate-100 rounded-xl flex items-center justify-center overflow-hidden border-2 border-dashed border-slate-300">
                {logoPreview ? (
                  <Image src={logoPreview} alt="Logo Preview" width={80} height={80} unoptimized className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-8 h-8 text-slate-400" />
                )}
              </div>
              <label className="cursor-pointer px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span className="text-sm">{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                <input type="file" accept="image/png,image/jpeg" onChange={(e) => handleLogoUpload(e, false)} className="hidden" disabled={uploadingLogo} />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              <Building2 className="w-4 h-4 inline mr-1" />
              Organization Name *
            </label>
            <input
              type="text"
              value={newOrg.name}
              onChange={e => setNewOrg(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Acme Corporation"
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Description</label>
            <textarea
              value={newOrg.description}
              onChange={e => setNewOrg(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Brief description of the organization..."
              rows={3}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              onClick={resetForm}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreateOrg}
              disabled={!newOrg.name}
              className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Create Organization
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Existing Organizations */}
          {organizations.length > 0 && (
            <div className="space-y-3 mb-6">
              {organizations.map((org, index) => (
                <motion.div
                  key={org.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  onClick={() => handleSelectOrg(org.id)}
                  className="bg-white rounded-xl border border-slate-200 p-5 hover:border-amber-300 hover:shadow-lg transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center overflow-hidden">
                        {org.logo_url ? (
                          <Image src={org.logo_url} alt={org.name} width={48} height={48} unoptimized className="w-full h-full object-cover" />
                        ) : (
                          <Building2 className="w-6 h-6 text-amber-600" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-900 group-hover:text-amber-700">{org.name}</h3>
                        <p className="text-sm text-slate-500">
                          {org.project_count} project{org.project_count !== 1 ? 's' : ''}
                          {org.description && ` • ${org.description.substring(0, 50)}${org.description.length > 50 ? '...' : ''}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); setEditingOrg(org); }}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteOrg(e, org.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-amber-500 transition-colors" />
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {/* Create New Organization Button */}
          {canCreateOrg ? (
            <motion.button
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: organizations.length * 0.1 }}
              onClick={() => setShowCreateForm(true)}
              className="w-full bg-amber-600 text-white rounded-xl p-5 hover:bg-amber-700 transition-colors flex items-center justify-center gap-3"
            >
              <Plus className="w-5 h-5" />
              <span className="font-medium">Create New Organization</span>
            </motion.button>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: organizations.length * 0.1 }}
              className="w-full bg-slate-100 text-slate-500 rounded-xl p-5 flex items-center justify-center gap-3 border border-slate-200"
            >
              <Plus className="w-5 h-5" />
              <span className="font-medium">Upgrade to create more organizations</span>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
