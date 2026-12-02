"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { useRouter, useParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  Plus,
  Building2,
  ChevronRight,
  Trash2,
  ArrowLeft,
  Calendar,
  Edit2,
  X,
  Upload,
  Image as ImageIcon,
  FileKey,
  Check
} from "lucide-react";

const API_BASE_URL = '';

const PURPOSE_OPTIONS = [
  "Cloud Migration",
  "New Infrastructure Setup",
  "Cost Optimization",
  "Security Assessment",
  "Disaster Recovery",
  "DevOps Implementation",
  "Data Analytics Platform",
  "AI/ML Infrastructure",
  "Hybrid Cloud Setup",
  "Other"
];

interface Organization {
  id: number;
  name: string;
  description: string;
  project_count: number;
}

interface Project {
  id: number;
  name: string;
  client_name: string;
  provider: string;
  purpose: string;
  description: string;
  icon_url: string;
  service_account_loaded: boolean;
  created_at: string;
  status: 'ongoing' | 'closed';
  closed_at?: string;
  architects?: string;
}

export default function OrganizationProjectsPage() {
  const router = useRouter();
  const params = useParams();
  const orgId = params.orgId as string;
  const { user, subscription } = useAuth();
  
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);

  // Entering org/project selection means no project should be considered selected yet
  useEffect(() => {
    try {
      localStorage.removeItem('selectedProjectId');
      localStorage.removeItem('diana_session_id');
      window.dispatchEvent(new Event('projectSelected'));
    } catch {}
  }, [orgId]);

  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingSA, setUploadingSA] = useState(false);
  const [isInitializingAI, setIsInitializingAI] = useState(false);
  const [aiInitStatus, setAiInitStatus] = useState<string | null>(null);
  const [architectInput, setArchitectInput] = useState('');
  const [editArchitectInput, setEditArchitectInput] = useState('');

  const [newProject, setNewProject] = useState({
    name: '',
    provider: 'gcp',
    purpose: '',
    customPurpose: '',
    description: '',
    icon_url: '',
    architects: '',
    service_account_key: null as File | null,
  });

  const fetchData = async () => {
    if (!user?.email || !orgId) return;
    try {
      const orgRes = await fetch(`${API_BASE_URL}/api/organizations/${orgId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`);
      if (orgRes.ok) {
        const orgData = await orgRes.json();
        setOrganization(orgData);
      } else {
        router.push('/enterprise-platform');
        return;
      }

      const projRes = await fetch(`${API_BASE_URL}/api/projects?user_email=${encodeURIComponent(user.email)}&organization_id=${orgId}&platform=enterprise_platform`);
      if (projRes.ok) {
        const projData = await projRes.json();
        setProjects(projData);
      }
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.email) {
      fetchData();
    } else {
      setIsLoading(false);
    }
  }, [user?.email, orgId]);

  const handleIconUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setUploadingIcon(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await fetch(`${API_BASE_URL}/api/upload/icon`, {
        method: 'POST',
        body: formData,
      });
      
      if (res.ok) {
        const data = await res.json();
        const iconUrl = data.url.startsWith('http') ? data.url : `${API_BASE_URL}${data.url}`;
        if (isEdit && editingProject) {
          setEditingProject({ ...editingProject, icon_url: iconUrl });
        } else {
          setNewProject(prev => ({ ...prev, icon_url: iconUrl }));
        }
      }
    } catch (err) {
      console.error('Failed to upload icon:', err);
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleServiceAccountUpload = async (e: React.ChangeEvent<HTMLInputElement>, projectId: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setUploadingSA(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await fetch(`${API_BASE_URL}/api/upload/service-account?project_id=${projectId}&platform=enterprise_platform`, {
        method: 'POST',
        body: formData,
      });
      
      if (res.ok) {
        // Update local state to reflect the upload
        setProjects(projects.map(p => 
          p.id === projectId ? { ...p, service_account_loaded: true } : p
        ));
        if (editingProject?.id === projectId) {
          setEditingProject({ ...editingProject, service_account_loaded: true });
        }
      } else {
        const error = await res.json();
        console.error('Failed to upload:', error.detail || 'Unknown error');
      }
    } catch (err) {
      console.error('Failed to upload service account:', err);
      alert('Failed to upload service account');
    } finally {
      setUploadingSA(false);
      // Reset the file input
      e.target.value = '';
    }
  };

  const handleSelectProject = (projectId: number) => {
    localStorage.setItem('selectedOrganizationId', orgId);
    localStorage.setItem('selectedProjectId', projectId.toString());
    // Dispatch custom event for same-tab listeners
    window.dispatchEvent(new Event('projectSelected'));
    router.push('/enterprise-platform/dashboard');
  };

  const handleCreateProject = async () => {
    if (!newProject.name || !user?.email) return;

    const finalPurpose = newProject.purpose === 'Other' ? newProject.customPurpose : newProject.purpose;

    try {
      const res = await fetch(`${API_BASE_URL}/api/projects?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newProject.name,
          client_name: organization?.name || '',
          provider: newProject.provider,
          purpose: finalPurpose,
          description: newProject.description,
          icon_url: newProject.icon_url,
          architects: newProject.architects,
          organization_id: Number.parseInt(orgId),
        }),
      });

      if (res.ok) {
        const project = await res.json();
        
        // Upload service account if provided
        if (newProject.service_account_key) {
          const formData = new FormData();
          formData.append('file', newProject.service_account_key);
          
          const saRes = await fetch(`${API_BASE_URL}/api/upload/service-account?project_id=${project.id}&platform=enterprise_platform`, {
            method: 'POST',
            body: formData,
          });
          
          if (saRes.ok) {
            project.service_account_loaded = true;
          }
        }
        
        setProjects([project, ...projects]);
        
        // Trigger AI initialization if description is provided
        if (newProject.description && newProject.description.trim().length > 10) {
          setIsInitializingAI(true);
          setAiInitStatus('Diana is analyzing your project...');
          
          try {
            const aiRes = await fetch(`${API_BASE_URL}/api/projects/initialize-with-ai`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                project_id: project.id,
                user_email: user.email,
                project_name: newProject.name,
                description: newProject.description,
                provider: newProject.provider,
                purpose: finalPurpose,
              }),
            });
            
            if (aiRes.ok) {
              const aiData = await aiRes.json();
              if (aiData.success) {
                setAiInitStatus(`✅ Diana created architecture "${aiData.architecture_name}" with ${aiData.questions?.length || 0} Q&A questions`);
              } else {
                setAiInitStatus(`⚠️ AI initialization: ${aiData.message}`);
              }
            } else {
              setAiInitStatus('⚠️ AI initialization failed, but project was created');
            }
          } catch (aiErr) {
            console.error('AI initialization error:', aiErr);
            setAiInitStatus('⚠️ AI initialization failed, but project was created');
          } finally {
            setIsInitializingAI(false);
            // Clear status after 5 seconds
            setTimeout(() => setAiInitStatus(null), 5000);
          }
        }
        
        resetForm();
      }
    } catch (err) {
      console.error('Failed to create project:', err);
    }
  };

  const handleUpdateProject = async () => {
    if (!editingProject || !user?.email) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${editingProject.id}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingProject.name,
          provider: editingProject.provider,
          purpose: editingProject.purpose,
          description: editingProject.description,
          icon_url: editingProject.icon_url,
          architects: editingProject.architects || '',
          status: editingProject.status || 'ongoing',
          closed_at: editingProject.closed_at || null,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setProjects(projects.map(p => p.id === updated.id ? updated : p));
        setEditingProject(null);
      }
    } catch (err) {
      console.error('Failed to update project:', err);
    }
  };

  const handleDeleteProject = async (e: React.MouseEvent, projectId: number) => {
    e.stopPropagation();
    if (!user?.email) return;
    if (!confirm('Delete this project? All data will be lost.')) return;
    
    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}&platform=enterprise_platform`, {
        method: 'DELETE',
      });
      
      if (res.ok) {
        setProjects(projects.filter(p => p.id !== projectId));
        if (localStorage.getItem('selectedProjectId') === projectId.toString()) {
          localStorage.removeItem('selectedProjectId');
        }
      }
    } catch (err) {
      console.error('Failed to delete project:', err);
    }
  };

  const resetForm = () => {
    setNewProject({ name: '', provider: 'gcp', purpose: '', customPurpose: '', description: '', icon_url: '', architects: '', service_account_key: null });
    setShowCreateForm(false);
  };

  const getProviderIcon = (provider: string) => {
    switch (provider) {
      case 'aws': return '🟠';
      case 'azure': return '🔵';
      case 'gcp': return '🔴';
      default: return '☁️';
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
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
      {/* Back Button */}
      <button
        onClick={() => router.push('/enterprise-platform')}
        className="flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Organizations</span>
      </button>

      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <div className="w-14 h-14 bg-amber-100 rounded-xl flex items-center justify-center">
          <Building2 className="w-7 h-7 text-amber-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{organization?.name}</h1>
          <p className="text-slate-600">
            {projects.length} project{projects.length !== 1 ? 's' : ''}
            {organization?.description && ` • ${organization.description}`}
          </p>
        </div>
      </div>

      {/* AI Initialization Status Banner */}
      {(isInitializingAI || aiInitStatus) && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-6 p-4 rounded-xl flex items-center gap-3 ${
            isInitializingAI 
              ? 'bg-indigo-50 border border-indigo-200' 
              : aiInitStatus?.startsWith('✅') 
                ? 'bg-green-50 border border-green-200'
                : 'bg-amber-50 border border-amber-200'
          }`}
        >
          {isInitializingAI && (
            <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          )}
          <div className="flex-1">
            <p className={`text-sm font-medium ${
              isInitializingAI ? 'text-indigo-700' : aiInitStatus?.startsWith('✅') ? 'text-green-700' : 'text-amber-700'
            }`}>
              {isInitializingAI ? 'Diana is analyzing your project...' : aiInitStatus}
            </p>
            {isInitializingAI && (
              <p className="text-xs text-indigo-500 mt-1">
                Generating architecture, Q&A questions, documentation, and recommendations...
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* Edit Project Modal */}
      {editingProject && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl p-6 w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Edit Project</h2>
              <button onClick={() => setEditingProject(null)} className="p-1 hover:bg-slate-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              {/* Icon Upload */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Icon</label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center overflow-hidden">
                    {editingProject.icon_url ? (
                      <Image src={editingProject.icon_url} alt="Icon" width={64} height={64} unoptimized className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl">{getProviderIcon(editingProject.provider)}</span>
                    )}
                  </div>
                  <label className="cursor-pointer px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    <span className="text-sm">{uploadingIcon ? 'Uploading...' : 'Upload Icon'}</span>
                    <input type="file" accept="image/*" onChange={(e) => handleIconUpload(e, true)} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Name</label>
                <input
                  type="text"
                  value={editingProject.name}
                  onChange={e => setEditingProject({ ...editingProject, name: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Provider */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cloud Provider</label>
                <div className="flex gap-2">
                  {[
                    { value: 'gcp', label: 'GCP', icon: '🔴' },
                    { value: 'aws', label: 'AWS', icon: '🟠' },
                    { value: 'azure', label: 'Azure', icon: '🔵' },
                  ].map(p => (
                    <button
                      key={p.value}
                      onClick={() => setEditingProject({ ...editingProject, provider: p.value })}
                      className={`flex-1 py-2 px-3 rounded-lg border-2 ${
                        editingProject.provider === p.value ? 'border-amber-500 bg-amber-50' : 'border-slate-200'
                      }`}
                    >
                      <span>{p.icon} {p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Purpose */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Purpose</label>
                <input
                  type="text"
                  value={editingProject.purpose}
                  onChange={e => setEditingProject({ ...editingProject, purpose: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  value={editingProject.description || ''}
                  onChange={e => setEditingProject({ ...editingProject, description: e.target.value })}
                  rows={2}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              </div>

              {/* Architects */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Architect(s)</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {(editingProject.architects || '').split(',').filter(a => a.trim()).map((architect, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-sm">
                      {architect.trim()}
                      <button
                        type="button"
                        onClick={() => {
                          const architects = (editingProject.architects || '').split(',').filter(a => a.trim());
                          architects.splice(idx, 1);
                          setEditingProject({ ...editingProject, architects: architects.join(', ') });
                        }}
                        className="hover:text-amber-900"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  value={editArchitectInput}
                  onChange={e => setEditArchitectInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && editArchitectInput.trim()) {
                      e.preventDefault();
                      const current = editingProject.architects ? editingProject.architects.split(',').filter(a => a.trim()) : [];
                      current.push(editArchitectInput.trim());
                      setEditingProject({ ...editingProject, architects: current.join(', ') });
                      setEditArchitectInput('');
                    }
                  }}
                  placeholder="Type name and press Enter"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Project Status */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Status</label>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setEditingProject(prev => {
                        if (!prev) return prev;
                        const { closed_at, ...rest } = prev;
                        return { ...rest, status: 'ongoing' } as Project;
                      })
                    }
                    className={`flex-1 py-2 px-3 rounded-lg border-2 flex items-center justify-center gap-2 ${
                      editingProject.status === 'ongoing' || !editingProject.status ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-green-500"></span>
                    Ongoing
                  </button>
                  <button
                    onClick={() => setEditingProject({ ...editingProject, status: 'closed', closed_at: new Date().toISOString() })}
                    className={`flex-1 py-2 px-3 rounded-lg border-2 flex items-center justify-center gap-2 ${
                      editingProject.status === 'closed' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    Closed
                  </button>
                </div>
              </div>

              {/* Service Account */}
              <div className="p-4 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <FileKey className="w-5 h-5 text-slate-600" />
                    <div>
                      <p className="font-medium text-slate-900">Service Account</p>
                      <p className="text-sm text-slate-500">
                        {editingProject.service_account_loaded ? 'Uploaded ✓' : 'Required for Project Mapping'}
                      </p>
                    </div>
                  </div>
                  {editingProject.service_account_loaded ? (
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1 text-green-600 text-sm">
                        <Check className="w-4 h-4" /> Loaded
                      </span>
                      <label className="cursor-pointer px-3 py-1.5 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-sm flex items-center gap-2">
                        <Upload className="w-4 h-4" />
                        {uploadingSA ? 'Uploading...' : 'Update'}
                        <input type="file" accept=".json" onChange={(e) => handleServiceAccountUpload(e, editingProject.id)} className="hidden" disabled={uploadingSA} />
                      </label>
                    </div>
                  ) : (
                    <label className="cursor-pointer px-3 py-1.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm flex items-center gap-2">
                      <Upload className="w-4 h-4" />
                      {uploadingSA ? 'Uploading...' : 'Upload JSON'}
                      <input type="file" accept=".json" onChange={(e) => handleServiceAccountUpload(e, editingProject.id)} className="hidden" disabled={uploadingSA} />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t">
                <button onClick={() => setEditingProject(null)} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button onClick={handleUpdateProject} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700">
                  Save Changes
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Create Form or Project List */}
      {showCreateForm ? (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-xl border border-slate-200 p-6 space-y-6"
        >
          <h2 className="text-xl font-semibold text-slate-900">Create New Project</h2>
          
          {/* Icon Upload */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Project Icon</label>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-slate-100 rounded-xl flex items-center justify-center overflow-hidden border-2 border-dashed border-slate-300">
                {newProject.icon_url ? (
                  <Image src={newProject.icon_url} alt="Icon" width={64} height={64} unoptimized className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <label className="cursor-pointer px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span className="text-sm">{uploadingIcon ? 'Uploading...' : 'Upload Icon'}</span>
                <input type="file" accept="image/*" onChange={(e) => handleIconUpload(e, false)} className="hidden" disabled={uploadingIcon} />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Project Name *</label>
            <input
              type="text"
              value={newProject.name}
              onChange={e => setNewProject(prev => ({ ...prev, name: e.target.value }))}
              placeholder="e.g., Cloud Migration Q1 2025"
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Cloud Provider</label>
            <div className="flex gap-3">
              {[
                { value: 'gcp', label: 'Google Cloud', icon: '🔴' },
                { value: 'aws', label: 'AWS', icon: '🟠' },
                { value: 'azure', label: 'Azure', icon: '🔵' },
              ].map(provider => (
                <button
                  key={provider.value}
                  onClick={() => setNewProject(prev => ({ ...prev, provider: provider.value }))}
                  className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all ${
                    newProject.provider === provider.value
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className="text-xl">{provider.icon}</span>
                  <span className="block text-sm mt-1">{provider.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Purpose</label>
            <select
              value={newProject.purpose}
              onChange={e => setNewProject(prev => ({ ...prev, purpose: e.target.value, customPurpose: '' }))}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              <option value="">Select a purpose...</option>
              {PURPOSE_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          {newProject.purpose === 'Other' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Specify Purpose</label>
              <input
                type="text"
                value={newProject.customPurpose}
                onChange={e => setNewProject(prev => ({ ...prev, customPurpose: e.target.value }))}
                placeholder="Enter your custom purpose..."
                className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Description</label>
            <textarea
              value={newProject.description}
              onChange={e => setNewProject(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Brief description of the project..."
              rows={3}
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Architect(s)</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {newProject.architects.split(',').filter(a => a.trim()).map((architect, idx) => (
                <span key={idx} className="inline-flex items-center gap-1 px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-sm">
                  {architect.trim()}
                  <button
                    type="button"
                    onClick={() => {
                      const architects = newProject.architects.split(',').filter(a => a.trim());
                      architects.splice(idx, 1);
                      setNewProject(prev => ({ ...prev, architects: architects.join(', ') }));
                    }}
                    className="hover:text-amber-900"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <input
              type="text"
              value={architectInput}
              onChange={e => setArchitectInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && architectInput.trim()) {
                  e.preventDefault();
                  const current = newProject.architects ? newProject.architects.split(',').filter(a => a.trim()) : [];
                  current.push(architectInput.trim());
                  setNewProject(prev => ({ ...prev, architects: current.join(', ') }));
                  setArchitectInput('');
                }
              }}
              placeholder="Type name and press Enter"
              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Service Account Upload */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Service Account Key (JSON)</label>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <label className="cursor-pointer w-full px-4 py-3 border-2 border-dashed border-slate-300 rounded-lg hover:border-amber-500 hover:bg-amber-50 flex items-center justify-center gap-2 transition-colors">
                  <FileKey className="w-5 h-5 text-slate-400" />
                  <span className="text-sm text-slate-600">
                    {newProject.service_account_key ? newProject.service_account_key.name : 'Upload Service Account JSON'}
                  </span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setNewProject(prev => ({ ...prev, service_account_key: file }));
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              {newProject.service_account_key && (
                <button
                  type="button"
                  onClick={() => setNewProject(prev => ({ ...prev, service_account_key: null }))}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">Required for Project Mapping & Infrastructure Sync</p>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              onClick={resetForm}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreateProject}
              disabled={!newProject.name}
              className="px-6 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Create Project
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Existing Projects */}
          {projects.length > 0 && (
            <div className="space-y-3 mb-6">
              {projects.map((project, index) => (
                <motion.div
                  key={project.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  onClick={() => handleSelectProject(project.id)}
                  className="bg-white rounded-xl border border-slate-200 p-5 hover:border-amber-300 hover:shadow-lg transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-2xl overflow-hidden">
                        {project.icon_url ? (
                          <Image src={project.icon_url} alt={project.name} width={48} height={48} unoptimized className="w-full h-full object-cover" />
                        ) : (
                          getProviderIcon(project.provider)
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900 group-hover:text-amber-700">{project.name}</h3>
                          {project.service_account_loaded && (
                            <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">SA ✓</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-sm text-slate-500">
                          {project.purpose && <span>{project.purpose}</span>}
                          {project.created_at && (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDate(project.created_at)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); setEditingProject(project); }}
                        className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteProject(e, project.id)}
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

          {/* Create New Project Button */}
          <motion.button
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: projects.length * 0.1 }}
            onClick={() => setShowCreateForm(true)}
            className="w-full bg-amber-600 text-white rounded-xl p-5 hover:bg-amber-700 transition-colors flex items-center justify-center gap-3"
          >
            <Plus className="w-5 h-5" />
            <span className="font-medium">Create New Project</span>
          </motion.button>
        </>
      )}
    </div>
  );
}
