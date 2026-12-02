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
  logo_url?: string;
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
  status: 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
  closed_at?: string | null;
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
  const canCreateProject = true;
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingSA, setUploadingSA] = useState(false);
  const [isInitializingAI, setIsInitializingAI] = useState(false);
  const [aiInitStatus, setAiInitStatus] = useState<string | null>(null);
  const [architectInput, setArchitectInput] = useState('');
  const [editArchitectInput, setEditArchitectInput] = useState('');
  const [pendingIconFile, setPendingIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [architectValidation, setArchitectValidation] = useState<{loading: boolean; error?: string; user?: {email: string; name: string}}>({loading: false});
  const [editArchitectValidation, setEditArchitectValidation] = useState<{loading: boolean; error?: string; user?: {email: string; name: string}}>({loading: false});
  
  // Store architects as objects with email, name, and role
  type ArchitectRole = 'viewer' | 'editor' | 'owner';
  const [architectsList, setArchitectsList] = useState<{email: string; name: string; exists: boolean; role: ArchitectRole}[]>([]);
  const [editArchitectsList, setEditArchitectsList] = useState<{email: string; name: string; exists: boolean; role: ArchitectRole}[]>([]);
  const [selectedRole, setSelectedRole] = useState<ArchitectRole>('editor');
  const [editSelectedRole, setEditSelectedRole] = useState<ArchitectRole>('editor');

  // Auto-add creator as owner when opening create form
  useEffect(() => {
    if (showCreateForm && user?.email) {
      // Always reset and add creator when form opens
      setArchitectsList([{
        email: user.email,
        name: user.name || (user.email.split('@')[0] ?? user.email),
        exists: true,
        role: 'owner'
      }]);
    } else if (!showCreateForm) {
      // Clear architects list when form closes
      setArchitectsList([]);
    }
  }, [showCreateForm, user?.email, user?.name]);

  const [newProject, setNewProject] = useState({
    name: '',
    provider: 'gcp',
    purpose: '',
    customPurpose: '',
    description: '',
    icon_url: '',
    architects: '',
    status: 'ACTIVE' as 'ACTIVE' | 'CLOSED' | 'ARCHIVED',
    service_account_key: null as File | null,
  });

  const fetchData = async () => {
    if (!user?.email || !orgId) return;
    try {
      const orgRes = await fetch(`${API_BASE_URL}/api/organizations/${orgId}?user_email=${encodeURIComponent(user.email)}`);
      if (orgRes.ok) {
        const orgData = await orgRes.json();
        setOrganization(orgData);
      } else {
        window.location.href = '/platform';
        return;
      }

      const projRes = await fetch(`${API_BASE_URL}/api/projects?user_email=${encodeURIComponent(user.email)}&organization_id=${orgId}`);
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
    
    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      alert('Only PNG and JPG files are allowed');
      return;
    }
    
    // For new project, store file and show preview - upload after project creation
    if (!isEdit) {
      setPendingIconFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setIconPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      return;
    }
    
    // For editing existing project, upload immediately
    if (isEdit && editingProject && user?.email && organization) {
      setUploadingIcon(true);
      try {
        const formData = new FormData();
        formData.append('file', file);
        
        const res = await fetch(`${API_BASE_URL}/api/upload/project-logo?user_email=${encodeURIComponent(user.email)}&org_name=${encodeURIComponent(organization.name)}&project_name=${encodeURIComponent(editingProject.name)}`, {
          method: 'POST',
          body: formData,
        });
        
        if (res.ok) {
          const data = await res.json();
          setEditingProject({ ...editingProject, icon_url: data.url });
        } else {
          const errorData = await res.json();
          console.error('Failed to upload icon:', errorData);
        }
      } catch (err) {
        console.error('Failed to upload icon:', err);
      } finally {
        setUploadingIcon(false);
      }
    }
  };

  const handleServiceAccountUpload = async (e: React.ChangeEvent<HTMLInputElement>, projectId: number) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setUploadingSA(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await fetch(`${API_BASE_URL}/api/upload/service-account?project_id=${projectId}`, {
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
    window.location.href = '/platform/dashboard';
  };

  // Validate architect email and add to list
  const handleAddArchitect = async (email: string, isEdit = false) => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) return;

    // Check if email is valid format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      if (isEdit) {
        setEditArchitectValidation({ loading: false, error: 'Invalid email format' });
      } else {
        setArchitectValidation({ loading: false, error: 'Invalid email format' });
      }
      return;
    }

    // Check if already added
    const currentList = isEdit ? editArchitectsList : architectsList;
    if (currentList.some(a => a.email === trimmedEmail)) {
      if (isEdit) {
        setEditArchitectValidation({ loading: false, error: 'Already added' });
      } else {
        setArchitectValidation({ loading: false, error: 'Already added' });
      }
      return;
    }

    // Set loading state
    if (isEdit) {
      setEditArchitectValidation({ loading: true });
    } else {
      setArchitectValidation({ loading: true });
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/users/check?email=${encodeURIComponent(trimmedEmail)}`);
      const data = await res.json();

      if (data.exists) {
        // User exists - add with their name and selected role
        const role = isEdit ? editSelectedRole : selectedRole;
        const newArchitect = { email: trimmedEmail, name: data.user.name, exists: true, role };
        if (isEdit) {
          setEditArchitectsList(prev => [...prev, newArchitect]);
          setEditArchitectInput('');
          setEditArchitectValidation({ loading: false });
          setEditSelectedRole('editor'); // Reset to default
        } else {
          setArchitectsList(prev => [...prev, newArchitect]);
          setArchitectInput('');
          setArchitectValidation({ loading: false });
          setSelectedRole('editor'); // Reset to default
        }
      } else {
        // User doesn't exist - show error
        if (isEdit) {
          setEditArchitectValidation({ loading: false, error: 'User does not exist' });
        } else {
          setArchitectValidation({ loading: false, error: 'User does not exist' });
        }
      }
    } catch (err) {
      console.error('Failed to check user:', err);
      if (isEdit) {
        setEditArchitectValidation({ loading: false, error: 'Failed to verify user' });
      } else {
        setArchitectValidation({ loading: false, error: 'Failed to verify user' });
      }
    }
  };

  // Remove architect from list
  const handleRemoveArchitect = (email: string, isEdit = false) => {
    if (isEdit) {
      setEditArchitectsList(prev => prev.filter(a => a.email !== email));
    } else {
      setArchitectsList(prev => prev.filter(a => a.email !== email));
    }
  };

  const handleCreateProject = async () => {
    if (!newProject.name || !user?.email) return;

    const finalPurpose = newProject.purpose === 'Other' ? newProject.customPurpose : newProject.purpose;
    
    // Build architects list with creator as owner by default
    const creatorArchitect = {
      email: user.email,
      name: user.name || user.email.split('@')[0],
      role: 'owner' as const
    };
    
    // Combine creator (owner) with other architects
    const allArchitects = [
      creatorArchitect,
      ...architectsList.filter(a => a.email !== user.email).map(a => ({
        email: a.email,
        name: a.name,
        role: a.role
      }))
    ];
    
    // Store as JSON string
    const architectsJson = JSON.stringify(allArchitects);

    try {
      const res = await fetch(`${API_BASE_URL}/api/projects?user_email=${encodeURIComponent(user.email)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newProject.name,
          client_name: organization?.name || '',
          provider: newProject.provider,
          purpose: finalPurpose,
          description: newProject.description,
          icon_url: newProject.icon_url,
          architects: architectsJson,
          architect_emails: architectsList.filter(a => a.email !== user.email).map(a => a.email), // Only invite others, not creator
          status: newProject.status,
          organization_id: Number.parseInt(orgId),
        }),
      });

      if (res.ok) {
        const project = await res.json();
        console.log('Created project:', project.id, project.name);
        
        // If there's a pending icon file, upload it now
        if (pendingIconFile && organization) {
          console.log('Uploading pending icon file:', pendingIconFile.name, pendingIconFile.type);
          const formData = new FormData();
          formData.append('file', pendingIconFile);
          
          const iconRes = await fetch(`${API_BASE_URL}/api/upload/project-logo?user_email=${encodeURIComponent(user.email)}&org_name=${encodeURIComponent(organization.name)}&project_name=${encodeURIComponent(newProject.name)}`, {
            method: 'POST',
            body: formData,
          });
          
          console.log('Icon upload response status:', iconRes.status);
          if (iconRes.ok) {
            const iconData = await iconRes.json();
            console.log('Icon uploaded, URL:', iconData.url);
            // Update project with icon URL
            const updateRes = await fetch(`${API_BASE_URL}/api/projects/${project.id}?user_email=${encodeURIComponent(user.email)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ icon_url: iconData.url }),
            });
            console.log('Project update response status:', updateRes.status);
          } else {
            const errorData = await iconRes.json();
            console.error('Icon upload failed:', errorData);
          }
        }
        
        // Reset icon state
        setPendingIconFile(null);
        setIconPreview(null);
        
        // Upload service account if provided
        if (newProject.service_account_key) {
          const formData = new FormData();
          formData.append('file', newProject.service_account_key);
          
          const saRes = await fetch(`${API_BASE_URL}/api/upload/service-account?project_id=${project.id}`, {
            method: 'POST',
            body: formData,
          });
          
          if (saRes.ok) {
            project.service_account_loaded = true;
          }
        }
        
        // Store project ID and org ID, then navigate to the dashboard
        localStorage.setItem('selectedOrganizationId', orgId);
        localStorage.setItem('selectedProjectId', project.id.toString());
        // Dispatch custom event for same-tab listeners
        window.dispatchEvent(new Event('projectSelected'));
        
        // Trigger AI initialization in background if description is provided
        if (newProject.description && newProject.description.trim().length > 10) {
          // Fire and forget - AI init happens in background
          fetch(`${API_BASE_URL}/api/projects/initialize-with-ai`, {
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
          }).catch(err => console.error('AI initialization error:', err));
        }
        
        // Navigate to the project dashboard
        window.location.href = '/platform/dashboard';
      }
    } catch (err) {
      console.error('Failed to create project:', err);
    }
  };

  const handleUpdateProject = async () => {
    if (!editingProject || !user?.email) return;

    // Store architects as JSON with roles
    const architectsJson = JSON.stringify(editArchitectsList.map(a => ({
      email: a.email,
      name: a.name,
      role: a.role
    })));

    try {
      const res = await fetch(`${API_BASE_URL}/api/projects/${editingProject.id}?user_email=${encodeURIComponent(user.email)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingProject.name,
          provider: editingProject.provider,
          purpose: editingProject.purpose,
          description: editingProject.description,
          icon_url: editingProject.icon_url,
          architects: architectsJson,
          architect_emails: editArchitectsList.filter(a => a.email !== user.email).map(a => a.email), // Only invite others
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
      const res = await fetch(`${API_BASE_URL}/api/projects/${projectId}?user_email=${encodeURIComponent(user.email)}`, {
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
    setNewProject({ name: '', provider: 'gcp', purpose: '', customPurpose: '', description: '', icon_url: '', architects: '', status: 'ACTIVE', service_account_key: null });
    setShowCreateForm(false);
    setPendingIconFile(null);
    setIconPreview(null);
    setArchitectsList([]);
    setArchitectInput('');
    setArchitectValidation({ loading: false });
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
        onClick={() => window.location.href = '/platform'}
        className="flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Organizations</span>
      </button>

      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <div className="w-14 h-14 bg-amber-100 rounded-xl flex items-center justify-center overflow-hidden">
          {organization?.logo_url ? (
            <Image src={organization.logo_url} alt={organization.name} width={56} height={56} unoptimized className="w-full h-full object-cover" />
          ) : (
            <Building2 className="w-7 h-7 text-amber-600" />
          )}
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Name *</label>
                <input
                  type="text"
                  value={editingProject.name}
                  onChange={e => setEditingProject({ ...editingProject, name: e.target.value })}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Provider */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cloud Provider *</label>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Purpose *</label>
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
                <label className="block text-sm font-medium text-slate-700 mb-1">Architect(s) * <span className="text-xs text-slate-400 font-normal">(Enter user email)</span></label>
                {editArchitectsList.length > 0 && (
                  <div className="mb-3 border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {editArchitectsList.map((architect, idx) => (
                      <div key={idx} className="flex items-center justify-between px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                            architect.exists ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {architect.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-medium text-sm text-slate-800">{architect.name}</div>
                            <div className="text-xs text-slate-500">{architect.email}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={architect.role}
                            onChange={e => {
                              const newRole = e.target.value as 'viewer' | 'editor' | 'owner';
                              setEditArchitectsList(prev => prev.map((a, i) => 
                                i === idx ? { ...a, role: newRole } : a
                              ));
                            }}
                            className={`text-xs px-2 py-1 rounded border-0 font-medium cursor-pointer ${
                              architect.role === 'owner' ? 'bg-amber-100 text-amber-800' :
                              architect.role === 'editor' ? 'bg-blue-100 text-blue-800' :
                              'bg-slate-100 text-slate-700'
                            }`}
                          >
                            <option value="viewer">Viewer</option>
                            <option value="editor">Editor</option>
                            <option value="owner">Owner</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveArchitect(architect.email, true)}
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="email"
                      value={editArchitectInput}
                      onChange={e => {
                        setEditArchitectInput(e.target.value);
                        setEditArchitectValidation({ loading: false });
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && editArchitectInput.trim()) {
                          e.preventDefault();
                          handleAddArchitect(editArchitectInput, true);
                        }
                      }}
                      placeholder="Enter user email and press Enter"
                      className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                        editArchitectValidation.error ? 'border-red-300 bg-red-50' : 'border-slate-200'
                      }`}
                    />
                    {editArchitectValidation.loading && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                      </div>
                    )}
                  </div>
                  <select
                    value={editSelectedRole}
                    onChange={e => setEditSelectedRole(e.target.value as 'viewer' | 'editor' | 'owner')}
                    className="px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white text-sm"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>
                {editArchitectValidation.error && (
                  <p className="mt-1 text-sm text-red-600">{editArchitectValidation.error}</p>
                )}
              </div>

              {/* Project Status */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Project Status *</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditingProject({ ...editingProject, status: 'ACTIVE', closed_at: null })}
                    className={`flex-1 py-2 px-3 rounded-lg border-2 flex items-center justify-center gap-2 ${
                      editingProject.status === 'ACTIVE' || !editingProject.status ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-green-500"></span>
                    Active
                  </button>
                  <button
                    onClick={() => setEditingProject({ ...editingProject, status: 'CLOSED', closed_at: new Date().toISOString() })}
                    className={`flex-1 py-2 px-3 rounded-lg border-2 flex items-center justify-center gap-2 ${
                      editingProject.status === 'CLOSED' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 text-slate-600'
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
                <button 
                  onClick={handleUpdateProject} 
                  disabled={!editingProject.name || !editingProject.provider || !editingProject.purpose || editArchitectsList.length === 0}
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed">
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
                {iconPreview ? (
                  <Image src={iconPreview} alt="Icon Preview" width={64} height={64} unoptimized className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <label className="cursor-pointer px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span className="text-sm">{uploadingIcon ? 'Uploading...' : 'Upload Icon'}</span>
                <input type="file" accept="image/png,image/jpeg" onChange={(e) => handleIconUpload(e, false)} className="hidden" disabled={uploadingIcon} />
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
            <label className="block text-sm font-medium text-slate-700 mb-2">Cloud Provider *</label>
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
            <label className="block text-sm font-medium text-slate-700 mb-2">Purpose *</label>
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
            <label className="block text-sm font-medium text-slate-700 mb-2">Architect(s) * <span className="text-xs text-slate-400 font-normal">(Enter user email)</span></label>
            <p className="text-xs text-slate-500 mb-2">You will be added as Owner automatically</p>
            {architectsList.length > 0 && (
              <div className="mb-3 border border-slate-200 rounded-lg divide-y divide-slate-100">
                {architectsList.map((architect, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                        architect.exists ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {architect.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-medium text-sm text-slate-800">{architect.name}</div>
                        <div className="text-xs text-slate-500">{architect.email}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={architect.role}
                        onChange={e => {
                          const newRole = e.target.value as 'viewer' | 'editor' | 'owner';
                          setArchitectsList(prev => prev.map((a, i) => 
                            i === idx ? { ...a, role: newRole } : a
                          ));
                        }}
                        className={`text-xs px-2 py-1 rounded border-0 font-medium cursor-pointer ${
                          architect.role === 'owner' ? 'bg-amber-100 text-amber-800' :
                          architect.role === 'editor' ? 'bg-blue-100 text-blue-800' :
                          'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                        <option value="owner">Owner</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveArchitect(architect.email, false)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="email"
                  value={architectInput}
                  onChange={e => {
                    setArchitectInput(e.target.value);
                    setArchitectValidation({ loading: false });
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && architectInput.trim()) {
                      e.preventDefault();
                      handleAddArchitect(architectInput, false);
                    }
                  }}
                  placeholder="Enter user email and press Enter"
                  className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                    architectValidation.error ? 'border-red-300 bg-red-50' : 'border-slate-200'
                  }`}
                />
                {architectValidation.loading && (
                  <div className="absolute right-3 top-1/2 -translate-y-1/2">
                    <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
              <select
                value={selectedRole}
                onChange={e => setSelectedRole(e.target.value as 'viewer' | 'editor' | 'owner')}
                className="px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white text-sm"
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
                <option value="owner">Owner</option>
              </select>
            </div>
            {architectValidation.error && (
              <p className="mt-1 text-sm text-red-600">{architectValidation.error}</p>
            )}
          </div>

          {/* Project Status */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Project Status *</label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setNewProject(prev => ({ ...prev, status: 'ACTIVE' }))}
                className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                  newProject.status === 'ACTIVE'
                    ? 'border-green-500 bg-green-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-green-500"></span>
                Active
              </button>
              <button
                type="button"
                onClick={() => setNewProject(prev => ({ ...prev, status: 'CLOSED' }))}
                className={`flex-1 py-3 px-4 rounded-lg border-2 transition-all flex items-center justify-center gap-2 ${
                  newProject.status === 'CLOSED'
                    ? 'border-red-500 bg-red-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                Closed
              </button>
            </div>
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
              disabled={!newProject.name || !newProject.purpose || architectsList.length === 0 || !newProject.provider}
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
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setEditingProject(project);
                          // Initialize editArchitectsList from project.architects (stored as JSON or comma-separated)
                          try {
                            // Try parsing as JSON first (new format with roles)
                            const parsed = JSON.parse(project.architects || '[]');
                            if (Array.isArray(parsed)) {
                              setEditArchitectsList(parsed.map((a: any) => ({
                                email: a.email || a,
                                name: a.name || (a.email || a).split('@')[0],
                                exists: true,
                                role: a.role || 'editor'
                              })));
                            } else {
                              setEditArchitectsList([]);
                            }
                          } catch {
                            // Fallback: parse as comma-separated emails (old format)
                            const architects = (project.architects || '').split(',').filter((a: string) => a.trim());
                            setEditArchitectsList(architects.map((email: string) => ({
                              email: email.trim(),
                              name: email.trim().split('@')[0] || email.trim(),
                              exists: true,
                              role: 'editor' as const
                            })));
                          }
                          setEditArchitectInput('');
                          setEditArchitectValidation({ loading: false });
                          setEditSelectedRole('editor');
                        }}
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
          {canCreateProject ? (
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
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: projects.length * 0.1 }}
              className="w-full bg-slate-100 text-slate-500 rounded-xl p-5 flex items-center justify-center gap-3 border border-slate-200"
            >
              <Plus className="w-5 h-5" />
              <span className="font-medium">Upgrade to create more projects</span>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
