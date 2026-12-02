'use client';

import { useState, useCallback } from 'react';

// Get API base URL based on environment
const getApiBaseUrl = () => {
  // Always use relative URL - nginx will proxy to backend
  return '';
};

export interface DesignerArchitecture {
  id: number;
  user_email: string;
  project_id: number | null;
  name: string;
  shapes: any[];
  connections: any[];
  created_at: string;
  updated_at: string;
  version_count?: number;
}

export interface ArchitectureVersion {
  id: number;
  architecture_id: number;
  shapes: any[];
  connections: any[];
  created_at: string;
}

export interface UseDesignerArchitecturesOptions {
  userEmail: string | null;
  projectId: number | null;
  platform?: 'custom_platform' | 'enterprise_platform';
}

export function useDesignerArchitectures(
  userEmail: string | null,
  projectId: number | null = null,
  platform: 'custom_platform' | 'enterprise_platform' = 'custom_platform'
) {
  const [architectures, setArchitectures] = useState<DesignerArchitecture[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const API_BASE = getApiBaseUrl();

  // Build query params helper
  const buildParams = (extra: Record<string, string | number | null> = {}) => {
    const params = new URLSearchParams();
    if (userEmail) params.set('user_email', userEmail);
    if (projectId) params.set('project_id', projectId.toString());
    params.set('platform', platform);
    Object.entries(extra).forEach(([k, v]) => {
      if (v !== null && v !== undefined) params.set(k, v.toString());
    });
    return params.toString();
  };

  // Fetch architectures for current project (returns empty if no project selected)
  const fetchArchitectures = useCallback(async () => {
    if (!userEmail || !projectId) {
      setArchitectures([]);
      return [];
    }
    
    setLoading(true);
    setError(null);
    
    try {
      const url = `${API_BASE}/api/designer/architectures?${buildParams()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch architectures');
      const data = await res.json();
      setArchitectures(data);
      return data;
    } catch (err: any) {
      setError(err.message);
      console.error('Error fetching architectures:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [userEmail, projectId, platform, API_BASE]);

  // Create new architecture (requires project_id)
  const createArchitecture = useCallback(async (name: string, shapes: any[], connections: any[]) => {
    if (!userEmail) throw new Error('User not logged in');
    if (!projectId) throw new Error('No project selected');
    
    const res = await fetch(`${API_BASE}/api/designer/architectures?${buildParams()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, shapes, connections, project_id: projectId }),
    });
    
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create architecture');
    }
    const arch = await res.json();
    setArchitectures(prev => [arch, ...prev]);
    return arch;
  }, [userEmail, projectId, platform, API_BASE]);

  // Update architecture (save new version)
  const updateArchitecture = useCallback(async (
    archId: number, 
    updates: { name?: string; shapes?: any[]; connections?: any[] },
    createVersion: boolean = true
  ) => {
    if (!userEmail) throw new Error('User not logged in');
    
    const res = await fetch(`${API_BASE}/api/designer/architectures/${archId}?${buildParams()}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...updates, create_version: createVersion }),
    });
    
    if (!res.ok) throw new Error('Failed to update architecture');
    const arch = await res.json();
    setArchitectures(prev => prev.map(a => a.id === archId ? arch : a));
    return arch;
  }, [userEmail, projectId, platform, API_BASE]);

  // Delete architecture
  const deleteArchitecture = useCallback(async (archId: number) => {
    if (!userEmail) throw new Error('User not logged in');
    
    const res = await fetch(`${API_BASE}/api/designer/architectures/${archId}?${buildParams()}`, {
      method: 'DELETE',
    });
    
    if (!res.ok) throw new Error('Failed to delete architecture');
    setArchitectures(prev => prev.filter(a => a.id !== archId));
    return true;
  }, [userEmail, projectId, platform, API_BASE]);

  // Get architecture versions
  const getVersions = useCallback(async (archId: number): Promise<ArchitectureVersion[]> => {
    if (!userEmail) return [];
    
    const res = await fetch(`${API_BASE}/api/designer/architectures/${archId}/versions?${buildParams()}`);
    if (!res.ok) throw new Error('Failed to fetch versions');
    return res.json();
  }, [userEmail, projectId, platform, API_BASE]);

  // Delete a version
  const deleteVersion = useCallback(async (versionId: number) => {
    if (!userEmail) throw new Error('User not logged in');
    
    const res = await fetch(`${API_BASE}/api/designer/versions/${versionId}?${buildParams()}`, {
      method: 'DELETE',
    });
    
    if (!res.ok) throw new Error('Failed to delete version');
    return true;
  }, [userEmail, projectId, platform, API_BASE]);

  return {
    architectures,
    loading,
    error,
    fetchArchitectures,
    createArchitecture,
    updateArchitecture,
    deleteArchitecture,
    getVersions,
    deleteVersion,
  };
}
