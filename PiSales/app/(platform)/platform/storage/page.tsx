"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { 
  HardDrive, 
  Upload, 
  Trash2, 
  FileText, 
  Image as ImageIcon,
  Download,
  Search,
  File,
  RefreshCw,
  FolderOpen,
  AlertCircle,
  Pencil,
  X,
  Check
} from "lucide-react";
import LoadingSpinner from "@/components/Common/LoadingSpinner";
import EmptyState from "@/components/Common/EmptyState";

const API_BASE_URL = '';

interface StorageFile {
  name: string;
  path: string;
  size: number;
  contentType: string;
  uploadedAt: string;
  url: string;
}

interface Project {
  id: number;
  name: string;
  organization_id: number;
}

interface Organization {
  id: number;
  name: string;
}

export default function StoragePage() {
  const router = useRouter();
  const { user, subscription } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tenantSubscriptionTier, setTenantSubscriptionTier] = useState<string | null>(null);

  useEffect(() => {
    const fetchTenantTier = async () => {
      if (!user?.email) {
        setTenantSubscriptionTier(null);
        return;
      }
      const tenantId = localStorage.getItem('currentTenantId') || user.current_tenant_id || '';
      if (!tenantId) {
        setTenantSubscriptionTier(null);
        return;
      }
      try {
        const res = await fetch(`/api/tenants/${tenantId}?user_email=${encodeURIComponent(user.email)}`);
        if (!res.ok) return;
        const data = await res.json();
        setTenantSubscriptionTier(data?.subscription_tier || null);
      } catch {}
    };
    fetchTenantTier();
  }, [user?.email]);

  const hasActiveSubscription = subscription?.status === 'active' || (!!tenantSubscriptionTier && tenantSubscriptionTier !== 'free');

  // No subscription redirect — all features accessible for all users
  
  const [files, setFiles] = useState<StorageFile[]>([]);
  const [images, setImages] = useState<StorageFile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'files' | 'images'>('files');
  const [searchQuery, setSearchQuery] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [renameFile, setRenameFile] = useState<{path: string; name: string} | null>(null);
  const [newFileName, setNewFileName] = useState('');

  // Track if component is mounted to prevent state updates after unmount
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    // Wait for component to mount and user to be loaded
    if (!mounted) return;
    
    const loadData = async () => {
      const projectIdStr = localStorage.getItem('selectedProjectId');
      const orgIdStr = localStorage.getItem('selectedOrganizationId');
      
      // Only redirect if user is loaded but no project selected
      if (!user?.email) {
        // User not loaded yet, wait
        return;
      }
      
      if (!projectIdStr) {
        setIsLoading(false);
        return;
      }

      try {
        // Load project info
        const projectRes = await fetch(`${API_BASE_URL}/api/projects/${projectIdStr}?user_email=${encodeURIComponent(user.email)}`);
        if (projectRes.ok) {
          const projectData = await projectRes.json();
          setProject(projectData);
          
          // Load organization info
          if (projectData.organization_id) {
            const orgRes = await fetch(`${API_BASE_URL}/api/organizations/${projectData.organization_id}?user_email=${encodeURIComponent(user.email)}`);
            if (orgRes.ok) {
              const orgData = await orgRes.json();
              setOrganization(orgData);
              
              // Load files
              await loadFiles(user.email, orgData.name, projectData.name);
            }
          }
        }
      } catch (err) {
        console.error('Error loading data:', err);
        setError('Failed to load storage data');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [user, router, mounted]);

  const loadFiles = async (userEmail: string, orgName: string, projectName: string) => {
    try {
      // Load files
      const filesRes = await fetch(
        `${API_BASE_URL}/api/storage/upload?user_email=${encodeURIComponent(userEmail)}&org_name=${encodeURIComponent(orgName)}&project_name=${encodeURIComponent(projectName)}&type=files`
      );
      if (filesRes.ok) {
        const filesData = await filesRes.json();
        setFiles(filesData.files || []);
      }

      // Load images
      const imagesRes = await fetch(
        `${API_BASE_URL}/api/storage/upload?user_email=${encodeURIComponent(userEmail)}&org_name=${encodeURIComponent(orgName)}&project_name=${encodeURIComponent(projectName)}&type=images`
      );
      if (imagesRes.ok) {
        const imagesData = await imagesRes.json();
        setImages(imagesData.files || []);
      }
    } catch (err) {
      console.error('Error loading files:', err);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.email || !organization || !project) return;

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('user_email', user.email);
      formData.append('org_name', organization.name);
      formData.append('project_name', project.name);
      
      // Determine type based on file
      const isImage = file.type.startsWith('image/');
      formData.append('type', isImage ? 'image' : 'file');

      const res = await fetch(`${API_BASE_URL}/api/storage/upload`, {
        method: 'POST',
        body: formData,
      });

      if (res.ok) {
        // Reload files
        await loadFiles(user.email, organization.name, project.name);
        setActiveTab(isImage ? 'images' : 'files');
      } else {
        const data = await res.json();
        setError(data.error || 'Upload failed');
      }
    } catch (err) {
      console.error('Upload error:', err);
      setError('Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDelete = async (filePath: string) => {
    if (!user?.email || !organization || !project) return;

    try {
      const res = await fetch(`${API_BASE_URL}/api/storage/upload?path=${encodeURIComponent(filePath)}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        await loadFiles(user.email, organization.name, project.name);
        setDeleteConfirm(null);
      } else {
        setError('Failed to delete file');
      }
    } catch (err) {
      console.error('Delete error:', err);
      setError('Failed to delete file');
    }
  };

  const handleStartRename = (file: StorageFile) => {
    setRenameFile({ path: file.path, name: file.name });
    // Get filename without extension
    const lastDot = file.name.lastIndexOf('.');
    setNewFileName(lastDot > 0 ? file.name.substring(0, lastDot) : file.name);
  };

  const handleRename = async () => {
    if (!renameFile || !newFileName.trim() || !user?.email || !organization || !project) return;

    try {
      // Get the file extension from original name
      const lastDot = renameFile.name.lastIndexOf('.');
      const extension = lastDot > 0 ? renameFile.name.substring(lastDot) : '';
      const fullNewName = newFileName.trim() + extension;

      const res = await fetch(`${API_BASE_URL}/api/storage/upload`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          old_path: renameFile.path,
          new_name: fullNewName,
          user_email: user.email,
          org_name: organization.name,
          project_name: project.name
        })
      });

      if (res.ok) {
        await loadFiles(user.email, organization.name, project.name);
        setRenameFile(null);
        setNewFileName('');
      } else {
        setError('Failed to rename file');
      }
    } catch (err) {
      console.error('Rename error:', err);
      setError('Failed to rename file');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Number.parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getFileIcon = (contentType: string) => {
    if (contentType.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-purple-500" />;
    if (contentType === 'application/pdf') return <FileText className="w-5 h-5 text-red-500" />;
    if (contentType.includes('word')) return <FileText className="w-5 h-5 text-blue-500" />;
    return <File className="w-5 h-5 text-slate-500" />;
  };

  const currentFiles = activeTab === 'files' ? files : images;
  const filteredFiles = currentFiles.filter(f => 
    f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <LoadingSpinner message="Loading storage..." />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <HardDrive className="w-7 h-7 text-indigo-600" />
            Project Storage
          </h1>
          <p className="text-slate-500 mt-1">
            Manage files and images for {project?.name || 'your project'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => organization && project && user?.email && loadFiles(user.email, organization.name, project.name)}
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <label className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload File'}
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleUpload}
              className="hidden"
              disabled={uploading}
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.gif,.webp,.svg"
            />
          </label>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700">
          <AlertCircle className="w-5 h-5" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">×</button>
        </div>
      )}

      {/* Tabs and Search */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('files')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'files' 
                ? 'bg-white text-slate-900 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4 inline-block mr-2" />
            Files ({files.length})
          </button>
          <button
            onClick={() => setActiveTab('images')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              activeTab === 'images' 
                ? 'bg-white text-slate-900 shadow-sm' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-4 h-4 inline-block mr-2" />
            Images ({images.length})
          </button>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search files..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 w-64"
          />
        </div>
      </div>

      {/* Files List */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {filteredFiles.length === 0 ? (
          <div className="p-12 text-center">
            <FolderOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500 font-medium">No {activeTab} yet</p>
            <p className="text-slate-400 text-sm mt-1">Upload your first {activeTab === 'files' ? 'document' : 'image'} to get started</p>
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Size</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Uploaded</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFiles.map((file, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    {renameFile?.path === file.path ? (
                      <div className="flex items-center gap-2">
                        {getFileIcon(file.contentType)}
                        <input
                          type="text"
                          value={newFileName}
                          onChange={e => setNewFileName(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && handleRename()}
                          className="px-2 py-1 border border-indigo-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                          autoFocus
                        />
                        <span className="text-slate-400 text-sm">{file.name.substring(file.name.lastIndexOf('.'))}</span>
                        <button onClick={handleRename} className="p-1 text-green-600 hover:bg-green-50 rounded"><Check className="w-4 h-4" /></button>
                        <button onClick={() => { setRenameFile(null); setNewFileName(''); }} className="p-1 text-slate-400 hover:bg-slate-100 rounded"><X className="w-4 h-4" /></button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        {getFileIcon(file.contentType)}
                        <span className="font-medium text-slate-900">{file.name}</span>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{formatFileSize(file.size)}</td>
                  <td className="px-6 py-4 text-slate-600">{formatDate(file.uploadedAt)}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <a
                        href={file.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => handleStartRename(file)}
                        className="p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 rounded-lg transition-colors"
                        title="Rename"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {deleteConfirm === file.path ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleDelete(file.path)}
                            className="px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setDeleteConfirm(null)}
                            className="px-2 py-1 text-xs bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeleteConfirm(file.path)}
                          className="p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Storage Info */}
      <div className="mt-6 p-4 bg-slate-50 rounded-lg">
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">
            Total: {files.length + images.length} files
          </span>
        </div>
      </div>
    </div>
  );
}
